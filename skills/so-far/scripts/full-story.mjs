// The full story on one page, with every reason and ticket. The short one is paragraph.mjs.
import { safeUrl } from './tickets.mjs'
import { closed, LEVELS, moments, over, progress, reopened, sentence, stateOn } from './progress.mjs'
import { escHtml as esc, groupBy } from './util.mjs'

// Runs in the browser. The functions it needs are copied into the page beside it.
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
  if (!days.length) days.push(DATA.asOf)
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
    if (r.more) b.append(el('p', r.more))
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
      ['Other known problems', r.trouble],
      [
        'Waiting on',
        [...new Set((r.stuck || []).map(([k]) => k))].filter(
          k =>
            T[k] &&
            ![...(r.makes || []), ...(r.groundwork || []), ...(r.breaks || []), ...(r.trouble || [])].includes(k) &&
            !over(T[k], day)
        )
      ]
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
        h = el('span', stop(sent(s, day) < 4 ? (s.yet ?? s.text) : s.text))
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
const POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-src 'none'; form-action 'none'"
const STYLE = `
:root { color-scheme: light dark }
body { font-family: system-ui, sans-serif; line-height: 1.5; max-width: 46em; margin: 2rem auto; padding: 0 1.25rem }
.note { margin: 0 0 1rem; font-size: .8rem; opacity: .7 }
#day { width: 100%; accent-color: currentColor }
summary { list-style: none; cursor: pointer; text-decoration: underline 1px color-mix(in srgb, currentColor 30%, transparent); text-underline-offset: .22em }
summary::-webkit-details-marker { display: none }
@media print { #day { display: none } }
`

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
  }))
  const list = items => `<ul>${items.map(x => `<li>${x}</li>`).join('')}</ul>`
  const gone = (story.gone ?? []).map(g => `${esc(g.text)} (until ${esc(g.until)}): ${esc(g.why)}`)
  const aside = Object.entries(groupBy(Object.entries(story.aside ?? {}), ([, why]) => why)).map(
    ([why, l]) =>
      `<details><summary>${esc(why)} (${l.length})</summary>${list(l.map(([k]) => esc(byKey.get(k)?.title ?? k)))}</details>`
  )
  const json = JSON.stringify({ story, tickets: slim, asOf }).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width">
<title>${esc(story.title)}</title>
<style>${STYLE}</style>
</head>
<body>
<p class="note">AI can make mistakes.</p>
<h1>${esc(story.title)}</h1><p id="sum"></p><div id="story"></div>
<p><label>As of <b id="date"></b><br><input id="day" type="range" min="0"></label></p>
<h2>How it came true</h2><ul id="how"></ul>
<h2>Moved in the 7 days before</h2><ul id="moved"></ul>
${gone.length ? `<h2>Promises given up</h2>${list(gone)}` : ''}
<h2>Not in the story</h2>${aside.join('')}
<script>const DATA=${json},LEVELS=${JSON.stringify(LEVELS)};
${stateOn}
${progress}
${over}
const sentence=${sentence};
${moments}
${closed}
${reopened}
(${PAGE})()</script></body></html>`
}
