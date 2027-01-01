// Checks the agent's story against the tickets. An error blocks the page. A question never does.
import { checkTickets, isValidIsoDay } from './tickets.mjs'
import { lastDayOn } from './inspect.mjs'
import { over, progress, stateOn } from './progress.mjs'
import { escRe } from './util.mjs'

const STORY_KEYS = ['title', 'closes', 'release', 'promises', 'design', 'sentences', 'gone', 'aside']
const SENTENCE_KEYS = ['text', 'yet', 'scene', 'was', 'because']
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

const squash = s => s.replace(/\s+/g, ' ').trim()

// Every promise is carried by a reason in the story, and by the ticket it names.
function checkPromises(story, promises, out) {
  const told = new Set(story.sentences.flatMap(s => (Array.isArray(s?.because) ? s.because : []).map(r => r?.text)))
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
}

// Every heading of the design is accounted for, so a promise cannot be skipped in silence.
export function checkDesign(story, promises, headings, out) {
  const names = new Set([
      ...promises.map(p => p?.[0]),
      ...(Array.isArray(story.gone) ? story.gone : []).map(g => g?.text)
    ]),
    part = story.design && typeof story.design === 'object' && !Array.isArray(story.design) ? story.design : {}
  for (const [h, v] of Object.entries(part)) {
    if (headings.length && !headings.some(x => x.name === h)) out.push(`The design has no heading "${h}".`)
    if (typeof v !== 'string' || (!/^not: *\S/.test(v) && !names.has(v)))
      out.push(`Design, "${h}": "${v}" is not in "promises" or "gone". If it promises nothing, write "not: " and why.`)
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
}

// A promise that was made before stays visible, reworded or given up.
function checkEarlier(story, gone, before, out) {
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
}

// One reason under a sentence: what makes it true, what stops it, and the quotes that show it.
export function checkReason(r, { T, hasT, use, out }) {
  const at = `"${r.text}"`
  for (const k of Object.keys(r))
    if (!REASON_KEYS.includes(k)) out.push(`${at}: "${k}" is not something the agent may decide.`)
  if (
    r.more !== undefined &&
    (typeof r.more !== 'string' || !r.more.trim() || r.more.trim().split(/\s+/).length > 30)
  )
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
  for (const k of makes) if (groundwork.includes(k)) out.push(`${at}: ${k} cannot be in both "makes" and "groundwork".`)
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
    inReason = new Set()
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
  const kept = new Set([...promises.map(p => p?.[0]), ...gone.map(g => g?.text)])
  checkPromises(story, promises, out)
  if (story.design !== undefined && (!story.design || typeof story.design !== 'object' || Array.isArray(story.design)))
    out.push('"design" must be an object mapping headings to promises or "not: ...".')
  if (story.aside !== undefined && (!story.aside || typeof story.aside !== 'object' || Array.isArray(story.aside)))
    out.push('"aside" must be an object mapping ticket keys to reasons.')
  checkDesign(story, promises, headings, out)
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
  // Until a promise holds, the page reads its "yet". That paragraph must stay short too.
  const yetWords = story.sentences
    .map(s => (typeof s?.yet === 'string' ? s.yet : typeof s?.text === 'string' ? s.text : ''))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length
  if (yetWords > 120)
    out.push(`Read with every "yet", the paragraph is at most 120 words. This has ${yetWords}. Shorten the "yet" wording.`)
  if (story.sentences.filter(s => s?.scene).length > 2) out.push('At most 2 sentences may only set the scene.')
  if (story.sentences.every(s => s?.scene)) out.push('The story promises nothing.')
  checkEarlier(story, gone, before, out)
  if (story.release !== undefined && !Array.isArray(story.release)) out.push('"release" must be a list of ticket keys.')
  else story.release?.forEach(k => use(k, 'release'))
  if (story.closes) use(story.closes, 'closes')
  // A promise names its reason by text, so two different reasons with the same text cannot be told apart.
  // The same reason repeated under two sentences says one thing, and stays allowed.
  const reasonTexts = new Map()
  for (const r of story.sentences.flatMap(s => (Array.isArray(s?.because) ? s.because : [])))
    if (r && typeof r === 'object' && typeof r.text === 'string') {
      const same = JSON.stringify(r)
      if (reasonTexts.has(r.text) && reasonTexts.get(r.text) !== same)
        out.push(`"${r.text}": two different reasons have this text. Each reason needs its own.`)
      else reasonTexts.set(r.text, same)
    }
  for (const s of story.sentences) {
    if (!s || typeof s !== 'object') {
      out.push('Each sentence must be an object.')
      continue
    }
    for (const k of Object.keys(s))
      if (!SENTENCE_KEYS.includes(k)) out.push(`"${s.text ?? ''}": "${k}" is not something the agent may decide.`)
    if (s.was !== undefined && !Array.isArray(s.was))
      out.push(`"${s.text ?? ''}": "was" must be a list of earlier wordings.`)
    if (s.yet !== undefined) {
      if (typeof s.yet !== 'string' || !s.yet.trim() || s.yet === s.text || s.scene)
        out.push(`"${s.text ?? ''}": "yet" says in other words that this promise does not hold yet.`)
      else if (/\d/.test(s.yet))
        out.push(`"${s.text ?? ''}": "yet" stays on the page until the promise holds, so leave out dates and numbers.`)
    }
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
      checkReason(r, { T, hasT, use, out })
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

// Out by its date, while its own text may say that people cannot reach it. Code sees the words, not what they mean.
const HEDGE =
  /\b(switched off|turned off|not enabled|disabled|rolled back|reverted|taken down|behind (?:a|the) (?:\w+ )?(?:switch|flag|toggle)|feature flag|(?:switch|flag|toggle) is off|staff[- ]only|internal[- ]only|only (?:\w+ )?(?:staff|employees|testers|admins)|closed beta|trial|pilot)\b/i
export const hedged = (keys, T, day) => {
  const l = keys.filter(k => over(T[k], day) && stateOn(T[k], day) === 'done' && HEDGE.test(T[k].text ?? ''))
  return l.length
    ? `Counted as out, but the text has words that may say otherwise. Can everyone it is for use it today? If not, mark it "unreleased" in map.json and import again.\n    ${l.map(k => `${k} ${T[k].title}: “${HEDGE.exec(T[k].text)[0]}”`).join('\n    ')}`
    : ''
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
  const merged = reasons.flatMap(r =>
    (r.breaks ?? [])
      .filter(k => Object.hasOwn(T, k) && stateOn(T[k], day) === 'done' && !T[k].shipped && !T[k].unreleased)
      .map(k => `${name(k)} (stopped "${r.text}")`)
  )
  if (merged.length)
    out.push(
      `Closed with no release, so the page takes the problem as over and gives the bold back. Is the fix really out? If the ticket says it is not, import again with its key in "unreleased" in map.json.\n    ${some(merged)}`
    )
  for (const r of reasons) {
    const gone = (r.makes ?? []).filter(k => Object.hasOwn(T, k) && stateOn(T[k], day) === 'dropped')
    if (progress(r, T, story.release ?? [], day).word === 'dropped')
      out.push(
        `"${r.text}" only points to dropped tickets, so it can never become bold. Was the promise given up, or moved to another ticket?`
      )
    else if (gone.length)
      out.push(
        `"${r.text}" points to dropped tickets, so it cannot count as built while they stay in "makes": ${gone.map(name).join('; ')}. Was that part given up, or moved to another ticket?`
      )
  }
  for (const r of reasons)
    for (const k of r.breaks ?? [])
      if (Object.hasOwn(T, k) && !over(T[k], day))
        out.push(
          `${name(k)} takes the bold from "${r.text}". Does it fail for everyone who tries, every time? If it only fails sometimes, or for some, it works with a risk: move ${k} to "trouble" and name it in "risk".`
        )
  const survivable = reasons.flatMap(r =>
    progress(r, T, story.release ?? [], day).level < 4
      ? []
      : (r.trouble ?? [])
          .filter(k => Object.hasOwn(T, k) && !over(T[k], day))
          .map(k => `${name(k)} (under "${r.text}")`)
  )
  if (survivable.length)
    out.push(
      `Open, and judged not to stop something bold. Does one of these stop everyone who tries? Then move it to "breaks".\n    ${some(survivable)}`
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
  const hidden = hedged(
    [...new Set(reasons.flatMap(r => r.makes ?? []))].filter(k => Object.hasOwn(T, k)),
    T,
    day
  )
  if (hidden) out.push(hidden)
  // A joined sentence tends to lose the second half of a promise, and a newcomer cannot know that it was there.
  const joined = story.sentences.filter(s => s.because?.length > 1)
  if (joined.length)
    out.push(
      `These sentences join several promises. Does each still say the whole promise, such as asking and getting an answer?\n    ${some(joined.map(s => `"${s.text}" for: ${s.because.map(r => r.counts || r.text).join(' / ')}`))}`
    )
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
