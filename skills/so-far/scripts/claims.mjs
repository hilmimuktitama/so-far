// Checks an update that someone else wrote, a person or an AI, against the tickets.
//   update.md    the update, as it was written. Nobody edits it.
//   claims.json  written by an AI agent: which words claim what, and which tickets carry each claim.
//   update.html  the same update, with every claim that the tickets do not support marked.
// The agent never says whether a claim is right. Code works that out with the rules in progress.mjs.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkDesign, checkReason, hedged } from './check.mjs'
import { headingsOf } from './files.mjs'
import { over, progress, stateOn } from './progress.mjs'
import { checkTickets, collectedError, isValidIsoDay, safeUrl } from './tickets.mjs'

export const SAYS = [
  'usable',
  'not usable',
  'released',
  'built',
  'started',
  'not started',
  'dropped',
  'planned',
  'count',
  'detail'
]
const TICKET_KEYS = ['makes', 'groundwork', 'breaks', 'trouble', 'risk', 'quotes'],
  CLAIM_KEYS = ['quote', 'says', 'text', 'on', 'number', 'of', 'counts', 'against', ...TICKET_KEYS],
  SILENT_KEYS = ['text', ...TICKET_KEYS],
  FILE_KEYS = ['written', 'release', 'claims', 'silent', 'design', 'aside']

// An update as plain paragraphs, so that a quote never has to repeat its Markdown.
export const paragraphs = md =>
  md
    .replace(/\r/g, '')
    .split(/\n\s*\n|\n(?=\s*(?:[-*+]|\d+\.)\s)/)
    .map(clean)
    .filter(Boolean)
function clean(s) {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:#{1,6}|[-+*]|\d+\.|>)\s+/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/(^|[^\w*])[*_](?=\S)|(?<=\S)[*_](?=[^\w*]|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}
const sentencesOf = p => [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(p)]

// Where the words of each claim stand: [paragraph, from, to]. Two claims never share words.
export function place(paras, quotes) {
  const taken = paras.map(() => [])
  return quotes.map(q => {
    const w = typeof q === 'string' ? clean(q) : ''
    if (w)
      for (let p = 0; p < paras.length; p++)
        for (let i = paras[p].indexOf(w); i >= 0; i = paras[p].indexOf(w, i + 1)) {
          const end = i + w.length
          if (taken[p].some(([a, b]) => i < b && end > a)) continue
          taken[p].push([i, end])
          return [p, i, end]
        }
    return null
  })
}

// The day that an update names, or only the month.
const isWhen = d => isValidIsoDay(d) || (/^\d{4}-\d\d$/.test(d) && isValidIsoDay(d + '-01'))
const list = x => (Array.isArray(x) ? x : [])
const index = tickets => {
  const T = Object.create(null)
  for (const t of tickets) if (t?.key) T[t.key] = t
  return T
}

export function checkClaims(file, tickets, md, headings = []) {
  if (!file || typeof file !== 'object' || !Array.isArray(file.claims) || !file.claims.length)
    return ['claims.json needs "claims", a list with at least one claim.']
  const T = index(tickets),
    out = [...checkTickets(tickets).errors],
    hasT = k => Object.hasOwn(T, k),
    use = (k, at) => {
      if (!hasT(k)) out.push(`${at}: there is no ticket ${k}.`)
    },
    paras = paragraphs(md),
    texts = new Set(),
    countable = new Set()
  for (const k of Object.keys(file))
    if (!FILE_KEYS.includes(k)) out.push(`"${k}" is not something the agent may decide.`)
  if (file.written !== undefined && !isValidIsoDay(file.written))
    out.push('"written" is the day of the update, YYYY-MM-DD.')
  for (const k of list(file.release)) use(k, 'release')
  const aside = file.aside && typeof file.aside === 'object' && !Array.isArray(file.aside) ? file.aside : {}
  const spots = place(paras, [...file.claims.map(c => c?.quote), ...Object.keys(aside)])
  const carry = (c, at, keys) => {
    if (!c || typeof c !== 'object') return out.push(`${at}: must be an object.`)
    for (const k of Object.keys(c))
      if (!keys.includes(k)) out.push(`${at}: "${k}" is not something the agent may decide.`)
    const tickets = Object.fromEntries(TICKET_KEYS.filter(k => c[k] !== undefined).map(k => [k, c[k]]))
    // The same rules as for a reason in a story. A claim that no ticket carries is allowed here: that is a finding.
    checkReason(
      { text: c.text ?? c.quote, counts: 'x', ...tickets, ...(!list(c.makes).length && { missing: 'x', gap: 'x' }) },
      { T, hasT, use, out }
    )
  }
  file.claims.forEach((c, i) => {
    const at = `Claim ${i + 1}, "${c?.quote ?? ''}"`
    carry(c, at, CLAIM_KEYS)
    if (!c || typeof c !== 'object') return
    if (!spots[i]) out.push(`${at}: the update does not say this, or another claim already has these words.`)
    if (!SAYS.includes(c.says)) out.push(`${at}: "says" is one of: ${SAYS.join(', ')}.`)
    if (c.on !== undefined && !isWhen(c.on)) out.push(`${at}: "on" is a day or a month, YYYY-MM-DD or YYYY-MM.`)
    if (c.says === 'planned' && !c.on) out.push(`${at}: a plan needs "on", the day that the update names.`)
    if (c.on && !['planned', 'usable', 'released'].includes(c.says))
      out.push(`${at}: "on" goes with "planned", "released" or "usable".`)
    if (c.says === 'count') {
      if (!Number.isInteger(c.number)) out.push(`${at}: "number" is the number that the update gives.`)
      if (![undefined, 'usable', 'not usable'].includes(c.counts))
        out.push(`${at}: "counts" is "usable" or "not usable".`)
      if (!list(c.of).length) out.push(`${at}: "of" lists the "text" of everything that was counted.`)
      const of = list(c.of)
      for (const x of new Set(of.filter((x, i) => of.indexOf(x) !== i)))
        out.push(`${at}: "of" names "${x}" more than once.`)
    } else if (c.says === 'detail') {
      if (c.text) texts.add(c.text)
      for (const [k, q] of list(c.against).filter(Array.isArray))
        checkReason({ text: at, counts: 'x', missing: 'x', gap: 'x', quotes: [[k, q]] }, { T, hasT, use, out })
      if (list(c.against).length && list(c.quotes).length)
        out.push(`${at}: a ticket either says this ("quotes") or something else ("against"). Split the claim.`)
    } else {
      if (typeof c.text !== 'string' || !c.text.trim()) out.push(`${at}: "text" names what the claim is about.`)
      texts.add(c.text)
      countable.add(c.text)
    }
    if (c.against !== undefined && c.says !== 'detail')
      out.push(`${at}: "against" is only for a detail. Code compares the rest.`)
  })
  for (const s of list(file.silent)) {
    const at = `Left out, "${s?.text ?? ''}"`
    carry(s, at, SILENT_KEYS)
    if (typeof s?.text !== 'string' || !s.text.trim()) out.push(`${at}: needs "text".`)
    if (texts.has(s?.text)) out.push(`${at}: the update does talk about this.`)
    texts.add(s?.text)
    countable.add(s?.text)
  }
  for (const c of file.claims)
    if (c?.says === 'count')
      for (const x of list(c.of))
        if (!countable.has(x)) out.push(`"${c.quote}": "of" names "${x}", which is no claim's "text".`)
  checkDesign(
    { design: file.design },
    [...texts].map(x => [x]),
    headings,
    out
  )
  Object.entries(aside).forEach(([words, why], i) => {
    if (!spots[file.claims.length + i])
      out.push(`Aside, "${words}": the update does not say this, or a claim already has these words.`)
    if (typeof why !== 'string' || !why.trim())
      out.push(`Aside, "${words}": say why this claims nothing that a ticket could show.`)
  })
  // No sentence of the update may be passed over in silence.
  paras.forEach((p, n) => {
    for (const { segment, index: from } of sentencesOf(p))
      if (
        /[\p{L}\d]/u.test(segment) &&
        !spots.some(s => s && s[0] === n && s[1] < from + segment.length && s[2] > from)
      )
        out.push(`No claim and no "aside" covers: "${segment.trim()}"`)
  })
  return [...new Set(out)]
}

const day = d =>
  isValidIsoDay(d)
    ? new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      })
    : String(d ?? '')

// The day a ticket last became done, on or before d. The same rule as in progress.mjs.
const doneOn = (t, d) => {
  let at = '',
    was = null
  for (const [x, to] of t.history) {
    if (x > d) break
    if (to === 'done' && was !== 'done') at = x
    was = to
  }
  return at
}
// The day the designated launch went out, on or before d.
const launchOn = (T, release, d) =>
  release
    .map(k => T[k].shipped || doneOn(T[k], d))
    .filter(x => x && x <= d)
    .sort()
    .at(-1)

// What the tickets say about one thing on one day, in words, with no opinion from the agent.
function standing(c, T, release, d) {
  const has = l => list(l).filter(k => Object.hasOwn(T, k)),
    r = { makes: has(c.makes), groundwork: has(c.groundwork), breaks: has(c.breaks), trouble: has(c.trouble) },
    p = progress(r, T, release, d),
    dates = r.makes
      .map(k => T[k].shipped)
      .filter(Boolean)
      .sort(),
    last = dates.at(-1),
    named = new Map(list(c.risk)),
    stops = r.breaks.filter(k => stateOn(T[k], d) && !over(T[k], d)),
    finished = r.makes.length > 0 && r.makes.every(k => stateOn(T[k], d) === 'done')
  // A launch gates availability too, so people do not have it until both the work and the launch are out.
  const launch = release.length ? launchOn(T, release, d) : undefined,
    out = p.level === 4 ? [last, launch].filter(Boolean).sort().at(-1) : undefined,
    due = last && last > d ? last : undefined,
    fixes = stops
      .map(k => T[k].shipped)
      .filter(x => x > d)
      .sort(),
    plain = {
      usable: out ? `Recorded since ${day(out)}.` : 'This is in place.',
      built: due
        ? `The work is finished. The planned date is ${day(due)}.`
        : 'The work is finished. The outcome is still unconfirmed.',
      'being built': 'It is being worked on.',
      groundwork: 'Only the groundwork is there.',
      'not started': r.makes.length ? 'It has not been started.' : 'No ticket covers it.',
      'no ticket yet': 'No ticket covered it yet.',
      dropped: 'It was given up.'
    },
    problem = `a problem stops it: ${stops.map(k => named.get(k) ?? T[k].title).join('; ')}.${fixes.length ? ` The fix is planned for ${day(fixes.at(-1))}.` : ''}`,
    // Only built work can be said to be built. Work under way that a problem stops is still under way.
    word =
      p.word === 'broken'
        ? `The work is finished, but ${problem}`
        : stops.length && plain[p.word]
          ? `${plain[p.word].replace(/[.]+$/, '')}, and ${problem}`
          : plain[p.word]
  // Every day on which it came out, whatever happened to it afterwards. Problems that stop it do not undo that.
  const bare = { makes: r.makes, groundwork: r.groundwork },
    seen = [
      ...new Set(
        [...r.makes, ...release].flatMap(k => [...T[k].history.map(h => h[0]), T[k].shipped]).filter(x => x && x <= d)
      )
    ].sort(),
    outs = []
  let was = false
  for (const x of seen) {
    const is = progress(bare, T, release, x).level === 4
    if (is && !was) outs.push(x)
    was = is
  }
  return {
    ...p,
    word: p.word,
    says: word,
    out,
    due: due ?? fixes.at(-1),
    finished,
    first: outs[0],
    outs,
    carried: r.makes.length + r.groundwork.length > 0
  }
}

// holds: the tickets show it. wrong: they show something else. none: no ticket shows it either way.
function verdict(c, T, file, d) {
  if (c.says === 'detail') {
    const against = list(c.against)
    return against.length
      ? { is: 'wrong', fact: `A ticket says: “${against[0][1].trim().replace(/[.]+$/, '')}”.`, judged: true }
      : list(c.quotes).length
        ? { is: 'holds', fact: 'A ticket says this.', judged: true }
        : { is: 'none', fact: 'No ticket says this.', judged: true }
  }
  if (c.says === 'count') {
    const all = [...file.claims, ...list(file.silent)],
      n = c.of.filter(x => {
        // A detail with the same words says nothing about use. Count the claim, or what was left out.
        const y = all.find(y => y?.text === x && y.says !== 'detail')
        return y && (standing(y, T, list(file.release), d).level === 4) === (c.counts !== 'not usable')
      }).length
    return {
      is: n === c.number ? 'holds' : 'wrong',
      fact: `By the tickets, ${n} of these ${c.of.length} ${c.counts === 'not usable' ? 'cannot' : 'can'} be used today.`
    }
  }
  const s = standing(c, T, list(file.release), d),
    fact = s.says,
    say = ok => ({ is: ok ? 'holds' : 'wrong', fact })
  if (c.says === 'not usable') return say(s.level < 4)
  if (!s.carried) return { is: c.says === 'not started' ? 'holds' : 'none', fact: 'No ticket shows this.' }
  if (c.says === 'usable') {
    // A day that no ticket gives cannot be confirmed, only left open.
    if (s.level === 4 && c.on && !s.out) return { is: 'none', fact: `${fact} No ticket gives a day.` }
    return say(s.level === 4 && (!c.on || s.out.startsWith(c.on)))
  }
  // It came out, whatever happened to it afterwards.
  if (c.says === 'released')
    return {
      is: s.first && s.outs.some(x => x.startsWith(c.on ?? '')) ? 'holds' : 'wrong',
      fact: s.first
        ? `It came out on ${day(c.on ? (s.outs.find(x => x.startsWith(c.on)) ?? s.first) : s.first)}.`
        : fact
    }
  if (c.says === 'built') return say(s.finished)
  if (c.says === 'started') return say(s.level > 0)
  if (c.says === 'not started') return say(s.level === 0 && s.word !== 'dropped')
  if (c.says === 'dropped') return say(s.word === 'dropped')
  if (s.level === 4) return say(false)
  return s.due ? say(s.due.startsWith(c.on)) : { is: 'none', fact: `${fact} No ticket gives a day.` }
}

// Every claim with what the tickets say, on the day of the tickets and on the day the update was written.
export function audit(file, tickets, md, today) {
  const T = index(tickets),
    paras = paragraphs(md),
    aside = Object.keys(file.aside ?? {}),
    spots = place(paras, [...file.claims.map(c => c.quote), ...aside]),
    link = k => ({ k, t: T[k].title, u: safeUrl(T[k].url), s: stateOn(T[k], today) }),
    tied = c => {
      const quoted = [...list(c.quotes), ...list(c.against)]
      return {
        tickets: [...new Set([...list(c.makes), ...list(c.groundwork), ...quoted.map(([k]) => k)])]
          .filter(k => Object.hasOwn(T, k) && !list(c.breaks).includes(k) && !list(c.trouble).includes(k))
          .map(link),
        stops: list(c.breaks)
          .filter(k => stateOn(T[k], today) && !over(T[k], today))
          .map(link),
        survives: list(c.trouble)
          .filter(k => stateOn(T[k], today) && !over(T[k], today))
          .map(link),
        quotes: quoted
      }
    }
  const claims = file.claims.map((c, i) => {
    const now = verdict(c, T, file, today),
      then = file.written && file.written < today ? verdict(c, T, file, file.written) : null
    return {
      at: spots[i],
      quote: clean(c.quote),
      text: c.text,
      ...now,
      // It was right when it was written. The project moved on, and the update did not.
      ...(now.is === 'wrong' && !now.judged && then?.is === 'holds' && { is: 'old', then: then.fact }),
      ...tied(c)
    }
  })
  const silent = list(file.silent).map(s => ({
    text: s.text,
    fact: standing(s, T, list(file.release), today).says,
    ...tied(s)
  }))
  const n = is => claims.filter(c => c.is === is).length
  return {
    day: today,
    written: file.written,
    paras,
    claims,
    silent,
    aside: aside.map((words, i) => ({ words, why: file.aside[words], at: spots[file.claims.length + i] })),
    total: claims.length,
    holds: n('holds'),
    wrong: n('wrong'),
    old: n('old'),
    none: n('none')
  }
}

export const headline = a => {
  const s = n => (n === 1 ? '' : 's'),
    bad = [
      a.wrong && `${a.wrong} ${a.wrong === 1 ? 'does' : 'do'} not match the tickets`,
      a.old && `${a.old} ${a.old === 1 ? 'is' : 'are'} out of date`,
      a.none && `${a.none} ${a.none === 1 ? 'has' : 'have'} no ticket behind ${a.none === 1 ? 'it' : 'them'}`
    ].filter(Boolean)
  return bad.length
    ? `Of ${a.total} claim${s(a.total)}, ${bad.length > 1 ? bad.slice(0, -1).join(', ') + ' and ' + bad.at(-1) : bad[0]}.`
    : `The tickets support ${a.total === 1 ? 'the one claim' : `all ${a.total} claims`}.`
}

export function formatAudit(a) {
  const lines = ['AI can make mistakes.', '', `*As of ${day(a.day)}. ${headline(a)}*`],
    show = (label, l) =>
      l.length &&
      lines.push(
        '',
        ...l.map(
          c =>
            `${label} — “${c.quote}”${c.text && c.quote.split(' ').length < 7 ? ` (${c.text.replace(/[.]+$/, '')})` : ''}. ${c.fact}`
        )
      )
  show(
    'Does not match',
    a.claims.filter(c => c.is === 'wrong')
  )
  show(
    'Out of date',
    a.claims.filter(c => c.is === 'old')
  )
  show(
    'No ticket behind it',
    a.claims.filter(c => c.is === 'none')
  )
  if (a.silent.length) lines.push('', ...a.silent.map(s => `Not mentioned — ${s.text}. ${s.fact}`))
  return lines.join('\n')
}

// What code can notice but not judge. Questions for the agent, never errors.
export function claimQuestions(file, tickets, md, today) {
  const T = index(tickets),
    out = [],
    all = [...file.claims, ...list(file.silent)],
    name = k => `${k} ${T[k].title}`,
    isOpen = t => !['done', 'dropped', null].includes(stateOn(t, today)),
    some = (l, n = 25) => l.slice(0, n).join('\n    ') + (l.length > n ? `\n    and ${l.length - n} more` : ''),
    used = new Set(
      all.flatMap(c => [
        ...TICKET_KEYS.slice(0, 4).flatMap(k => list(c[k])),
        ...[...list(c.quotes), ...list(c.against)].map(([k]) => k)
      ])
    )
  const loose = tickets.filter(t => t?.key && !used.has(t.key) && (isOpen(t) || !over(t, today)))
  if (loose.length)
    out.push(
      `Not finished or not out, and under no claim. Read each one. Does it stop something that the update says people can use? Then put it in "breaks" there.\n    ${some(
        loose.map(t => name(t.key)),
        40
      )}`
    )
  const kept = all.flatMap(c =>
    list(c.trouble)
      .filter(k => Object.hasOwn(T, k) && !over(T[k], today))
      .map(k => `${name(k)} (under "${c.text}")`)
  )
  if (kept.length)
    out.push(
      `Judged not to stop anyone. Does one of these stop everyone who tries? Then move it to "breaks".\n    ${some(kept)}`
    )
  const h = hedged(
    [...new Set(all.flatMap(c => list(c.makes)))].filter(k => Object.hasOwn(T, k)),
    T,
    today
  )
  if (h.length) out.push(h)
  const paras = paragraphs(md),
    spots = place(paras, [...file.claims.map(c => c.quote), ...Object.keys(file.aside ?? {})]),
    rest = paras.flatMap((p, n) => {
      let at = 0
      const gaps = []
      for (const [, a, b] of spots.filter(s => s?.[0] === n).sort((a, b) => a[1] - b[1])) {
        gaps.push(p.slice(at, a))
        at = b
      }
      return [...gaps, p.slice(at)].map(x => x.trim()).filter(x => x.split(/\s+/).length > 3)
    })
  if (rest.length)
    out.push(`These words are under no claim. Do they claim anything?\n    ${some(rest.map(x => `"${x}"`))}`)
  return out
}

export function openUpdate(folder) {
  const at = f => join(folder, f),
    read = f => {
      try {
        return readFileSync(at(f), 'utf8')
      } catch (e) {
        throw new Error(`${f}: ${e.code === 'ENOENT' ? 'there is no such file.' : e.message}`)
      }
    },
    json = f => {
      const raw = read(f)
      try {
        return JSON.parse(raw)
      } catch (e) {
        throw new Error(`${f}: this is not valid JSON. ${e.message}`)
      }
    },
    t = json('tickets.json'),
    bad = collectedError(t)
  if (bad) throw new Error(`tickets.json: ${bad}`)
  return {
    tickets: t.tickets ?? t,
    day: t.collected ?? new Date().toLocaleDateString('sv'),
    md: read('update.md'),
    file: json('claims.json'),
    headings: existsSync(at('design.md')) ? headingsOf(read('design.md')) : [],
    folder: dirname(at('tickets.json'))
  }
}
