#!/usr/bin/env node
// The whole project in one paragraph. Same files and same progress rules as lens.mjs.
//   paragraph.mjs <tickets.json> <story.json> [out.html]
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { stateOn, over, progress, sentence, closed, check } from './lens.mjs'

// gaps: the agent found that nobody is on it, or no ticket existed yet on that day.
export function data(S, L, today) {
  const T = Object.fromEntries(L.map(t => [t.key, t])), shut = closed(S, T, today), P = (r, d) => progress(r, T, S.release ?? [], d)
  const look = d => S.sentences.map(s => s.scene ? { scene: true } : ({ level: sentence(s, T, S.release ?? [], d),
    gaps: s.because.filter(r => r.missing || P(r, d).word === 'no ticket yet').map(r => r.gap ?? r.text),
    stuck: s.because.flatMap(r => (r.stuck ?? []).filter(([k]) => stateOn(T[k], d) && !over(T[k], d)).map(([, name]) => name)),
    known: s.because.some(r => P(r, d).trouble || P(r, d).broken || (r.limit && P(r, d).level === 4)) }))
  const every = [...new Set(L.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))].filter(d => d && d <= today).sort()
  const days = [...new Set([every[0], ...every.filter((d, i) => i && JSON.stringify(look(d)) !== JSON.stringify(look(every[i - 1]))), shut, today])].filter(Boolean).sort()
  const title = k => T[k].title, link = k => ({ k, t: title(k), u: T[k].url, history: T[k].history, shipped: T[k].shipped, unreleased: T[k].unreleased })
  return { title: S.title, shut, frames: days.map(d => ({ d, s: look(d) })),
    s: S.sentences.map(s => ({ t: s.text, was: s.was ?? [], because: (s.because ?? []).map(r => ({ text: r.text, missing: r.missing, limit: r.limit, stuck: (r.stuck ?? []).map(([k, name]) => ({ ...link(k), name })), makes: [...r.makes ?? [], ...r.groundwork ?? []].map(link), problems: [...r.breaks ?? [], ...r.trouble ?? []].map(link) })) })),
    gone: S.gone ?? [], aside: Object.entries(Object.groupBy(Object.entries(S.aside ?? {}), ([, why]) => why)).map(([why, l]) => ({ why, l: l.map(([k]) => link(k)) })) }
}

const PAGE = () => {
  const $ = i => document.getElementById(i), el = (t, x, ...k) => { const e = document.createElement(t); if (x) e.textContent = x; e.append(...k); return e }
  const say = d => new Date(d + 'T00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const list = (l, day) => el('ul', '', ...l.map(x => { const a = el('a', x.t); a.href = x.u; const s = day && stateOn(x, day); return el('li', '', a, s ? ` (${s})` : '') }))
  let open = -1
  const stop = x => /[.!?…]$/.test(x) ? x : x + '.'
  const spans = D.s.map((s, i) => { if (D.frames[0].s[i].scene) { const e = el('em', stop(s.t)); $('p').append(e, ' '); return e }
    const e = el('span'); e.tabIndex = 0; e.setAttribute('role', 'button'); e.onclick = () => { open = open === i ? -1 : i; draw() }; e.onkeydown = v => { if (v.key === 'Enter' || v.key === ' ') { v.preventDefault(); e.click() } }; $('p').append(e, ' '); return e })
  function draw() {
    const f = D.frames[$('d').value]
    // Two looks only. Bold works today, light does not yet. Anything else is said in words.
    spans.forEach((e, i) => { const s = f.s[i]; if (s.scene) return; const on = s.level === 4; e.className = on ? 'on' : ''; e.textContent = stop(D.s[i].t); e.setAttribute('aria-expanded', open === i); e.setAttribute('aria-label', `${stop(D.s[i].t)} ${on ? 'Works today.' : 'Does not work yet.'}`) })
    $('date').textContent = say(f.d); $('shut').textContent = f.d === D.shut ? ' The tracker says: done.' : ''
    const real = f.s.filter(s => !s.scene), on = real.filter(s => s.level === 4), bad = on.filter(s => s.known).length, gaps = real.flatMap(s => s.gaps), stuck = [...new Set(real.flatMap(s => s.stuck))]
    $('key').replaceChildren(...(on.length === real.length ? [el('b', 'All of this works today.')] : !on.length ? ['None of this works yet.'] : [el('b', 'Bold works today.'), ' ', el('i', 'Light does not yet.')]), bad ? ` ${bad === 1 ? 'One bold sentence has' : `${bad} bold sentences have`} known problems. Click to see them.` : '')
    $('stuck').textContent = stuck.length ? `Stuck: ${stuck.slice(0, 3).join('; ')}${stuck.length > 3 ? `; and ${stuck.length - 3} more` : ''}.` : ''
    $('gaps').textContent = gaps.length ? `Nobody is on: ${gaps.slice(0, 3).join('; ')}${gaps.length > 3 ? `; and ${gaps.length - 3} more. Click a sentence to see its gaps` : ''}.` : ''
    const m = $('more'); m.replaceChildren(); if (open < 0) return
    for (const w of D.s[open].was) m.append(el('p', `Until ${say(w.until)} it said: “${w.text}” ${w.why}`))
    for (const r of D.s[open].because) {
      m.append(el('p', 'Because ' + r.text + '.')); const makes = r.makes.filter(x => stateOn(x, f.d)), bad = r.problems.filter(x => !over(x, f.d))
      const held = r.stuck.filter(x => stateOn(x, f.d) && !over(x, f.d)); if (held.length) m.append(el('p', 'Stuck:'), list(held))
      if (r.missing) m.append(el('p', 'Missing: ' + r.missing)); if (r.limit) m.append(el('p', 'Known limit: ' + r.limit))
      if (bad.length) m.append(el('p', 'Known problems:'), list(bad)); if (makes.length) m.append(el('details', '', el('summary', `The work (${makes.length})`), list(makes, f.d)))
    }
  }
  const out = D.aside.reduce((n, a) => n + a.l.length, 0)
  if (out) $('out').append(el('details', '', el('summary', `What this leaves out: ${out} ticket${out === 1 ? '' : 's'}`), ...D.aside.flatMap(a => [el('p', `${a.why} (${a.l.length})`), list(a.l)])))
  if (D.gone.length) $('out').append(el('details', '', el('summary', `Promises given up: ${D.gone.length}`), el('ul', '', ...D.gone.map(g => el('li', `${g.text} (until ${say(g.until)}): ${g.why}`)))))
  $('d').max = D.frames.length - 1; $('d').value = D.frames.length - 1; $('d').oninput = draw; draw()
}

export const page = (S, L, today) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${S.title.replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])}</title><style>
body{font-family:system-ui,sans-serif;line-height:1.5}main{max-width:42em}#p{font-size:clamp(1.25rem,4.4vw,1.7rem);line-height:1.5;margin:0 0 .8em}#p span,#key i{font-weight:300;opacity:.7}#p span{cursor:pointer;transition:font-weight .4s,opacity .4s}#p .on{font-weight:750;opacity:1}#p span:hover,#p span:focus-visible,#p span[aria-expanded=true]{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em}#key i{font-style:normal}#p em{opacity:.75}p:empty{display:none}input{width:100%}ul{padding-left:1.2em}a{color:inherit}summary{cursor:pointer}@media(prefers-reduced-motion:reduce){#p span{transition:none}}</style></head><body><main>
<p id="p"></p><p id="key"></p><p id="stuck"></p><p id="gaps"></p><div id="more"></div><details><summary>How it got here</summary><p><label><b id="date"></b>.<span id="shut"></span><input id="d" type="range" min="0"></label></p></details><div id="out"></div></main><script>
const D=${JSON.stringify(data(S, L, today)).replace(/</g, '\\u003c')};
${stateOn}
${over}
(${PAGE})()</script></body></html>`

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b, out = 'paragraph.html'] = process.argv.slice(2)
  if (!b) { console.error('paragraph.mjs <tickets.json> <story.json> [out.html]'); process.exit(1) }
  const L = JSON.parse(readFileSync(a, 'utf8')), S = JSON.parse(readFileSync(b, 'utf8')), bad = check(S, L)
  if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
  writeFileSync(out, page(S, L, new Date().toLocaleDateString('sv'))); console.log(out)
}
