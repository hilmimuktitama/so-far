// The page of a checked update: the text as it was written, and what the tickets say about each claim one touch away.
import { headline } from './claims.mjs'
import { STYLE } from './paragraph-style.mjs'
import { plainTaste, tasteStyle } from './taste.mjs'
import { isValidIsoDay } from './tickets.mjs'
import { escHtml } from './util.mjs'
import { POLICY } from './wild.mjs'

/* global D */
const PAGE = () => {
  const $ = i => document.getElementById(i),
    el = (t, c, ...k) => {
      const e = document.createElement(t)
      if (c) e.className = c
      e.append(...k)
      return e
    },
    words = { todo: 'not started', doing: 'under way', review: 'in review', done: 'finished', dropped: 'given up' }
  let open = null
  const link = x => {
    if (!x.u) return el('span', '', x.t)
    const a = el('a', '', x.t)
    a.href = x.u
    a.target = '_blank'
    a.rel = 'noreferrer'
    return a
  }
  const layer = c => {
    const b = el('div', 'two'),
      few = (label, l, names = words) =>
        l.length &&
        b.append(
          el('p', 'label', label),
          el('ul', '', ...l.map(x => el('li', '', link(x), el('small', '', ' ' + (names[x.s] ?? 'not there yet')))))
        )
    if (c.is === 'old') b.append(el('p', '', `This was right when it was written: ${low(c.then)}`))
    b.append(
      el(
        'p',
        c.is === 'wrong' ? 'stop' : c.is === 'none' || c.is === 'old' ? 'care' : '',
        c.is === 'old' ? 'Since then: ' + low(c.fact) : c.fact
      )
    )
    if (c.judged)
      b.append(
        el('p', 'aside', 'Code only checked that the quote is real. An AI judged that it is about the same thing.')
      )
    for (const [k, q] of c.quotes) b.append(el('p', 'aside', `“${q}” ${k}`))
    few('What stops it', c.stops, { ...words, todo: 'open', done: 'fixed, not out yet' })
    few('Where this comes from', c.tickets)
    few('Open problems that an AI judged not to stop it', c.survives, {
      ...words,
      todo: 'open',
      done: 'fixed, not out yet'
    })
    return b
  }
  const tails = new Map(),
    low = x => x.charAt(0).toLowerCase() + x.slice(1)
  const touch = (e, c) => {
    const y = e.getClientRects()[0]?.top
    const same = open?.e === e
    if (open) {
      open.b.remove()
      open.e.setAttribute('aria-expanded', 'false')
      open = null
    }
    if (!same) {
      // A layer opens after the full stop, so that no punctuation is left alone under it.
      const b = layer(c)
      ;(tails.get(e) ?? e).after(b)
      e.setAttribute('aria-expanded', 'true')
      open = { e, b }
    }
    const y2 = e.getClientRects()[0]?.top
    if (y !== undefined && y2 !== undefined && y2 !== y) scrollBy({ top: y2 - y, behavior: 'instant' })
  }
  const button = (text, c, cls) => {
    const e = el('span', 'ask on ' + cls, text)
    e.tabIndex = 0
    e.setAttribute('role', 'button')
    e.setAttribute('aria-expanded', 'false')
    const say = { wrong: 'does not match the tickets', old: 'out of date', none: 'no ticket behind it' }[c.is]
    if (say) e.setAttribute('aria-label', `${text}: ${say}`)
    e.onclick = () => String(getSelection()) || touch(e, c)
    e.onkeydown = v => {
      if (v.key === 'Enter' || v.key === ' ') {
        v.preventDefault()
        touch(e, c)
      }
    }
    return e
  }
  D.paras.forEach((p, n) => {
    const box = el('div', 'para'),
      here = D.claims.filter(c => c.at[0] === n).sort((a, b) => a.at[1] - b.at[1])
    let at = 0
    here.forEach((c, i) => {
      // Punctuation after a claim stays with it, but never reaches into the next claim.
      const next = here[i + 1],
        e = button(p.slice(c.at[1], c.at[2]), c, 'claim ' + c.is),
        mark = p.slice(c.at[2], next ? Math.max(c.at[2], next.at[1]) : undefined).match(/^[.,;:!?…)\]"'”’]*/)[0],
        tail = el('span', 'plain', mark)
      box.append(el('span', 'plain', p.slice(at, c.at[1])), e, tail)
      tails.set(e, tail)
      at = c.at[2] + mark.length
    })
    box.append(el('span', 'plain', p.slice(at)))
    $('p').append(box)
  })
  if (D.silent.length) {
    $('silent').append(el('p', 'label', 'The project also promises this, and the update does not mention it'))
    for (const s of D.silent) {
      const e = button(s.text.replace(/[.]+$/, ''), s, 'claim'),
        tail = el('span', '', '. ' + s.fact)
      tails.set(e, tail)
      $('silent').append(el('p', '', e, tail))
    }
  }
  addEventListener('keydown', v => {
    if (v.key === 'Escape' && open) {
      const { e, b } = open
      if (b) touch(e)
      e.focus({ preventScroll: true })
    }
  })
}

const MORE = `
#head{font-size:1.05rem;margin:0 0 2rem}
.para{margin:0 0 1.1em}
#p{font-size:clamp(1.1rem,1rem + .5vw,1.25rem);line-height:1.65}
.plain{font-weight:var(--light);color:color-mix(in srgb,currentColor var(--not-yet),transparent)}
.ask.claim{font-weight:500}
.ask.wrong{color:var(--stop);text-decoration:line-through 1px}
.ask.old,.ask.none{color:var(--care);text-decoration:underline dotted 1px}
#silent{margin-top:2.5rem}
#silent:empty{display:none}
#silent .label,.two .label{opacity:.65;font-size:.85rem;margin:.7rem 0 .2rem}
.two ul{list-style:none;margin:0;padding:0}
`

export function updatePage(a, title = 'A checked update') {
  const d = isValidIsoDay(a.day)
      ? new Date(a.day + 'T00:00Z').toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        })
      : '',
    key = [
      a.holds && '<span>Dark words match the tickets.</span>',
      a.wrong && '<span><span class="stop">Red</span> does not.</span>',
      (a.old || a.none) &&
        `<span><span class="care">Amber</span> ${a.old && a.none ? 'is out of date, or has no ticket behind it' : a.old ? 'was right once' : 'has no ticket behind it'}.</span>`,
      '<span>Light words claim nothing that a ticket could show.</span>'
    ].filter(Boolean)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width">
<title>${escHtml(title)}</title>
<style>${tasteStyle(plainTaste({}))}${STYLE}${MORE}</style>
</head>
<body><main id="read">
<p id="note">AI can make mistakes.</p>
<p id="head"><b>${escHtml(headline(a))}</b>${d ? ` As of ${d}.` : ''}</p>
<div id="p"></div>
<div id="silent"></div>
<div id="foot"><p id="key">${key.join(' ')}</p></div>
</main><script>
const D=${JSON.stringify(a).replace(/</g, '\\u003c')};
(${PAGE})()</script></body></html>`
}
