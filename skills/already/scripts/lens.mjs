#!/usr/bin/env node
// A story on top of a tracker you already have.
//   tickets.json  facts from the tracker. Nobody edits this.
//   story.json    written by an AI agent: the sentences, and what counts as progress for each.
//   story.html    progress, worked out here from the two files. No AI involved.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const STATES = ['todo', 'doing', 'review', 'done', 'dropped']
export const LEVELS = ['not started', 'groundwork', 'being built', 'built', 'usable']

// ---- progress. These functions also run inside the page, so they use nothing from outside.
export function stateOn(t, day) { let s = null; for (const [d, to] of t.history) if (d <= day) s = to; return s }
// A problem is over when its fix is out, not when its ticket is closed.
export function over(t, day) { const s = stateOn(t, day); return s === null || s === 'dropped' || (s === 'done' && !t.unreleased && !(t.shipped > day)) }
export function progress(r, tickets, release, day) {
  const st = k => stateOn(tickets[k], day), known = l => (l || []).filter(k => st(k) !== null)
  const makes = known(r.makes).filter(k => st(k) !== 'dropped'), ground = known(r.groundwork).filter(k => st(k) !== 'dropped')
  const moved = k => st(k) !== 'todo', done = k => st(k) === 'done'
  let level = ground.some(moved) ? 1 : 0
  if (makes.some(moved)) level = 2
  // Something the agent found missing keeps a sentence from ever counting as built.
  if (makes.length && makes.every(done) && !r.missing) level = 3
  // Usable: the release tickets are done or, when the story names none, every ticket is in a version that is out.
  if (level === 3 && (release.length ? release.every(k => st(k) === 'done') : makes.every(k => tickets[k].shipped && tickets[k].shipped <= day))) level = 4
  // A problem that stops the promise from holding takes the bold away. Any other problem is only shown.
  const open = l => known(l).filter(k => !over(tickets[k], day)).length, broken = open(r.breaks)
  let word = LEVELS[level]
  if (broken && level > 2) { level = 2; word = 'broken' }
  if (!level && r.makes?.length) { if (!known(r.makes).length) word = 'no ticket yet'; else if (!makes.length) word = 'dropped' }
  return { level, word, done: [...makes, ...ground].filter(done).length, of: makes.length + ground.length, broken, trouble: open(r.trouble) }
}
// A sentence that only sets the scene promises nothing, so it has no progress.
export const sentence = (s, tickets, release, day) => s.scene ? 0 : Math.min(...s.because.map(r => progress(r, tickets, release, day).level))
// Every day on which a sentence became true, or stopped being true.
export function moments(story, tickets, until) {
  const days = [...new Set(Object.values(tickets).flatMap(t => [...t.history.map(h => h[0]), t.shipped]))].filter(d => d && d <= until).sort(), out = [], was = story.sentences.map(() => 0)
  for (const d of days) story.sentences.forEach((s, i) => { const l = sentence(s, tickets, story.release || [], d); if (l !== was[i] && Math.max(l, was[i]) >= 3) out.push([d, i, was[i], l]); was[i] = l })
  return out
}
export function closed(story, tickets, day) { const t = tickets[story.closes]; if (!t || stateOn(t, day) !== 'done') return null; return t.history.filter(h => h[0] <= day).findLast((h, i, a) => h[1] === 'done' && a[i - 1]?.[1] !== 'done')[0] }
export function reopened(t, day) { const h = t.history.filter(x => x[0] <= day); return h.length > 1 && h.at(-1)[1] !== 'done' && h.at(-1)[1] !== 'dropped' && h.some(x => x[1] === 'done') }
// ----

// Any Jira works: statusCategory separates the three stages whatever a team calls its statuses.
export function fromJira(raw, site, words = {}) {
  const review = /review|patch|qa|test/i, dropped = /won.t|duplicate|invalid|incomplete|cannot|not a|abandon|obsolete/i
  const guess = n => words[n] ?? (/^(resolved|closed|done)$/i.test(n) ? 'done' : review.test(n) ? 'review' : /progress|doing|develop/i.test(n) ? 'doing' : 'todo')
  return raw.issues.map(i => {
    const f = i.fields, cat = f.status.statusCategory?.key, history = [[f.created.slice(0, 10), 'todo']]
    for (const h of [...(i.changelog?.histories ?? [])].sort((a, b) => a.created < b.created ? -1 : 1)) for (const x of h.items) if (x.field === 'status') history.push([h.created.slice(0, 10), guess(x.toString)])
    const out = (f.fixVersions ?? []).filter(v => v.released && v.releaseDate).map(v => v.releaseDate).sort()[0], left = {}
    // A ticket can leave an epic so that the epic can close. The epic does not show that. The ticket does.
    for (const h of [...(i.changelog?.histories ?? [])].sort((a, b) => a.created < b.created ? -1 : 1)) for (const x of h.items) if (/^(parent|parent issue|epic link|IssueParentAssociation)$/i.test(x.field)) { if (x.fromString) left[x.fromString] = h.created.slice(0, 10); if (x.toString) delete left[x.toString] }
    const now = words[f.status.name] ?? (cat === 'done' ? (dropped.test(f.resolution?.name ?? '') ? 'dropped' : 'done') : cat === 'new' ? 'todo' : guess(f.status.name) === 'todo' ? 'doing' : guess(f.status.name))
    // The status today is a fact. History is a reading of names, so today wins.
    if (history.at(-1)[1] !== now) history.length > 1 ? history.at(-1)[1] = now : history.push([(f.resolutiondate ?? f.updated).slice(0, 10), now])
    return { key: i.key, url: `${site}/browse/${i.key}`, title: f.summary.trim(), text: f.description ?? '', status: f.status.name + (f.resolution ? `, ${f.resolution.name}` : ''), assigned: !!f.assignee, history, ...(out && now === 'done' && { shipped: out }), ...(!out && now === 'done' && f.fixVersions?.length && { unreleased: true }), ...(Object.keys(left).length && { left }) }
  })
}

// The agent's file is checked before anyone sees it.
export function check(story, list, before) {
  const T = Object.fromEntries(list.map(t => [t.key, t])), out = [], used = new Set(), squash = s => s.replace(/\s+/g, ' ')
  const use = (k, at) => { T[k] ? used.add(k) : out.push(`${at}: there is no ticket ${k}.`) }
  if (!story.title || !story.sentences?.length) return ['The story needs a title and sentences.']
  for (const t of list) for (const [, s] of t.history) if (!STATES.includes(s)) out.push(`${t.key}: unknown state "${s}".`)
  const words = story.sentences.map(s => s.text).join(' ').split(/\s+/).length
  if (story.sentences.length > 7 || words > 100) out.push(`One paragraph is at most 7 sentences and 100 words. This has ${story.sentences.length} and ${words}.`)
  if (story.sentences.filter(s => s.scene).length > 2) out.push('At most 2 sentences may only set the scene.')
  if (story.sentences.every(s => s.scene)) out.push('The story promises nothing.')
  const said = new Set(story.sentences.flatMap(s => [s.text, ...(s.was ?? []).map(w => w.text)]).concat((story.gone ?? []).map(g => g.text)))
  for (const s of before?.sentences ?? []) for (const x of [s.text, ...(s.was ?? []).map(w => w.text)]) if (!said.has(x)) out.push(`"${x}" was promised before. Keep it in "was" if it was reworded, or in "gone" if it was given up.`)
  for (const g of before?.gone ?? []) if (!said.has(g.text)) out.push(`"${g.text}" was given up before. Keep it in "gone".`)
  for (const w of [...story.sentences.flatMap(s => s.was ?? []), ...(story.gone ?? [])]) if (!w.text || !w.until || !w.why) out.push(`"${w.text}": earlier wording needs text, until and why.`)
  story.release?.forEach(k => use(k, 'release')); if (story.closes) use(story.closes, 'closes')
  for (const s of story.sentences) {
    if (s.scene) { if (!s.text || s.because) out.push(`"${s.text}" sets the scene, so it needs text and no reasons. If it promises something, take "scene" away.`); continue }
    if (!s.text || !s.because?.length) out.push(`"${s.text}" has no reasons.`)
    for (const r of s.because ?? []) {
      const at = `"${r.text}"`
      for (const k of Object.keys(r)) if (!['text', 'more', 'counts', 'makes', 'groundwork', 'missing', 'gap', 'stuck', 'breaks', 'trouble', 'limit', 'quotes'].includes(k)) out.push(`${at}: "${k}" is not something the agent may decide.`)
      if (r.more && r.more.split(/\s+/).length > 30) out.push(`${at}: "more" is one sentence of at most 30 words.`)
      if (!r.counts) out.push(`${at}: say what counts as progress.`)
      if (!r.makes?.length && !r.missing) out.push(`${at}: no ticket would make this true, so say what is missing.`)
      for (const k of [...(r.makes ?? []), ...(r.groundwork ?? []), ...(r.trouble ?? []), ...(r.breaks ?? [])]) use(k, at)
      for (const [k, name] of r.stuck ?? []) { use(k, at); if (!name || name.split(/\s+/).length > 10) out.push(`${at}: say what is stuck in ${k} in at most 10 words.`) }
      if (r.missing && !(r.gap && r.gap.split(/\s+/).length <= 10)) out.push(`${at}: name the gap in at most 10 words. It is read after "Nobody is on:".`)
      for (const k of r.breaks ?? []) if (!r.quotes?.some(q => q[0] === k)) out.push(`${at}: quote the part of ${k} that shows the promise does not hold.`)
      for (const [k, q] of r.quotes ?? []) if (!T[k] || !squash(T[k].title + ' ' + T[k].text).includes(squash(q))) out.push(`${at}: ${k} does not say "${q}".`)
    }
  }
  for (const [k, why] of Object.entries(story.aside ?? {})) { use(k, 'aside'); if (!why) out.push(`${k}: say why it is not in the story.`) }
  for (const t of list) if (!used.has(t.key)) out.push(`${t.key} is not in the story: ${t.title}`)
  return out
}

const PAGE = () => {
  const T = Object.fromEntries(DATA.tickets.map(t => [t.key, t])), S = DATA.story, $ = i => document.getElementById(i)
  const el = (t, x, ...k) => { const e = document.createElement(t); if (x) e.textContent = x; e.append(...k); return e }
  const days = [], end = new Date(DATA.asOf + 'T00:00Z'); for (let d = new Date(DATA.tickets.map(t => t.history[0][0]).sort()[0] + 'T00:00Z'); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10))
  const say = d => new Date(d + 'T00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), W = [250, 300, 350, 420, 850]
  const P = (r, day) => progress(r, T, S.release || [], day), real = S.sentences.filter(s => !s.scene), all = real.flatMap(s => s.because), stop = x => /[.!?…]$/.test(x) ? x : x + '.', sent = (s, day) => sentence(s, T, S.release || [], day), M = moments(S, T, DATA.asOf), dates = [...new Set(DATA.tickets.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))].filter(Boolean).sort()
  const since = (r, day) => { let at = null; for (const d of dates) if (d <= day) { if (P(r, d).level < 4) at = null; else at ??= d } return at }, shutOn = closed(S, T, DATA.asOf), n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
  const go = d => { $('day').value = days.indexOf(d); draw() }
  let open = null; $('day').max = days.length - 1; $('day').value = days.length - 1
  const link = k => { const a = el('a', T[k].title); a.href = T[k].url; return a }
  function detail(r, day) {
    const b = el('blockquote'), p = P(r, day); b.append(el('p', 'Counts as progress: ' + r.counts)); if (r.missing) b.append(el('p', 'Missing: ' + r.missing)); if (r.limit) b.append(el('p', 'Known limit: ' + r.limit))
    for (const [k, q] of r.quotes || []) if (stateOn(T[k], day)) { const e = el('p', `“${q}” `); const a = el('a', k); a.href = T[k].url; e.append(a); b.append(e) }
    for (const [t, l] of [['Makes it true', r.makes], ['Groundwork', r.groundwork], ['Stops it from being true', r.breaks], ['Other known problems', r.trouble]]) { const k = (l || []).filter(k => stateOn(T[k], day)); if (!k.length) continue; const u = el('ul'); k.forEach(k => u.append(el('li', '', link(k), ` (${reopened(T[k], day) ? 'reopened' : stateOn(T[k], day)}${T[k].shipped <= day ? `, out since ${say(T[k].shipped)}` : ''}${T[k].left?.[S.closes] <= day ? `, moved out of the epic on ${say(T[k].left[S.closes])}` : ''})`))); b.append(el('b', t), u) }
    return b
  }
  function draw() {
    const day = days[$('day').value], was = days[Math.max(0, $('day').value - 7)], now = DATA.tickets.filter(t => stateOn(t, day)), shut = now.filter(t => ['done', 'dropped'].includes(stateOn(t, day))).length
    $('date').textContent = say(day)
    const full = real.filter(s => sent(s, day) === 4).length, hole = all.filter(r => r.missing).length
    const end = closed(S, T, day), of = `of ${real.length} promises`, use = d => real.filter(s => sent(s, d) === 4).length
    if (end) {
      const gone = now.filter(t => t.left?.[S.closes] <= end), still = gone.filter(t => !['done', 'dropped'].includes(stateOn(t, day))).length, bad = new Set(all.flatMap(r => [...(r.trouble || []), ...(r.breaks || [])].filter(k => !over(T[k], day)))).size
      $('sum').textContent = `The tracker closed this on ${say(end)}. That day, ${real.filter(s => sent(s, end) >= 3).length} ${of} were built and ${use(end) || 'none'} could be used yet.${day > end ? ` On ${say(day)}, ${use(day)} can be used.` : ''}${gone.length ? ` ${n(gone.length, 'ticket')} had been moved out of it by then, and ${still} of them ${still === 1 ? 'is' : 'are'} still open.` : ''}${bad ? ` ${n(bad, 'reported problem')} ${bad === 1 ? 'is' : 'are'} open.` : ''}`
    } else $('sum').textContent = `The tracker says ${shut} of ${now.length} tickets are closed. The story says ${full} ${of} are true for users, and ${hole} of ${all.length} reasons have a missing piece.`
    const box = $('story'); box.replaceChildren()
    for (const s of S.sentences) {
      if (s.scene) { box.append(el('p', '', el('i', stop(s.text)))); continue }
      const p = el('p'), h = el('span', stop(s.text)); h.style.cssText = `font-size:1.45em;font-weight:${W[sent(s, day)]}`; p.append(h, ' Because ')
      s.because.forEach((r, i) => { const q = P(r, day), b = el('span', r.text); b.style.cssText = `font-weight:${W[q.level]};text-decoration:underline;cursor:pointer`; b.tabIndex = 0; b.setAttribute('role', 'button'); b.setAttribute('aria-expanded', open === r); b.onclick = () => { open = open === r ? null : r; draw() }; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click() } }
        if (i) p.append(i === s.because.length - 1 ? ' and ' : ', '); p.append(b, el('small', ` (${q.word}${q.level === 4 ? ` since ${say(since(r, day))}` : ''}${r.missing ? ', something missing' : ''}${r.limit ? ', with a limit' : ''}${q.trouble ? `, ${n(q.trouble, 'open problem')}` : ''})`)) })
      p.append('.'); box.append(p); for (const w of s.was || []) box.append(el('p', `Until ${say(w.until)} it said: “${w.text}” ${w.why}`)); const r = s.because.find(r => r === open); if (r) box.append(detail(r, day))
    }
    const ch = all.map(r => [r, P(r, was), P(r, day)]).filter(([, a, b]) => a.level !== b.level || a.done !== b.done), u = $('moved'); u.replaceChildren()
    for (const [r, a, b] of ch) u.append(el('li', `${r.text}: ${a.level !== b.level ? `${LEVELS[a.level]} to ${LEVELS[b.level]}` : `still ${LEVELS[b.level]}, ${Math.abs(b.done - a.done)} ${b.done > a.done ? 'more finished underneath' : 'fewer finished underneath'}`}`))
    for (const t of now) if (reopened(t, day)) u.append(el('li', 'Reopened: ', link(t.key)))
    if (!u.children.length) u.append(el('li', 'Nothing moved.'))
  }
  for (const [d, x] of [...M.map(([d, i, a, b]) => [d, `“${S.sentences[i].text}” ${b === 4 ? 'became usable' : b === 3 && a < 3 ? 'was built, not yet out' : a === 4 ? 'stopped being true' : 'turned out not to be finished'}`]), ...(shutOn ? [[shutOn, 'The tracker closed the epic']] : [])].sort((a, b) => a[0] < b[0] ? -1 : 1)) { const b = el('button', say(d)); b.onclick = () => { go(d); $('sum').scrollIntoView() }; $('how').append(el('li', '', b, ' ' + x)) }
  if (!$('how').children.length) $('how').append(el('li', 'No sentence has come true yet.'))
  $('day').oninput = draw; draw()
}
export function page(story, tickets, asOf) {
  const slim = tickets.map(({ key, url, title, history, shipped, unreleased, left }) => ({ key, url, title, history, shipped, unreleased, left })), esc = s => s.replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(story.title)}</title><style>body{font-family:system-ui,sans-serif;line-height:1.5;max-width:46em}#day{width:100%}</style></head><body>
<h1>${esc(story.title)}</h1><p id="sum"></p><div id="story"></div>
<p><label>As of <b id="date"></b><br><input id="day" type="range" min="0"></label></p><h2>How it came true</h2><ul id="how"></ul><h2>Moved in the 7 days before</h2><ul id="moved"></ul>
${story.gone?.length ? `<h2>Promises given up</h2><ul>${story.gone.map(g => `<li>${esc(g.text)} (until ${esc(g.until)}): ${esc(g.why)}</li>`).join('')}</ul>` : ''}<h2>Not in the story</h2>${Object.entries(Object.groupBy(Object.entries(story.aside ?? {}), ([, w]) => w)).map(([w, l]) => `<details><summary>${esc(w)} (${l.length})</summary><ul>${l.map(([k]) => `<li>${esc(tickets.find(t => t.key === k).title)}</li>`).join('')}</ul></details>`).join('')}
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

function main([cmd, a, b, c, ...more]) {
  const read = f => JSON.parse(readFileSync(f, 'utf8'))
  if (cmd === 'from-jira') { const all = [b, c, ...more].filter(Boolean).flatMap(f => read(f).issues ?? [read(f)]), t = fromJira({ issues: [...new Map(all.map(i => [i.key, i])).values()] }, a.replace(/\/$/, '')); writeFileSync('tickets.json', JSON.stringify(t, null, 1)); return console.log(`${t.length} tickets.`) }
  if (cmd === 'check' || cmd === 'view') {
    const t = read(a), s = read(b), bad = check(s, t, cmd === 'check' && c ? read(c) : undefined); if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; return }
    if (cmd === 'check') return console.log('Fine.')
    writeFileSync(c ?? 'story.html', page(s, t, new Date().toLocaleDateString('sv'))); return console.log(c ?? 'story.html')
  }
  console.log('lens.mjs from-jira <site> <search.json>...   writes tickets.json\nlens.mjs check <tickets.json> <story.json> [story-before.json]\nlens.mjs view <tickets.json> <story.json> [out.html]')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2))
