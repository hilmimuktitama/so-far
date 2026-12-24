#!/usr/bin/env node
// The whole project in one paragraph, which opens in place, one layer at a time.
// Same files and same progress rules as lens.mjs.
//   paragraph.mjs <tickets.json> <story.json> [out.html]
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { stateOn, over, progress, sentence, closed, check, open } from './lens.mjs'

export function data(S, L, today) {
  const T = Object.fromEntries(L.map(t => [t.key, t])), shut = closed(S, T, today), P = (r, d) => progress(r, T, S.release ?? [], d)
  const every = [...new Set(L.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))].filter(d => d && d <= today).sort()
  const since = (r, d) => { let at = null; for (const x of every) if (x <= d) { if (P(r, x).level < 4) at = null; else at ??= x } return at }
  // gap: the agent found that nobody is on it, or no ticket existed yet on that day.
  // tone: "stop" when something blocks it or breaks it, "care" when something could go wrong. Worked out here from open tickets, never stated by the agent.
  const reason = (r, d) => { const { level, word, trouble, broken } = P(r, d), live = k => stateOn(T[k], d) && !over(T[k], d), named = l => (r.risk ?? []).filter(([k]) => l?.includes(k) && live(k)).map(([, name]) => name)
    const stuck = (r.stuck ?? []).filter(([k]) => live(k)).map(([, name]) => name), broke = named(r.breaks), risk = named(r.trouble); return { level, word, stuck, broke, risk, tone: stuck.length || (r.breaks ?? []).some(live) ? 'stop' : risk.length ? 'care' : '', ...(level === 4 && { since: since(r, d) }),
    gap: r.missing || word === 'no ticket yet' ? r.gap ?? r.text : null,
    known: !!(trouble || broken || (r.limit && level === 4)) } }
  const look = d => S.sentences.map(s => s.scene ? { scene: true } : { level: sentence(s, T, S.release ?? [], d), r: s.because.map(r => reason(r, d)) })
  const days = [...new Set([every[0], ...every.filter((d, i) => i && JSON.stringify(look(d)) !== JSON.stringify(look(every[i - 1]))), shut, today])].filter(Boolean).sort()
  const link = k => ({ k, t: T[k].title, u: T[k].url, history: T[k].history, shipped: T[k].shipped, unreleased: T[k].unreleased })
  return { title: S.title, shut, frames: days.map(d => ({ d, s: look(d) })),
    s: S.sentences.map(s => ({ t: s.text, was: s.was ?? [], r: (s.because ?? []).map(r => ({ t: r.text, more: r.more, counts: r.counts, limit: r.limit, quotes: r.quotes ?? [], makes: (r.makes ?? []).map(link), ground: (r.groundwork ?? []).map(link), problems: [...r.breaks ?? [], ...r.trouble ?? []].map(link) })) })),
    gone: S.gone ?? [], aside: Object.entries(Object.groupBy(Object.entries(S.aside ?? {}), ([, why]) => why)).map(([why, l]) => ({ why, l: l.map(([k]) => link(k)) })) }
}

const PAGE = () => {
  const $ = i => document.getElementById(i), el = (t, c, ...k) => { const e = document.createElement(t); if (c) e.className = c; e.append(...k); return e }
  const say = d => new Date(d + 'T00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), stop = x => /[.!?…]$/.test(x) ? x : x + '.'
  const still = matchMedia('(prefers-reduced-motion: reduce)'), ease = 'cubic-bezier(.22,.7,.2,1)', frame = () => D.frames[$('d').value]
  const at = { s: -1, r: -1, w: false }   // where the reader is: sentence, reason, work
  const word = (text, fn, cls = '') => { const e = el('span', 'ask ' + cls, text); e.tabIndex = 0; e.setAttribute('role', 'button'); e.onclick = v => { if (String(getSelection())) return; v.stopPropagation(); fn() }; return e }

  // One change at a time. What follows the reader's place steps back, moves unseen, and returns. What they are reading stays where it is.
  let busy = Promise.resolve()
  const fade = (l, a, b, ms) => Promise.all(l.map(e => e.animate([{ opacity: a }, { opacity: b }], { duration: still.matches ? 0 : ms, easing: 'ease', fill: 'both' }).finished.catch(() => {})))
  const follow = e => { const l = []; for (let x = e; x && x.id !== 'read'; x = x.parentElement) for (let n = x.nextElementSibling; n; n = n.nextElementSibling) l.push(n); return l }
  function change(e, mutate) {
    return busy = busy.then(async () => {
      const rest = follow(e); await fade(rest, 1, 0, 110)
      const y = e.getClientRects()[0]?.top, fresh = mutate(); const y2 = e.getClientRects()[0]?.top; if (y !== undefined && y2 !== undefined) scrollBy({ top: y2 - y, behavior: 'instant' })
      if (fresh) { const h = fresh.offsetHeight; fresh.style.overflow = 'clip'; fresh.animate([{ height: 0, opacity: 0 }, { height: h * .9 + 'px', opacity: .6, offset: .6 }, { height: h + 'px', opacity: 1 }], { duration: still.matches ? 0 : 420, easing: ease }).finished.catch(() => {}).then(() => fresh.style.overflow = '') }
      rest.forEach(x => x.getAnimations().forEach(a => a.cancel())); fade(rest.filter(x => x.isConnected), 0, 1, 460).then(() => rest.forEach(x => x.getAnimations().forEach(a => a.cancel())))
      fresh?.lastElementChild && (() => { const b = fresh.getBoundingClientRect(); if (b.bottom > innerHeight && b.top > 80) scrollBy({ top: Math.min(b.bottom - innerHeight + 40, b.top - 80), behavior: still.matches ? 'instant' : 'smooth' }) })()
      try { history.replaceState(null, '', at.s < 0 ? '#' : `#${at.s + 1}${at.r < 0 ? '' : '.' + (at.r + 1)}`) } catch {}
    })
  }

  const spans = D.s.map((s, i) => { const e = D.frames[0].s[i].scene ? el('em', '', stop(s.t)) : word(stop(s.t), () => sentence(i), 's'); $('p').append(e, ' '); return e })
  let one = null, two = null, three = null, phrases = []
  const tint = (e, t) => { e.classList.toggle('stop', t === 'stop'); e.classList.toggle('care', t === 'care') }, worst = s => ['stop', 'care'].find(t => s.r.some(r => r.tone === t))
  const mark = () => { $('foot').classList.toggle('back', at.s >= 0); spans.forEach((e, i) => { const s = frame().s[i]; if (s.scene) { e.classList.toggle('quiet', at.s >= 0); return } e.classList.toggle('on', s.level === 4); tint(e, worst(s)); e.classList.toggle('quiet', at.s >= 0 && at.s !== i); e.setAttribute('aria-expanded', at.s === i) })
    phrases.forEach((e, i) => { e.classList.toggle('on', frame().s[at.s].r[i].level === 4); tint(e, frame().s[at.s].r[i].tone); e.classList.toggle('quiet', at.r >= 0 && at.r !== i); e.setAttribute('aria-expanded', at.r === i) }) }

  // Layer 1: the same sentence, told a little more slowly.
  function layer1() {
    const s = D.s[at.s], told = s.r.some(r => r.more), b = el('div', 'one'); phrases = s.r.map((r, i) => word(told ? stop(r.more ?? r.t) : r.t + (i === s.r.length - 1 ? '.' : ''), () => reason(i)))
    if (!told) b.append('Because ')
    phrases.forEach((e, i) => { if (i) b.append(told ? ' ' : i === phrases.length - 1 ? ' and ' : ', '); b.append(e) })
    for (const w of s.was) b.append(el('p', 'aside', `Until ${say(w.until)} this said: “${w.text}” ${w.why}`))
    return b
  }
  // Layer 2: what it looks like, and where it stands. Words, not a status.
  function layer2() {
    const r = D.s[at.s].r[at.r], n = frame().s[at.s].r[at.r], b = el('div', 'two'), work = [...r.makes, ...r.ground].filter(x => stateOn(x, frame().d)), bad = r.problems.filter(x => !over(x, frame().d))
    const where = { usable: `People have had this since ${say(n.since ?? frame().d)}.`, built: 'It is built, but not out yet.', 'being built': 'It is being worked on.', groundwork: 'Only the groundwork is there so far.', 'not started': 'It has not been started.', 'no ticket yet': '', dropped: 'It was given up.', broken: 'It was built, but a problem stops it from working.' }[n.word]
    b.append(el('p', '', r.counts), el('p', '', [where, n.gap ? `Nobody is on ${n.gap}.` : '', r.limit ? `One limit: ${stop(r.limit)}` : ''].filter(Boolean).join(' ')))
    const why = (cls, label, l) => l.length && b.append(el('p', '', el('span', cls, label), ` ${l.join('; ')}.`))
    why('stop', 'Waiting on:', n.stuck); why('stop', 'What stops it:', n.broke); why('care', 'Could go wrong:', n.risk)
    if (bad.length > n.broke.length + n.risk.length) b.children[1].append(bad.length === 1 ? ' It has one known problem.' : ` It has ${bad.length} known problems.`)
    if (work.length || bad.length) { const w = word('Where this comes from', () => tickets(w), 'work'); w.setAttribute('aria-expanded', false); b.append(w) }
    return b
  }
  const link = x => { const a = el('a', '', x.t); a.href = x.u; a.target = '_blank'; a.rel = 'noreferrer'; return a }
  // Layer 3: where it comes from. A handful at a time, open work first, the rest only if asked.
  function layer3() {
    const r = D.s[at.s].r[at.r], day = frame().d, words = { todo: 'not started', doing: 'under way', review: 'in review', done: 'finished', dropped: 'given up' }, order = ['doing', 'review', 'todo', 'done', 'dropped']
    const sort = l => l.filter(x => stateOn(x, day)).sort((a, b) => order.indexOf(stateOn(a, day)) - order.indexOf(stateOn(b, day))), items = l => l.map(x => el('li', '', link(x), el('small', '', ' ' + words[stateOn(x, day)])))
    const b = el('div', 'three'), few = (label, l) => { if (!l.length) return; const u = el('ul', '', ...items(l.slice(0, 4))); b.append(el('p', 'label', label), u)
      const rest = l.slice(4); if (rest.length) { const w = word(`and ${rest.length} more`, () => change(w, () => { const m = el('ul', '', ...items(rest)); w.after(m); w.hidden = true; m.querySelector('a').focus({ preventScroll: true }); return m }), 'go'); b.append(w) } }
    few('Known problems', sort(r.problems).filter(x => !over(x, day))); few('What makes it true', sort(r.makes)); few('What prepared the way', sort(r.ground))
    for (const [k, q] of r.quotes) { const x = [...r.makes, ...r.ground, ...r.problems].find(x => x.k === k); if (!x || stateOn(x, day)) b.append(el('p', 'aside', `“${q}” ${k}`)) } return b
  }
  const shut = n => { if (n <= 1) { one?.remove(); one = null; phrases = [] } if (n <= 2) { two?.remove(); two = null } three?.remove(); three = null }
  const sentence = (i, r = -1) => change(spans[i], () => { const same = at.s === i && r < 0; shut(1); at.s = same ? -1 : i; at.r = -1; at.w = false; $('hint').hidden = true; if (!same) { one = layer1(); spans[i].after(one); if (r >= 0) { at.r = r; two = layer2(); phrases[r].after(two) } } mark(); return same ? null : one })
  const reason = i => change(phrases[i], () => { const same = at.r === i; shut(2); at.r = same ? -1 : i; at.w = false; if (!same) { two = layer2(); phrases[i].after(two) } mark(); return same ? null : two })
  const tickets = w => change(w, () => { at.w = !at.w; w.setAttribute('aria-expanded', at.w); if (at.w) { three = layer3(); w.after(three) } else shut(3); return three })

  // The keyboard walks the same path: up and down along a layer, right to go deeper, left to come back.
  addEventListener('keydown', async v => {
    const e = document.activeElement, layer = e?.classList.contains('s') ? 1 : phrases.includes(e) ? 2 : e?.matches('.work,.go') ? 3 : 0, row = layer === 1 ? spans.filter(x => x.matches('.s')) : layer === 2 ? phrases : []
    if ((v.key === 'Enter' || v.key === ' ') && layer) { v.preventDefault(); e.click() }
    else if ((v.key === 'ArrowDown' || v.key === 'ArrowUp') && row.length) { v.preventDefault(); row[row.indexOf(e) + (v.key === 'ArrowDown' ? 1 : -1)]?.focus() }
    else if (v.key === 'ArrowRight' && layer) { v.preventDefault(); if (e.getAttribute('aria-expanded') !== 'true') { e.click(); await busy } else (layer === 1 ? phrases[0] : layer === 2 ? two?.querySelector('.work') : null)?.focus() }
    else if ((v.key === 'ArrowLeft' && layer) || v.key === 'Escape') { if (at.s < 0) return; v.preventDefault(); const back = at.w ? two.querySelector('.work') : at.r >= 0 ? phrases[at.r] : spans[at.s]; back.focus({ preventScroll: true }); back.click() }
  })

  function day() {
    const f = frame(); $('date').textContent = say(f.d); $('shut').textContent = f.d === D.shut ? ' The tracker says: done.' : ''
    const real = f.s.map((s, i) => ({ ...s, i })).filter(s => !s.scene), on = real.filter(s => s.level === 4), bad = real.some(s => worst(s)) ? 0 : on.filter(s => s.r.some(r => r.known)).length
    $('key').replaceChildren(...(on.length === real.length ? [el('b', '', 'All of this works today.')] : !on.length ? ['None of this works yet.'] : [el('b', '', 'Bold works today.'), ' ', el('i', '', 'Light does not yet.')]), bad ? ` ${bad === 1 ? 'One bold sentence has' : `${bad} bold sentences have`} known problems.` : '')
    // Each thing that needs attention leads to its own place in the story.
    const line = (id, label, pick) => { const seen = new Set(), l = real.flatMap(s => s.r.flatMap((r, j) => pick(r).filter(x => !seen.has(x) && seen.add(x)).map(x => [x, s.i, j]))), n = l.length - 3
      $(id).replaceChildren(...(l.length ? [el('span', id === 'stuck' ? 'stop' : id === 'risk' ? 'care' : '', label), ' ', ...l.slice(0, 3).flatMap(([x, i, j], k) => [k ? '; ' : '', word(x, () => sentence(i, j), 'go')]), n > 0 ? `; and ${n} more.` : '.'] : [])) }
    line('stuck', 'Stuck:', r => [...r.stuck, ...r.broke]); line('risk', 'Could go wrong:', r => r.risk); line('gaps', 'Nobody is on:', r => r.gap ? [r.gap] : [])
    if (at.s >= 0) { const { s, r } = at; shut(1); at.w = false; one = layer1(); spans[s].after(one); if (r >= 0) { two = layer2(); phrases[r].after(two) } }
    mark()
  }
  const out = D.aside.reduce((n, a) => n + a.l.length, 0)
  if (out) $('out').append(el('details', '', el('summary', '', `What this leaves out: ${out} ticket${out === 1 ? '' : 's'}`), ...D.aside.flatMap(a => [el('p', '', a.why), el('ul', '', ...a.l.map(x => el('li', '', link(x))))])))
  if (D.gone.length) $('out').append(el('details', '', el('summary', '', `Promises given up: ${D.gone.length}`), el('ul', '', ...D.gone.map(g => el('li', '', `${g.text} (until ${say(g.until)}): ${g.why}`)))))
  $('d').max = D.frames.length - 1; $('d').value = D.frames.length - 1; $('d').oninput = day; day(); if (D.frames.length < 3) $('past').hidden = true
  const [, s, r] = location.hash.match(/^#(\d+)(?:\.(\d+))?$/) ?? []; if (D.s[s - 1]?.r.length) sentence(s - 1, D.s[s - 1].r[r - 1] ? r - 1 : -1)
}

const STYLE = `
:root{color-scheme:light dark;--stop:light-dark(#c62828,#ff7b72);--care:light-dark(#b36b00,#e0a33a)}
body{font-family:system-ui,sans-serif;background:var(--background,Canvas);color:var(--foreground,CanvasText);line-height:1.6;margin:0;-webkit-font-smoothing:antialiased}
main{max-width:38rem;margin:clamp(1.5rem,7vw,5rem) auto;padding:0 1.25rem}
#note{margin:0 0 1rem;font-size:.8rem;opacity:.7}
#p{font-size:clamp(1.3rem,1.1rem + 1.1vw,1.625rem);line-height:1.55;letter-spacing:-.011em;text-wrap:pretty}
.ask{cursor:pointer;border-radius:3px;font-weight:300;color:color-mix(in srgb,currentColor 78%,transparent);transition:color .35s,opacity .45s;text-decoration:underline transparent 1px;text-underline-offset:.24em;transition-property:color,opacity,text-decoration-color}
.ask.on{font-weight:680;color:inherit}
em{color:color-mix(in srgb,currentColor 78%,transparent);transition:opacity .45s}
.quiet{opacity:.42}
@media(hover:hover){.ask:hover{text-decoration-color:color-mix(in srgb,currentColor 45%,transparent)}.quiet:hover{opacity:.85}}
.stop,.ask.stop{text-decoration:underline solid 2px var(--stop);text-underline-offset:.26em}.care,.ask.care{text-decoration:underline solid 1.5px color-mix(in srgb,var(--care) 90%,transparent);text-underline-offset:.26em}@media(hover:hover){.ask.care:hover{text-decoration-color:var(--care)}}
.ask:focus-visible{outline:2px solid color-mix(in srgb,currentColor 55%,transparent);outline-offset:3px;opacity:1}
.one,.two,.three{letter-spacing:0;text-wrap:pretty}
.one{font-size:1.125rem;line-height:1.65;padding:.7rem 0 1.1rem 1.35rem}
.two{font-size:1rem;line-height:1.65;padding:.45rem 0 .8rem 1.35rem}
.two p,.three p{margin:0 0 .5rem}
.three{font-size:.9rem;line-height:1.55;padding:.5rem 0 .2rem}
.three .label{opacity:.7;margin:.7rem 0 .1rem}.three a{text-decoration-color:transparent}.three a:hover,.three a:focus-visible{text-decoration-color:currentColor}.three ul{list-style:none;margin:0;padding:0}.three li{margin:.3rem 0}.three small{opacity:.7;font-size:1em}
.work,.go{font-weight:400;text-decoration-color:color-mix(in srgb,currentColor 35%,transparent)}
.aside{opacity:.75;font-size:.95em;margin:.6rem 0 0}
a{color:inherit;text-decoration:underline 1px color-mix(in srgb,currentColor 35%,transparent);text-underline-offset:.22em}a:hover{text-decoration-color:currentColor}
#foot{margin-top:2.2rem;font-size:.95rem}#foot p{margin:.35rem 0}#foot p:empty{display:none}#key i{font-style:normal;font-weight:300;opacity:.8}#hint{opacity:.7}#foot{transition:opacity .45s}#foot.back:not(:hover):not(:focus-within){opacity:.55}
details{margin-top:.6rem}summary{cursor:pointer;opacity:.7}summary:hover{opacity:1}details ul{padding-left:1.1em}input{width:100%}
@media(max-width:30rem){.one,.two{padding-left:.9rem}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}`

export const page = (S, L, today) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${S.title.replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])}</title><style>${STYLE}</style></head><body><main id="read">
<p id="note">*AI can make mistakes</p>
<div id="p"></div><div id="foot"><p id="key"></p><p id="stuck"></p><p id="risk"></p><p id="gaps"></p><p id="hint">Click a sentence for more detail.</p><details id="past"><summary>How it got here</summary><p><label><b id="date"></b>.<span id="shut"></span><input id="d" type="range" min="0"></label></p></details><div id="out"></div></div></main><script>
const D=${JSON.stringify(data(S, L, today)).replace(/</g, '\\u003c')};
${stateOn}
${over}
(${PAGE})()</script></body></html>`

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b, out = 'paragraph.html'] = process.argv.slice(2)
  if (!b) { console.error('paragraph.mjs <tickets.json> <story.json> [out.html]'); process.exit(1) }
  const { list: L, story: S, day, headings } = open(a, b), bad = check(S, L, undefined, headings)
  if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
  writeFileSync(out, page(S, L, day)); console.log(out)
}
