#!/usr/bin/env node
// A story on top of a tracker you already have.
//   tickets.json  facts from the tracker. Nobody edits this.
//   story.json    written by an AI agent: the sentences, and what counts as progress for each.
//   story.html    progress, worked out here from the two files. No AI involved.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import {
  checkTickets,
  isValidIsoDay,
  NON_FIX_LABEL_RE,
  safeUrl,
  stripScope,
  uniqueIssues,
  writeTickets
} from './tickets.mjs'
import { apiError, fromJira, fromRecords, importMessages, parseCsv } from './imports.mjs'

// Keep existing library imports working alongside the CLI.
export {
  checkTickets,
  classifyState,
  HARD_DROPPED,
  isValidIsoDay,
  NON_FIX_LABEL_RE,
  NON_FIX_RE,
  normalizeState,
  safeUrl,
  stripScope
} from './tickets.mjs'
export { apiError, fromJira, fromRecords, normalizeDay, parseCsv } from './imports.mjs'
export const groupBy = (items, keyFn) => {
  const out = Object.create(null)
  for (const item of items) {
    const k = String(keyFn(item))
    ;(out[k] ??= []).push(item)
  }
  return out
}
export const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const LEVELS = ['not started', 'groundwork', 'being built', 'built', 'usable']

// ---- progress. These functions also run inside the page, so they use nothing from outside.
export function stateOn(t, day) {
  let s = null
  for (const [d, to] of t.history) if (d <= day) s = to
  return s
}
// A problem is over when its fix is out, not when its ticket is closed.
export function over(t, day) {
  const s = stateOn(t, day)
  return s === null || s === 'dropped' || (s === 'done' && !t.unreleased && !(t.shipped > day))
}
export function progress(r, tickets, release, day) {
  const st = k => stateOn(tickets[k], day),
    known = l => (l || []).filter(k => st(k) !== null)
  const makes = known(r.makes).filter(k => st(k) !== 'dropped'),
    ground = known(r.groundwork).filter(k => st(k) !== 'dropped')
  const moved = k => st(k) !== 'todo',
    done = k => st(k) === 'done'
  let level = ground.some(moved) ? 1 : 0
  if (makes.some(moved)) level = 2
  // Something the agent found missing keeps a sentence from ever counting as built.
  if (makes.length && makes.every(done) && !r.missing) level = 3
  // A designated launch can supply a missing date, but never override a known release constraint.
  if (
    level === 3 &&
    makes.every(k => over(tickets[k], day) && (release.length || tickets[k].shipped)) &&
    release.every(k => done(k) && over(tickets[k], day))
  )
    level = 4
  // A problem that stops the promise from holding takes the bold away. Any other problem is only shown.
  const open = l => known(l).filter(k => !over(tickets[k], day)).length,
    broken = open(r.breaks)
  let word = LEVELS[level]
  if (broken && level > 2) {
    level = 2
    word = 'broken'
  }
  if (!level && r.makes?.length) {
    if (!known(r.makes).length) word = 'no ticket yet'
    else if (!makes.length) word = 'dropped'
  }
  return {
    level,
    word,
    done: [...makes, ...ground].filter(done).length,
    of: makes.length + ground.length,
    broken,
    trouble: open(r.trouble)
  }
}
// A sentence that only sets the scene promises nothing, so it has no progress.
export const sentence = (s, tickets, release, day) =>
  s.scene ? 0 : Math.min(...s.because.map(r => progress(r, tickets, release, day).level))
// Every day on which a sentence became true, or stopped being true.
export function moments(story, tickets, until) {
  const days = [...new Set(Object.values(tickets).flatMap(t => [...t.history.map(h => h[0]), t.shipped]))]
      .filter(d => d && d <= until)
      .sort(),
    out = [],
    was = story.sentences.map(() => 0)
  for (const d of days)
    story.sentences.forEach((s, i) => {
      const l = sentence(s, tickets, story.release || [], d)
      if (l !== was[i] && Math.max(l, was[i]) >= 3) out.push([d, i, was[i], l])
      was[i] = l
    })
  return out
}
export function closed(story, tickets, day) {
  const t = tickets[story.closes]
  if (!t || stateOn(t, day) !== 'done') return null
  return t.history.filter(h => h[0] <= day).findLast((h, i, a) => h[1] === 'done' && a[i - 1]?.[1] !== 'done')[0]
}
export function reopened(t, day) {
  const h = t.history.filter(x => x[0] <= day)
  return h.length > 1 && h.at(-1)[1] !== 'done' && h.at(-1)[1] !== 'dropped' && h.some(x => x[1] === 'done')
}
// ----

const lastDayOn = (t, day) => {
  let at = null
  for (const h of Array.isArray(t?.history) ? t.history : []) if (Array.isArray(h) && h[0] && h[0] <= day) at = h[0]
  return at
}

// Compact factual digest of tickets.json so an AI can scan large exports without missing unassigned, blocked, or post-ship tickets.
export function inspectTickets(list, day) {
  if (!Array.isArray(list)) return 'No tickets.'
  const valid = list.filter(t => t && typeof t === 'object'),
    asOf = day ?? new Date().toLocaleDateString('sv')
  const stateOf = t => (Array.isArray(t.history) && t.history.length ? stateOn(t, asOf) : 'todo')
  const open = [],
    done = [],
    dropped = [],
    unassigned = [],
    blocked = [],
    postShip = [],
    waiDone = []
  const dates = valid
    .flatMap(t => (Array.isArray(t.history) ? t.history : []).map(h => h?.[0]))
    .filter(d => d && d <= asOf)
    .sort()
  for (const t of valid) {
    const st = stateOf(t)
    if (st === null) continue
    if (st === 'done') {
      done.push(t)
      const refDay = (t.shipped && t.shipped <= asOf ? t.shipped : null) ?? lastDayOn(t, asOf)
      if (t.updated && refDay && t.updated > refDay && t.updated <= asOf) postShip.push(t)
      if (Array.isArray(t.labels) && t.labels.some(l => NON_FIX_LABEL_RE.test(stripScope(l)))) waiDone.push(t)
    } else if (st === 'dropped') dropped.push(t)
    else {
      open.push(t)
      if (!t.assigned) unassigned.push(t)
      if (
        /\bblocked\b/i.test(t.status ?? '') ||
        (Array.isArray(t.labels) && t.labels.some(l => /\bblocked\b/i.test(String(l))))
      )
        blocked.push(t)
    }
  }
  const shippedCount = done.filter(t => t.shipped && t.shipped <= asOf).length
  const lines = [
    `Tickets: ${open.length + done.length + dropped.length} total (${open.length} open, ${done.length} done [${shippedCount} shipped], ${dropped.length} dropped). Dates: ${dates[0] ?? '?'} .. ${dates.at(-1) ?? '?'}. As of: ${asOf}.`
  ]
  if (unassigned.length) lines.push(`Unassigned open (${unassigned.length}): ${unassigned.map(t => t.key).join(', ')}`)
  if (blocked.length)
    lines.push(`Blocked open (${blocked.length}): ${blocked.map(t => `${t.key} (${t.status})`).join(', ')}`)
  if (postShip.length)
    lines.push(
      `Updated after closed/shipped date (${postShip.length}):\n` +
        postShip
          .map(
            t =>
              `  - ${t.key} (${t.shipped && t.shipped <= asOf ? `shipped ${t.shipped}` : `closed ${lastDayOn(t, asOf)}`}, updated ${t.updated}) ${t.title}`
          )
          .join('\n')
    )
  if (waiDone.length)
    lines.push(
      `Done with non-fix label (${waiDone.length}): ${waiDone.map(t => `${t.key} (${t.labels.join(', ')})`).join('; ')}`
    )
  const fmt = (heading, arr) => {
    if (!arr.length) return
    lines.push('', `## ${heading} (${arr.length})`)
    for (const t of arr) {
      const tags = [
        stateOf(t),
        t.assigned ? 'assigned' : 'unassigned',
        ...(t.shipped && t.shipped <= asOf ? [`shipped:${t.shipped}`] : t.unreleased ? ['unreleased'] : []),
        ...(t.labels?.length ? [t.labels.join(',')] : [])
      ]
      const clean = String(t.text ?? '')
          .replace(/```[\s\S]*?```/g, ' [code] ')
          .replace(/\s+/g, ' ')
          .trim(),
        snip = clean.slice(0, 160)
      lines.push(
        `- ${t.key} [${tags.join(' | ')}] ${t.title}${snip ? ` — ${snip}${clean.length > 160 ? '…' : ''}` : ''}`
      )
    }
  }
  fmt('Open', open)
  fmt('Done', done)
  fmt('Dropped', dropped)
  return lines.join('\n')
}

const STORY_KEYS = ['title', 'closes', 'release', 'promises', 'design', 'sentences', 'gone', 'aside']
const SENTENCE_KEYS = ['text', 'scene', 'was', 'because']
const REASON_KEYS = [
  'text',
  'more',
  'counts',
  'makes',
  'groundwork',
  'missing',
  'gap',
  'stuck',
  'breaks',
  'trouble',
  'risk',
  'limit',
  'quotes'
]

// The agent's file is checked before anyone sees it.
export function check(story, list, before, headings = []) {
  if (
    !story ||
    typeof story !== 'object' ||
    Array.isArray(story) ||
    typeof story.title !== 'string' ||
    !story.title.trim() ||
    !Array.isArray(story.sentences) ||
    !story.sentences.length
  )
    return ['The story needs a title and sentences.']
  if (!Array.isArray(list))
    return ['tickets.json must hold a list of tickets, or { "collected": "YYYY-MM-DD", "tickets": [...] }.']
  const T = Object.create(null)
  for (const t of list) if (t?.key) T[t.key] = t
  const out = [],
    used = new Set(),
    inReason = new Set(),
    squash = s => s.replace(/\s+/g, ' ').trim()
  const hasT = k => typeof k === 'string' && Object.hasOwn(T, k)
  const use = (k, at, reason = false) => {
    if (hasT(k)) {
      used.add(k)
      if (reason) inReason.add(k)
    } else out.push(`${at}: there is no ticket ${k}.`)
  }
  for (const k of Object.keys(story))
    if (!STORY_KEYS.includes(k)) out.push(`"${k}" is not something the agent may decide.`)
  if (story.promises !== undefined && !Array.isArray(story.promises))
    out.push('"promises" must be a list of [promise, reason, ticket?] entries.')
  if (story.gone !== undefined && !Array.isArray(story.gone)) out.push('"gone" must be a list of earlier promises.')
  const promises = Array.isArray(story.promises) ? story.promises : [],
    gone = Array.isArray(story.gone) ? story.gone : []
  const told = new Set(story.sentences.flatMap(s => (Array.isArray(s?.because) ? s.because : []).map(r => r?.text))),
    kept = new Set([...promises.map(p => p?.[0]), ...gone.map(g => g?.text)])
  if (!promises.length) out.push('List every promise in "promises", each with the reason that carries it.')
  for (const item of promises) {
    if (!Array.isArray(item)) {
      out.push('Each entry in "promises" must be a list [promise, reason, ticket?].')
      continue
    }
    const [p, r, by] = item
    if (!told.has(r)) out.push(`The promise "${p}" is not in the story: there is no reason "${r}".`)
    for (const k of [by ?? []].flat())
      if (
        !story.sentences.some(
          s =>
            Array.isArray(s?.because) &&
            s.because.some(x => x?.text === r && Array.isArray(x.makes) && x.makes.includes(k))
        )
      )
        out.push(`The promise "${p}" names ${k}, which is not in "makes" of "${r}".`)
  }
  if (story.design !== undefined && (!story.design || typeof story.design !== 'object' || Array.isArray(story.design)))
    out.push('"design" must be an object mapping headings to promises or "not: ...".')
  if (story.aside !== undefined && (!story.aside || typeof story.aside !== 'object' || Array.isArray(story.aside)))
    out.push('"aside" must be an object mapping ticket keys to reasons.')
  const names = new Set(promises.map(p => p?.[0])),
    part = story.design && typeof story.design === 'object' && !Array.isArray(story.design) ? story.design : {}
  for (const [h, v] of Object.entries(part)) {
    if (headings.length && !headings.some(x => x.name === h)) out.push(`The design has no heading "${h}".`)
    if (typeof v !== 'string' || (!/^not: *\S/.test(v) && !names.has(v)))
      out.push(`Design, "${h}": "${v}" is not in "promises". If it promises nothing, write "not: " and why.`)
  }
  const skipped = [
    ...new Set(headings.filter(h => ![h.name, ...h.under].some(x => Object.hasOwn(part, x))).map(h => h.name))
  ]
  if (skipped.length)
    out.push(
      `The design has parts that "design" does not mention: ${skipped
        .slice(0, 12)
        .map(x => `"${x}"`)
        .join(', ')}${skipped.length > 12 ? ` and ${skipped.length - 12} more` : ''}.`
    )
  for (const [p] of Array.isArray(before?.promises) ? before.promises : [])
    if (!kept.has(p)) out.push(`"${p}" was promised before. Keep it in "promises", or in "gone" if it was given up.`)
  out.push(...checkTickets(list).errors)
  const words = story.sentences
    .map(s => (typeof s?.text === 'string' ? s.text : ''))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length
  if (story.sentences.length > 7 || words > 100)
    out.push(`One paragraph is at most 7 sentences and 100 words. This has ${story.sentences.length} and ${words}.`)
  if (story.sentences.filter(s => s?.scene).length > 2) out.push('At most 2 sentences may only set the scene.')
  if (story.sentences.every(s => s?.scene)) out.push('The story promises nothing.')
  const said = new Set(
    story.sentences
      .flatMap(s => [s?.text, ...(Array.isArray(s?.was) ? s.was : []).map(w => w?.text)])
      .concat(gone.map(g => g?.text))
  )
  for (const s of Array.isArray(before?.sentences) ? before.sentences : [])
    for (const x of [s.text, ...(Array.isArray(s.was) ? s.was : []).map(w => w.text)])
      if (!said.has(x))
        out.push(`"${x}" was promised before. Keep it in "was" if it was reworded, or in "gone" if it was given up.`)
  for (const g of Array.isArray(before?.gone) ? before.gone : [])
    if (!said.has(g.text)) out.push(`"${g.text}" was given up before. Keep it in "gone".`)
  for (const w of [...story.sentences.flatMap(s => (Array.isArray(s?.was) ? s.was : [])), ...gone])
    if (
      !w ||
      typeof w !== 'object' ||
      typeof w.text !== 'string' ||
      !w.text.trim() ||
      !isValidIsoDay(w.until) ||
      typeof w.why !== 'string' ||
      !w.why.trim()
    )
      out.push(`"${w?.text ?? ''}": earlier wording needs text, YYYY-MM-DD until, and why.`)
  if (story.release !== undefined && !Array.isArray(story.release)) out.push('"release" must be a list of ticket keys.')
  else story.release?.forEach(k => use(k, 'release'))
  if (story.closes) use(story.closes, 'closes')
  for (const s of story.sentences) {
    if (!s || typeof s !== 'object') {
      out.push('Each sentence must be an object.')
      continue
    }
    for (const k of Object.keys(s))
      if (!SENTENCE_KEYS.includes(k)) out.push(`"${s.text ?? ''}": "${k}" is not something the agent may decide.`)
    if (s.was !== undefined && !Array.isArray(s.was))
      out.push(`"${s.text ?? ''}": "was" must be a list of earlier wordings.`)
    if (s.scene) {
      if (typeof s.text !== 'string' || !s.text.trim() || s.because)
        out.push(
          `"${s.text ?? ''}" sets the scene, so it needs text and no reasons. If it promises something, take "scene" away.`
        )
      continue
    }
    if (s.because !== undefined && !Array.isArray(s.because)) {
      out.push(`"${s.text ?? ''}": "because" must be a list of reasons.`)
      continue
    }
    if (typeof s.text !== 'string' || !s.text.trim() || !s.because?.length)
      out.push(`"${s.text ?? ''}" needs text and at least one reason.`)
    for (const r of s.because ?? []) {
      if (!r || typeof r !== 'object') {
        out.push(`"${s.text}": each reason must be an object.`)
        continue
      }
      const at = `"${r.text}"`
      for (const k of Object.keys(r))
        if (!REASON_KEYS.includes(k)) out.push(`${at}: "${k}" is not something the agent may decide.`)
      if (r.more !== undefined && (typeof r.more !== 'string' || r.more.split(/\s+/).length > 30))
        out.push(`${at}: "more" is one sentence of at most 30 words.`)
      if (typeof r.counts !== 'string' || !r.counts.trim()) out.push(`${at}: say what counts as progress.`)
      for (const field of ['makes', 'groundwork', 'breaks', 'trouble', 'stuck', 'risk', 'quotes'])
        if (r[field] !== undefined && !Array.isArray(r[field])) out.push(`${at}: "${field}" must be a list.`)
      const makes = Array.isArray(r.makes) ? r.makes : [],
        groundwork = Array.isArray(r.groundwork) ? r.groundwork : [],
        breaks = Array.isArray(r.breaks) ? r.breaks : [],
        trouble = Array.isArray(r.trouble) ? r.trouble : []
      const stuck = Array.isArray(r.stuck) ? r.stuck : [],
        risk = Array.isArray(r.risk) ? r.risk : [],
        quotes = Array.isArray(r.quotes) ? r.quotes : []
      if (!makes.length && !r.missing) out.push(`${at}: no ticket would make this true, so say what is missing.`)
      for (const [field, arr] of [
        ['makes', makes],
        ['groundwork', groundwork],
        ['breaks', breaks],
        ['trouble', trouble]
      ]) {
        const seen = new Set()
        for (const k of arr) {
          if (seen.has(k)) out.push(`${at}: ${k} is listed more than once in "${field}".`)
          seen.add(k)
        }
      }
      for (const k of makes)
        if (groundwork.includes(k)) out.push(`${at}: ${k} cannot be in both "makes" and "groundwork".`)
      for (const k of breaks) if (trouble.includes(k)) out.push(`${at}: ${k} cannot be in both "breaks" and "trouble".`)
      for (const k of [...makes, ...groundwork, ...trouble, ...breaks]) use(k, at, true)
      for (const item of stuck) {
        if (!Array.isArray(item)) {
          out.push(`${at}: each "stuck" entry needs [ticket, what is stuck].`)
          continue
        }
        const [k, name] = item
        use(k, at, true)
        if (typeof name !== 'string' || !name.trim() || name.trim().split(/\s+/).length > 10)
          out.push(`${at}: say what is stuck in ${k} in at most 10 words.`)
      }
      if (r.missing && !(typeof r.gap === 'string' && r.gap.trim() && r.gap.trim().split(/\s+/).length <= 10))
        out.push(`${at}: name the gap in at most 10 words. It is read after "Nobody is on:".`)
      const validQuotes = quotes.filter(q => Array.isArray(q) && typeof q[1] === 'string' && q[1].trim().length > 0)
      for (const item of risk) {
        if (!Array.isArray(item)) {
          out.push(`${at}: each "risk" entry needs [ticket, what can go wrong].`)
          continue
        }
        const [k, name] = item
        if (![...breaks, ...trouble].includes(k))
          out.push(`${at}: ${k} is in "risk", so it also belongs in "trouble" or "breaks".`)
        if (typeof name !== 'string' || !name.trim() || name.trim().split(/\s+/).length > 12)
          out.push(`${at}: say what can go wrong with ${k} in at most 12 words.`)
        if (!validQuotes.some(q => q[0] === k)) out.push(`${at}: quote the part of ${k} that shows the risk.`)
      }
      for (const k of breaks)
        if (!validQuotes.some(q => q[0] === k))
          out.push(`${at}: quote the part of ${k} that shows the promise does not hold.`)
      for (const item of quotes) {
        if (!Array.isArray(item)) {
          out.push(`${at}: each "quotes" entry needs [ticket, exact quote].`)
          continue
        }
        const [k, q] = item
        if (
          !hasT(k) ||
          typeof q !== 'string' ||
          !q.trim() ||
          !squash((T[k].title ?? '') + ' ' + (T[k].text ?? '')).includes(squash(q))
        ) {
          const st = hasT(k) ? T[k].history?.at(-1)?.[1] : null
          out.push(`${at}: ${k} does not say "${q}".${st === 'done' || st === 'dropped' ? ` (${k} is ${st})` : ''}`)
        }
      }
    }
  }
  const asideMap = story.aside && typeof story.aside === 'object' && !Array.isArray(story.aside) ? story.aside : {}
  for (const [k, why] of Object.entries(asideMap)) {
    use(k, 'aside')
    if (inReason.has(k)) out.push(`${k} is already under a reason, so it does not belong in "aside".`)
    if (!why) out.push(`${k}: say why it is not in the story.`)
  }
  for (const t of list) if (t?.key && !used.has(t.key)) out.push(`${t.key} is not in the story: ${t.title}`)
  return out
}

// What code can notice but not judge. Questions for the agent, never errors.
export function questions(story, list, day, headings = []) {
  const T = Object.create(null)
  for (const t of list) if (t?.key) T[t.key] = t
  const out = [],
    some = (l, n = 25) => l.slice(0, n).join('\n    ') + (l.length > n ? `\n    and ${l.length - n} more` : ''),
    name = k => `${k} ${T[k].title}`
  const isOpen = t => !['done', 'dropped', null].includes(stateOn(t, day)),
    reasons = story.sentences.flatMap(s => s.because ?? [])
  const aside = Object.keys(story.aside ?? {}).filter(k => Object.hasOwn(T, k) && isOpen(T[k]) && k !== story.closes)
  if (aside.length)
    out.push(
      `Open, but set aside. Would a user notice one of these? Then it belongs under a reason.\n    ${some(aside.map(name))}`
    )
  for (const r of reasons)
    for (const k of r.makes ?? [])
      for (const t of list)
        if (
          t.key !== k &&
          isOpen(t) &&
          !r.makes.includes(t.key) &&
          new RegExp(`(?<![\\w-])${escRe(k)}(?![\\w-])`).test(t.text ?? '')
        )
          out.push(
            `${name(t.key)} is open and mentions ${k}, which makes "${r.text}" true. With it, can a user still do exactly this: "${r.counts}"`
          )
  if (list.some(t => t.shipped)) {
    const l = list.filter(
      t =>
        stateOn(t, day) === 'done' &&
        !t.shipped &&
        !t.unreleased &&
        !story.release?.includes(t.key) &&
        t.key !== story.closes
    )
    if (l.length)
      out.push(
        `Closed, but no release is known. Was it really fixed or shipped? Without a release date, the page treats a feature ticket as not yet usable and a problem ticket as over.\n    ${some(l.map(t => `${name(t.key)} (${t.status})`))}`
      )
  }
  for (const r of reasons)
    if (progress(r, T, story.release ?? [], day).word === 'dropped')
      out.push(
        `"${r.text}" only points to dropped tickets, so it can never become bold. Was the promise given up, or moved to another ticket?`
      )
  for (const r of reasons)
    for (const k of r.breaks ?? [])
      if (Object.hasOwn(T, k) && !over(T[k], day))
        out.push(
          `${name(k)} takes the bold from "${r.text}". Does it fail for everyone who tries, every time? If it only fails sometimes, or for some, it works with a risk: move ${k} to "trouble" and name it in "risk".`
        )
  const postClose = list.filter(t => {
    if (stateOn(t, day) !== 'done') return false
    const ref = (t.shipped && t.shipped <= day ? t.shipped : null) ?? lastDayOn(t, day)
    return ref && t.updated && t.updated > ref && t.updated <= day
  })
  if (postClose.length)
    out.push(
      `Updated after its ${postClose.every(t => t.shipped && t.shipped <= day) ? 'shipped' : 'closed/shipped'} date. Did a regression, revert, or follow-up happen?\n    ${some(postClose.map(t => `${name(t.key)} (${t.shipped && t.shipped <= day ? `shipped ${t.shipped}` : `closed ${lastDayOn(t, day)}`}, updated ${t.updated})`))}`
    )
  for (const s of story.sentences) {
    const lv = (s.because ?? []).map(r => progress(r, T, story.release ?? [], day)),
      low = (s.because ?? []).filter((_, i) => lv[i].level < 4)
    if (low.length && low.length < lv.length)
      out.push(
        `"${s.text}" is light only because of: ${low.map(r => `"${r.text}"`).join(', ')}. The rest works today. Does the sentence itself say that part? If not, move it under a sentence that does, or under one that is light anyway.`
      )
  }
  for (const s of story.sentences)
    if (s.because?.length > 4)
      out.push(
        `"${s.text}" carries ${s.because.length} reasons. Is it still one thought? Keep the main ones in the sentence and let the small ones wait underneath.`
      )
  const bare = (story.promises ?? [])
    .filter(([, r, by]) => {
      const x = reasons.find(x => x.text === r)
      return x && ![by ?? []].flat().length && progress(x, T, story.release ?? [], day).level === 4
    })
    .map(p => `"${p[0]}"`)
  if (bare.length)
    out.push(
      `These count as working, but no ticket is named for them. Which ticket delivers each one? If none does, give the promise its own reason and say what is missing.\n    ${bare.join('\n    ')}`
    )
  const design = story.design ?? {}
  const left = [
    ...new Set(
      headings
        .filter(
          h =>
            !Object.hasOwn(design, h.name) &&
            /^not:/.test(design[h.under.findLast(x => Object.hasOwn(design, x))] ?? '')
        )
        .map(h => h.name)
    )
  ]
  if (left.length)
    out.push(
      `Left out together with the part of the design above them. Does one of these promise a user something?\n    ${left.join(' · ')}`
    )
  if (!headings.length)
    out.push(
      'There is no design.md, so nobody checked that every promise in the design is here. If there is a design, save it. If not, tell the person.'
    )
  return out
}

// The one-screen summary in text, computed in code so the AI never guesses which sentences are bold or what changed.
export function brief(story, list, day, before) {
  const stop = x => (/[.!?…]$/.test(x) ? x : x + '.'),
    uniq = l => [...new Set(l)]
  const snap = (S, L, d) => {
    const T = Object.create(null)
    for (const t of L) if (t?.key) T[t.key] = t
    const rel = (S.release ?? []).filter(k => Object.hasOwn(T, k))
    const live = k => Object.hasOwn(T, k) && stateOn(T[k], d) && !over(T[k], d)
    const safeReason = r => ({
      ...r,
      makes: (r.makes ?? []).filter(k => Object.hasOwn(T, k)),
      groundwork: (r.groundwork ?? []).filter(k => Object.hasOwn(T, k)),
      breaks: (r.breaks ?? []).filter(k => Object.hasOwn(T, k)),
      trouble: (r.trouble ?? []).filter(k => Object.hasOwn(T, k))
    })
    const sentences = S.sentences.map(s => {
      if (s.scene) return { text: stop(s.text), scene: true, level: 0, reasons: [] }
      const reasons = s.because.map(r => {
        const sr = safeReason(r),
          p = progress(sr, T, rel, d),
          riskMap = new Map(r.risk ?? [])
        const stuck = uniq((r.stuck ?? []).filter(([k]) => live(k)).map(([, name]) => name))
        const broke = uniq((r.breaks ?? []).filter(live).map(k => riskMap.get(k) ?? (T[k].title || k)))
        const risk = uniq(
          (r.risk ?? [])
            .filter(([k]) => r.trouble?.includes(k) && !r.breaks?.includes(k) && live(k))
            .map(([, name]) => name)
        )
        const gap = r.missing || p.word === 'no ticket yet' ? (r.gap ?? r.text) : null
        return { text: r.text, ...p, stuck, broke, risk, gap }
      })
      return { text: stop(s.text), scene: false, level: Math.min(...reasons.map(r => r.level)), reasons }
    })
    const real = sentences.filter(s => !s.scene),
      reasons = real.flatMap(s => s.reasons)
    return {
      day: d,
      sentences,
      paragraph: sentences.map(s => (s.scene ? `*${s.text}*` : s.level === 4 ? `**${s.text}**` : s.text)).join(' '),
      usable: real.filter(s => s.level === 4).length,
      total: real.length,
      attention: {
        stopped: uniq(reasons.flatMap(r => [...r.broke, ...r.stuck])),
        risk: uniq(reasons.flatMap(r => r.risk)),
        gaps: uniq(reasons.map(r => r.gap).filter(Boolean))
      }
    }
  }
  const now = snap(story, list, day)
  if (!before) return now
  const prev = snap(before.story, before.list ?? list, before.day ?? day)
  const prevByText = new Map(prev.sentences.filter(s => !s.scene).map(s => [s.text, s]))
  const prevByOld = new Map()
  for (const s of story.sentences)
    for (const w of s.was ?? [])
      if (prevByText.has(stop(w.text))) prevByOld.set(stop(s.text), prevByText.get(stop(w.text)))
  const becameUsable = [],
    lostUsable = [],
    newlyAvailableParts = []
  const previousReasons = new Map(prev.sentences.flatMap(s => s.reasons.map(r => [r.text, r.level])))
  for (const s of now.sentences) {
    if (s.scene) continue
    // A release can leave a combined promise plain. Compare the reasons independently.
    if (s.level < 4)
      for (const r of s.reasons) {
        if (r.level === 4 && previousReasons.get(r.text) !== 4) newlyAvailableParts.push(stop(r.text))
      }
    const old = prevByText.get(s.text) ?? prevByOld.get(s.text)
    if (!old) {
      if (s.level === 4) becameUsable.push(s.text)
      continue
    }
    if (old.level < 4 && s.level === 4) becameUsable.push(s.text)
    if (old.level === 4 && s.level < 4) {
      const why = s.reasons
        .filter(r => r.level < 4)
        .flatMap(r => {
          const named = [...r.broke, ...r.stuck, ...(r.gap ? [`nobody is on ${r.gap}`] : [])]
          return named.length ? named : [r.word]
        })
      lostUsable.push({ text: s.text, why: uniq(why) })
    }
  }
  const diff = (a, b) => a.filter(x => !b.includes(x))
  return {
    ...now,
    changes: {
      from: prev.day,
      to: now.day,
      becameUsable,
      newlyAvailableParts: uniq(newlyAvailableParts),
      lostUsable,
      newStopped: diff(now.attention.stopped, prev.attention.stopped),
      clearedStopped: diff(prev.attention.stopped, now.attention.stopped),
      newRisk: diff(now.attention.risk, prev.attention.risk),
      clearedRisk: diff(prev.attention.risk, now.attention.risk),
      newGaps: diff(now.attention.gaps, prev.attention.gaps),
      clearedGaps: diff(prev.attention.gaps, now.attention.gaps)
    }
  }
}

export function formatBrief(b) {
  const sayDay = d =>
    isValidIsoDay(d)
      ? new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        })
      : String(d ?? '')
  const built = b.sentences?.some(s => !s.scene && s.level === 3)
  const partial = (b.sentences ?? [])
    .filter(s => s.level < 4)
    .flatMap(s => (s.reasons ?? []).filter(r => r.level === 4))
  const keyLine = partial.length
    ? 'Some parts are available. The full promise is still open.'
    : b.usable && b.usable === b.total
      ? 'All features are available.'
      : b.usable
        ? 'Bold shows what’s available.'
        : built
          ? 'Some features are built. Release is unconfirmed.'
          : 'No features are available yet.'
  const date = b.day ? `As of ${sayDay(b.day)}. ` : ''
  const lines = ['AI can make mistakes.', '', b.paragraph, '', `*${date}${keyLine}*`]
  const { stopped, risk, gaps } = b.attention
  const note = (label, items) => {
    if (!items.length) return
    const text = items.join('; ')
    lines.push(`${label} — ${text}${/[.!?…]$/.test(text) ? '' : '.'}`)
  }
  if (stopped.length || risk.length || gaps.length) lines.push('')
  const attention = (label, items, added = []) => {
    note(
      label,
      items.filter(item => !added.includes(item))
    )
    note('New ' + label.toLowerCase(), added)
  }
  attention('Blocker', stopped, b.changes?.newStopped)
  attention('Risk', risk, b.changes?.newRisk)
  attention('Missing work', gaps, b.changes?.newGaps)
  if (!b.changes) note('Available now', [...new Set(partial.map(r => r.text))])
  if (b.changes) {
    const c = b.changes
    lines.push('')
    for (const s of c.becameUsable) lines.push(`Now available — ${s}`)
    note('Now available', c.newlyAvailableParts ?? [])
    for (const { text, why } of c.lostUsable) {
      const reasons = why.filter(x => !stopped.includes(x))
      lines.push(`No longer confirmed — ${text}${reasons.length ? ` (${reasons.join('; ')})` : ''}`)
    }
    note('Unblocked', c.clearedStopped)
    note('Risks cleared', c.clearedRisk)
    note('Now covered', c.clearedGaps)
    if (!Object.values(c).some(value => Array.isArray(value) && value.length))
      lines.push('No change in availability, blockers, risks or gaps.')
  }
  return lines.join('\n').trimEnd()
}

// A design document as plain text that keeps its headings. Takes a web page, or a wiki's JSON answer.
export function toDesign(raw) {
  let b = raw
  try {
    const j = JSON.parse(raw),
      p = j.results?.[0] ?? j
    b = (p.body.storage ?? p.body.view).value
  } catch {}
  const cp = n => (n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '')
  const plain = s =>
    s
      .replace(/<[^>]+>/g, ' ')
      .replace(/&#(\d+);/g, (_, n) => cp(+n))
      .replace(/&#x([\da-f]+);/gi, (_, n) => cp(parseInt(n, 16)))
      .replace(
        /&(nbsp|lt|gt|quot|apos|rsquo|lsquo|ldquo|rdquo|ndash|mdash|hellip);/g,
        (_, n) =>
          ({
            nbsp: ' ',
            lt: '<',
            gt: '>',
            quot: '"',
            apos: "'",
            rsquo: '’',
            lsquo: '‘',
            ldquo: '“',
            rdquo: '”',
            ndash: '–',
            mdash: '—',
            hellip: '…'
          })[n]
      )
      .replace(/&amp;/g, '&')
  b = b
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, x) =>
      x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    )
  b = b
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, x) => {
      const t = plain(x).replace(/\s+/g, ' ').trim()
      return t ? `\n\n${'\u0001'.repeat(+n)} ${t}\n\n` : '\n'
    })
    .replace(/<\/(p|li|tr|div|pre|ac:[\w-]+)>|<br\s*\/?>/gi, '\n')
  return (
    plain(b)
      .replace(/^[ \t\u00a0]*#/gm, '\\#')
      .replace(/\u0001/g, '#')
      .replace(/[ \t\u00a0]+/g, ' ')
      .replace(/ *\n */g, m => '\n'.repeat(Math.min(2, m.split('\n').length - 1)))
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  )
}
export function headingsOf(md) {
  const at = [],
    out = []
  for (const l of md.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').split('\n')) {
    const m = /^(#{1,6}) +(.+?)\s*#*$/.exec(l)
    if (!m) continue
    at.length = m[1].length - 1
    out.push({ name: m[2], under: at.filter(Boolean) })
    at[m[1].length - 1] = m[2]
  }
  return out
}
// tickets.json is a list, or { collected, tickets } when an import knows the day.
export function open(ticketsFile, storyFile) {
  const read = f => JSON.parse(readFileSync(f, 'utf8')),
    t = read(ticketsFile),
    md = join(dirname(storyFile), 'design.md')
  return {
    list: t.tickets ?? t,
    day: t.collected ?? new Date().toLocaleDateString('sv'),
    story: read(storyFile),
    headings: existsSync(md) ? headingsOf(readFileSync(md, 'utf8')) : []
  }
}

const PAGE = () => {
  const T = Object.create(null)
  for (const t of DATA.tickets) if (t?.key) T[t.key] = t
  const S = DATA.story,
    $ = i => document.getElementById(i)
  const el = (t, x, ...k) => {
    const e = document.createElement(t)
    if (x) e.textContent = x
    e.append(...k)
    return e
  }
  const days = [],
    end = new Date(DATA.asOf + 'T00:00Z'),
    earliest =
      DATA.tickets
        .map(t => t.history[0]?.[0])
        .filter(Boolean)
        .sort()[0] ?? DATA.asOf
  const start = new Date(earliest + 'T00:00Z'),
    floor = new Date(end.getTime() - 10000 * 86400000)
  for (let d = new Date(Math.max(start.getTime(), floor.getTime())); d <= end; d.setUTCDate(d.getUTCDate() + 1))
    days.push(d.toISOString().slice(0, 10))
  const say = d =>
      new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      }),
    W = [250, 300, 350, 420, 850]
  const P = (r, day) => progress(r, T, S.release || [], day),
    real = S.sentences.filter(s => !s.scene),
    all = real.flatMap(s => s.because),
    stop = x => (/[.!?…]$/.test(x) ? x : x + '.'),
    sent = (s, day) => sentence(s, T, S.release || [], day),
    M = moments(S, T, DATA.asOf),
    dates = [...new Set(DATA.tickets.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))].filter(Boolean).sort()
  const since = (r, day) => {
      let at = null
      for (const d of dates)
        if (d <= day) {
          if (P(r, d).level < 4) at = null
          else at ??= d
        }
      return at
    },
    shutOn = closed(S, T, DATA.asOf),
    n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
  const go = d => {
    $('day').value = Math.max(0, days.indexOf(d))
    draw()
  }
  let open = null
  $('day').max = Math.max(0, days.length - 1)
  $('day').value = Math.max(0, days.length - 1)
  const link = k => {
    const u = T[k].url
    if (!/^https?:\/\//i.test(u ?? '')) return el('span', T[k].title)
    const a = el('a', T[k].title)
    a.href = u
    a.target = '_blank'
    a.rel = 'noreferrer'
    return a
  }
  function detail(r, day) {
    const b = el('blockquote'),
      live = k => T[k] && stateOn(T[k], day) && !over(T[k], day)
    b.append(el('p', 'Counts as progress: ' + r.counts))
    if (r.missing) b.append(el('p', 'Missing: ' + r.missing))
    if (r.limit) b.append(el('p', 'Known limit: ' + r.limit))
    const stuck = (r.stuck || []).filter(([k]) => live(k)).map(([, name]) => name),
      risk = (r.risk || []).filter(([k]) => live(k)).map(([, name]) => name)
    if (stuck.length) b.append(el('p', 'Waiting on: ' + stuck.join('; ') + '.'))
    if (risk.length) b.append(el('p', 'Could go wrong: ' + risk.join('; ') + '.'))
    for (const [k, q] of r.quotes || [])
      if (stateOn(T[k], day)) {
        const e = el('p', `“${q}” `)
        if (/^https?:\/\//i.test(T[k].url ?? '')) {
          const a = el('a', k)
          a.href = T[k].url
          a.target = '_blank'
          a.rel = 'noreferrer'
          e.append(a)
        } else e.append(k)
        b.append(e)
      }
    for (const [t, l] of [
      ['Makes it true', r.makes],
      ['Groundwork', r.groundwork],
      ['Stops it from being true', r.breaks],
      ['Other known problems', r.trouble]
    ]) {
      const k = (l || []).filter(k => stateOn(T[k], day))
      if (!k.length) continue
      const u = el('ul')
      k.forEach(k =>
        u.append(
          el(
            'li',
            '',
            link(k),
            ` (${reopened(T[k], day) ? 'reopened' : stateOn(T[k], day)}${T[k].shipped <= day ? `, out since ${say(T[k].shipped)}` : ''}${T[k].left?.[S.closes] <= day ? `, moved out of the epic on ${say(T[k].left[S.closes])}` : ''})`
          )
        )
      )
      b.append(el('b', t), u)
    }
    return b
  }
  function draw() {
    const day = days[$('day').value],
      was = days[Math.max(0, $('day').value - 7)],
      now = DATA.tickets.filter(t => stateOn(t, day)),
      shut = now.filter(t => ['done', 'dropped'].includes(stateOn(t, day))).length
    $('date').textContent = say(day)
    $('day').setAttribute('aria-valuetext', say(day))
    const full = real.filter(s => sent(s, day) === 4).length,
      hole = all.filter(r => r.missing).length
    const end = closed(S, T, day),
      of = `of ${real.length} promises`,
      use = d => real.filter(s => sent(s, d) === 4).length
    if (end) {
      const gone = now.filter(t => t.left?.[S.closes] <= end),
        still = gone.filter(t => !['done', 'dropped'].includes(stateOn(t, day))).length,
        bad = new Set(all.flatMap(r => [...(r.trouble || []), ...(r.breaks || [])].filter(k => !over(T[k], day)))).size
      $('sum').textContent =
        `The tracker closed this on ${say(end)}. That day, ${real.filter(s => sent(s, end) >= 3).length} ${of} were built and ${use(end) || 'none'} could be used yet.${day > end ? ` On ${say(day)}, ${use(day)} can be used.` : ''}${gone.length ? ` ${n(gone.length, 'ticket')} had been moved out of it by then, and ${still} of them ${still === 1 ? 'is' : 'are'} still open.` : ''}${bad ? ` ${n(bad, 'reported problem')} ${bad === 1 ? 'is' : 'are'} open.` : ''}`
    } else
      $('sum').textContent =
        `The tracker says ${shut} of ${now.length} tickets are closed. The story says ${full} ${of} are true for users, and ${hole} of ${all.length} reasons have a missing piece.`
    const box = $('story')
    box.replaceChildren()
    for (const s of S.sentences) {
      if (s.scene) {
        box.append(el('p', '', el('i', stop(s.text))))
        continue
      }
      const p = el('p'),
        h = el('span', stop(s.text))
      h.style.cssText = `font-size:1.45em;font-weight:${W[sent(s, day)]}`
      p.append(h, ' Because ')
      s.because.forEach((r, i) => {
        const q = P(r, day),
          b = el('span', r.text)
        b.style.cssText = `font-weight:${W[q.level]};text-decoration:underline;cursor:pointer`
        b.tabIndex = 0
        b.setAttribute('role', 'button')
        b.setAttribute('aria-expanded', open === r)
        b.onclick = () => {
          open = open === r ? null : r
          draw()
        }
        b.onkeydown = e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            b.click()
          }
        }
        if (i) p.append(i === s.because.length - 1 ? ' and ' : ', ')
        p.append(
          b,
          el(
            'small',
            ` (${q.word}${q.level === 4 ? ` since ${say(since(r, day))}` : ''}${r.missing ? ', something missing' : ''}${r.limit ? ', with a limit' : ''}${q.trouble ? `, ${n(q.trouble, 'open problem')}` : ''})`
          )
        )
      })
      p.append('.')
      box.append(p)
      for (const w of s.was || []) box.append(el('p', `Until ${say(w.until)} it said: “${w.text}” ${w.why}`))
      const r = s.because.find(r => r === open)
      if (r) box.append(detail(r, day))
    }
    const ch = all.map(r => [r, P(r, was), P(r, day)]).filter(([, a, b]) => a.level !== b.level || a.done !== b.done),
      u = $('moved')
    u.replaceChildren()
    for (const [r, a, b] of ch)
      u.append(
        el(
          'li',
          `${r.text}: ${a.level !== b.level ? `${LEVELS[a.level]} to ${LEVELS[b.level]}` : `still ${LEVELS[b.level]}, ${Math.abs(b.done - a.done)} ${b.done > a.done ? 'more finished underneath' : 'fewer finished underneath'}`}`
        )
      )
    for (const t of now) if (reopened(t, day)) u.append(el('li', 'Reopened: ', link(t.key)))
    if (!u.children.length) u.append(el('li', 'Nothing moved.'))
  }
  for (const [d, x] of [
    ...M.map(([d, i, a, b]) => [
      d,
      `“${S.sentences[i].text}” ${b === 4 ? 'became usable' : b === 3 && a < 3 ? 'was built, not yet out' : a === 4 ? 'stopped being true' : 'turned out not to be finished'}`
    ]),
    ...(shutOn ? [[shutOn, 'The tracker closed the epic']] : [])
  ].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    const b = el('button', say(d))
    b.onclick = () => {
      go(d)
      $('sum').scrollIntoView()
    }
    $('how').append(el('li', '', b, ' ' + x))
  }
  if (!$('how').children.length) $('how').append(el('li', 'No sentence has come true yet.'))
  $('day').oninput = draw
  draw()
}
export function page(story, tickets, asOf) {
  const byKey = new Map(tickets.map(t => [t.key, t]))
  const slim = tickets.map(({ key, url, title, history, shipped, unreleased, left }) => ({
      key,
      url: safeUrl(url),
      title,
      history,
      shipped,
      unreleased,
      left
    })),
    esc = s => String(s ?? '').replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-src 'none'; form-action 'none'"><meta name="viewport" content="width=device-width"><title>${esc(story.title)}</title><style>:root{color-scheme:light dark}body{font-family:system-ui,sans-serif;line-height:1.5;max-width:46em;margin:2rem auto;padding:0 1.25rem}#day{width:100%;accent-color:currentColor}summary{list-style:none;cursor:pointer;text-decoration:underline 1px color-mix(in srgb,currentColor 30%,transparent);text-underline-offset:.22em}summary::-webkit-details-marker{display:none}@media print{#day{display:none}}</style></head><body><p style="margin:0 0 1rem;font-size:.8rem;opacity:.7">AI can make mistakes.</p>
<h1>${esc(story.title)}</h1><p id="sum"></p><div id="story"></div>
<p><label>As of <b id="date"></b><br><input id="day" type="range" min="0"></label></p><h2>How it came true</h2><ul id="how"></ul><h2>Moved in the 7 days before</h2><ul id="moved"></ul>
${story.gone?.length ? `<h2>Promises given up</h2><ul>${story.gone.map(g => `<li>${esc(g.text)} (until ${esc(g.until)}): ${esc(g.why)}</li>`).join('')}</ul>` : ''}<h2>Not in the story</h2>${Object.entries(
    groupBy(Object.entries(story.aside ?? {}), ([, w]) => w)
  )
    .map(
      ([w, l]) =>
        `<details><summary>${esc(w)} (${l.length})</summary><ul>${l.map(([k]) => `<li>${esc(byKey.get(k)?.title ?? k)}</li>`).join('')}</ul></details>`
    )
    .join('')}
<script>const DATA=${JSON.stringify({ story, tickets: slim, asOf }).replace(/</g, '\\u003c')},LEVELS=${JSON.stringify(LEVELS)};
${stateOn}
${progress}
${over}
const sentence=${sentence};
${moments}
${closed}
${reopened}
(${PAGE})()</script></body></html>`
}

async function main([cmd, a, b, c, d, ...more]) {
  const read = f => {
    let raw
    try {
      raw = readFileSync(f, 'utf8')
    } catch (e) {
      throw new Error(`${f}: ${e.code === 'ENOENT' ? 'there is no such file.' : e.message}`)
    }
    try {
      return JSON.parse(raw)
    } catch (e) {
      throw new Error(`${f}: this is not valid JSON. ${e.message}`)
    }
  }
  const readText = f => {
    try {
      return readFileSync(f, 'utf8')
    } catch (e) {
      throw new Error(`${f}: ${e.code === 'ENOENT' ? 'there is no such file.' : e.message}`)
    }
  }
  if ((cmd === 'from-csv' || cmd === 'from-json') && a) {
    const map = b ? read(b) : {},
      meta = {}
    const rows = cmd === 'from-csv' ? parseCsv(readText(a)) : read(a)
    const tickets = fromRecords(rows, map, meta)
    return writeTickets(tickets, { collected: map?.collected, messages: importMessages(meta) })
  }
  if (cmd === 'check-tickets' && a) {
    const raw = read(a),
      list = raw.tickets ?? raw,
      { errors, notes } = checkTickets(list)
    if (errors.length) {
      console.error(errors.join('\n'))
      process.exitCode = 1
      return
    }
    return console.log(
      `${list.length} ${list.length === 1 ? 'ticket' : 'tickets'}. Fine.` +
        (notes.length ? '\n\nNotes:\n' + notes.map((x, i) => `${i + 1}. ${x}`).join('\n') : '')
    )
  }
  if (cmd === 'inspect' && a) {
    const raw = read(a),
      list = raw.tickets ?? raw
    return console.log(inspectTickets(list, raw.collected))
  }
  if (cmd === 'from-jira' && a) {
    const rows = [b, c, d, ...more].filter(Boolean).flatMap(file => {
      const data = read(file),
        error = apiError(data)
      if (error) throw new Error(`${file}: Jira export is an API error, not tickets: ${error}`)
      return data.issues ?? [data]
    })
    const issues = uniqueIssues(rows, 'key')
    if (issues.length && !issues.some(i => i.changelog?.histories))
      console.error(
        'Warning: no changelog.histories found in the Jira export; past days will only reflect created and updated dates. Re-fetch with expand=changelog for full history.'
      )
    return writeTickets(fromJira({ issues }, a))
  }
  if (cmd === 'design' && a) {
    const md = toDesign(readText(a))
    writeFileSync('design.md', md)
    return console.log(`design.md has ${headingsOf(md).length} headings.`)
  }
  const finish = cmd === 'finish'
  if (finish) {
    if ((a && a !== 'refresh') || b) throw new Error('Use finish or finish refresh in the story folder.')
    c = a === 'refresh' ? 'story-before.json' : undefined
    d = c && 'tickets-before.json'
    a = 'tickets.json'
    b = 'story.json'
    cmd = 'brief'
  }
  if (cmd === 'check' || cmd === 'view' || cmd === 'brief') {
    if (!a || !b) {
      console.error(`lens.mjs ${cmd} <tickets.json> <story.json>`)
      process.exitCode = 1
      return
    }
    const { list: t, story: s, day, headings } = open(a, b),
      bad = check(s, t, (cmd === 'check' || cmd === 'brief') && c ? read(c) : undefined, headings)
    if (bad.length) {
      console.error(bad.join('\n'))
      process.exitCode = 1
      return
    }
    if (cmd === 'check') {
      const q = questions(s, t, day, headings)
      return console.log(
        'Fine.' +
          (q.length
            ? '\n\nLook again. These are questions, not errors. Change the story only where the answer says so.\n' +
              q.map((x, i) => `${i + 1}. ${x}`).join('\n')
            : '')
      )
    }
    if (cmd === 'brief') {
      let before
      if (c) {
        const bt = d ? read(d) : null
        if (!bt)
          console.error(
            'Note: tickets-before.json was not passed; comparing earlier story against current tickets.json.'
          )
        before = { story: read(c), ...(bt && { list: bt.tickets ?? bt, day: bt.collected ?? day }) }
      }
      const reply = formatBrief(brief(s, t, day, before))
      if (finish) {
        const { writePage } = await import('./paragraph.mjs')
        writePage(s, t, day, b, 'paragraph.html')
      }
      return console.log(reply)
    }
    writeFileSync(c ?? 'story.html', page(s, t, day))
    return console.log(c ?? 'story.html')
  }
  console.error(
    'lens.mjs finish [refresh]   builds paragraph.html and prints the brief in the story folder\nlens.mjs from-csv <export.csv> [map.json]       writes tickets.json from any CSV\nlens.mjs from-json <export.json> [map.json]     writes tickets.json from any JSON\nlens.mjs from-jira <site> <search.json>...      writes tickets.json\nlens.mjs check-tickets <tickets.json>           checks tickets.json\nlens.mjs inspect <tickets.json>                 prints a compact digest of tickets.json\nlens.mjs design <page.html|page.json>           writes design.md\nlens.mjs check <tickets.json> <story.json> [story-before.json]\nlens.mjs brief <tickets.json> <story.json> [story-before.json] [tickets-before.json]\nlens.mjs view <tickets.json> <story.json> [out.html]'
  )
  process.exitCode = 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
}
