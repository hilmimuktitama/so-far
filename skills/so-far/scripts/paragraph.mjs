#!/usr/bin/env node
// The whole project in one paragraph, which opens in place, one layer at a time.
// Same files and same progress rules as lens.mjs.
//   paragraph.mjs <tickets.json> <story.json> [out.html] [taste.json]
import { realpathSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { stateOn, over, progress, sentence, closed, check, open, safeUrl, groupBy } from './lens.mjs'
import { openTaste, plainTaste, tasteStyle, wildFiles } from './taste.mjs'
import { AFTER, BEFORE, isWild, POLICY, seal } from './wild.mjs'

export function data(S, L, today) {
  const T = Object.create(null)
  for (const t of L) if (t?.key) T[t.key] = t
  const every = [...new Set(L.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))]
    .filter(d => d && (!today || d <= today))
    .sort()
  const asOf = today || every.at(-1) || new Date().toLocaleDateString('sv')
  const shut = closed(S, T, asOf),
    P = (r, d) => progress(r, T, S.release ?? [], d),
    uniq = l => [...new Set(l)]
  const since = (r, d) => {
    let at = null
    for (const x of every)
      if (x <= d) {
        if (P(r, x).level < 4) at = null
        else at ??= x
      }
    return at
  }
  // gap: the agent found that nobody is on it, or no ticket existed yet on that day.
  // tone: "stop" when something blocks it or breaks it, "care" when something could go wrong. Worked out here from open tickets, never stated by the agent.
  const reason = (r, d) => {
    const { level, word, trouble, broken } = P(r, d),
      live = k => Object.hasOwn(T, k) && stateOn(T[k], d) && !over(T[k], d),
      riskMap = new Map(r.risk ?? [])
    const stuck = uniq((r.stuck ?? []).filter(([k]) => live(k)).map(([, name]) => name)),
      broke = uniq((r.breaks ?? []).filter(live).map(k => riskMap.get(k) ?? (T[k].title || k))),
      risk = uniq(
        (r.risk ?? [])
          .filter(([k]) => r.trouble?.includes(k) && !r.breaks?.includes(k) && live(k))
          .map(([, name]) => name)
      )
    const named = new Set([...(r.breaks ?? []), ...(r.risk ?? []).map(([k]) => k)].filter(live))
    const other = (r.trouble ?? []).filter(k => live(k) && !named.has(k)).length
    return {
      level,
      word,
      stuck,
      broke,
      risk,
      other,
      tone: stuck.length || broke.length ? 'stop' : risk.length ? 'care' : '',
      ...(level === 4 && { since: since(r, d) }),
      gap: r.missing || word === 'no ticket yet' ? (r.gap ?? r.text) : null,
      known: !!(trouble || broken || (r.limit && level === 4))
    }
  }
  const look = d =>
    S.sentences.map(s =>
      s.scene ? { scene: true } : { level: sentence(s, T, S.release ?? [], d), r: s.because.map(r => reason(r, d)) }
    )
  const days = [
    ...new Set([
      every[0],
      ...every.filter((d, i) => i && JSON.stringify(look(d)) !== JSON.stringify(look(every[i - 1]))),
      shut,
      asOf
    ])
  ]
    .filter(Boolean)
    .sort()
  const link = k => ({
    k,
    t: T[k].title,
    u: safeUrl(T[k].url),
    history: T[k].history,
    shipped: T[k].shipped,
    unreleased: T[k].unreleased
  })
  // How much is finished underneath. Not part of what decides the days, or every closed ticket would become one.
  const count = d =>
    S.sentences.map(s =>
      (s.because ?? []).map(r => {
        const { done, of } = P(r, d)
        return { done, of }
      })
    )
  return {
    title: S.title,
    shut,
    frames: days.map(d => {
      const n = count(d)
      return { d, s: look(d).map((s, i) => (s.scene ? s : { ...s, r: s.r.map((r, j) => ({ ...r, ...n[i][j] })) })) }
    }),
    s: S.sentences.map(s => ({
      t: s.text,
      was: s.was ?? [],
      r: (s.because ?? []).map(r => ({
        t: r.text,
        more: r.more,
        counts: r.counts,
        limit: r.limit,
        quotes: r.quotes ?? [],
        makes: (r.makes ?? []).map(link),
        ground: (r.groundwork ?? []).map(link),
        problems: [...(r.breaks ?? []), ...(r.trouble ?? [])].map(link)
      }))
    })),
    gone: S.gone ?? [],
    aside: Object.entries(groupBy(Object.entries(S.aside ?? {}), ([, why]) => why)).map(([why, l]) => ({
      why,
      l: l.map(([k]) => link(k))
    }))
  }
}

const PAGE = () => {
  const $ = i => document.getElementById(i),
    el = (t, c, ...k) => {
      const e = document.createElement(t)
      if (c) e.className = c
      e.append(...k)
      return e
    }
  const say = d =>
      new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      }),
    stop = x => (/[.!?…]$/.test(x) ? x : x + '.')
  const still = CALM ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: true },
    frame = () => D.frames[$('d').value]
  const at = { s: -1, r: -1, w: false } // where the reader is: sentence, reason, work
  const word = (text, fn, cls = '') => {
    const e = el('span', 'ask ' + cls, text)
    e.tabIndex = 0
    e.setAttribute('role', 'button')
    e.onclick = v => {
      if (String(getSelection())) return
      v.stopPropagation()
      fn()
    }
    return e
  }

  // One change at a time. What was touched stays where it is, and nothing slides or blinks. The new layer fades in, and the rest dims.
  let busy = Promise.resolve(),
    seq = 0
  // Next to a wild taste the page is sealed, and the page around it opens the tickets and remembers the place.
  const sealed = window.name.startsWith('so-far') && parent !== window
  if (sealed)
    addEventListener('click', v => {
      const a = v.target.closest?.('a[href]')
      if (a && !/^(#|blob:)/i.test(a.getAttribute('href'))) {
        v.preventDefault()
        parent.postMessage({ link: a.getAttribute('href') }, '*')
      }
    })
  function hold(e, mutate) {
    const y = e.getClientRects()[0]?.top,
      was = scrollY
    document.body.style.minHeight = ''
    const fresh = mutate(),
      y2 = e.getClientRects()[0]?.top
    // Near the end, a closing layer can leave the page too short to stay where it is. Keep that room until the next change.
    const to = y === undefined || y2 === undefined ? was : scrollY + y2 - y,
      need = Math.ceil(to + innerHeight)
    if (need > document.documentElement.scrollHeight) document.body.style.minHeight = need + 'px'
    if (to !== scrollY) scrollTo({ top: to, behavior: 'instant' })
    return fresh
  }
  // Only for a reader who asked to go to a place they cannot see, by a link.
  const reach = e => {
    const b = e?.getBoundingClientRect()
    if (b && (b.top < 0 || b.bottom > innerHeight)) {
      document.body.style.minHeight = ''
      e.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
  }
  function change(e, mutate) {
    const id = ++seq
    return (busy = busy.then(() => {
      const fresh = hold(e, mutate)
      if (fresh && !still.matches && id === seq)
        fresh.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease' })
      // A layer that opens out of sight looks like nothing happened. Only then, scroll just enough to show it, and keep what was touched on the screen.
      if (fresh && id === seq) {
        const b = fresh.getBoundingClientRect(),
          top = e.getClientRects()[0]?.top ?? b.top
        if (b.top > innerHeight - 64 && top > 24)
          scrollBy({
            top: Math.max(0, Math.min(b.bottom - innerHeight + 40, top - 24)),
            behavior: still.matches ? 'instant' : 'smooth'
          })
      }
      const place = at.s < 0 ? '#' : `#${at.s + 1}${at.r < 0 ? '' : '.' + (at.r + 1)}`
      if (sealed) parent.postMessage({ place }, '*')
      else
        try {
          history.replaceState(null, '', place)
        } catch {}
    }))
  }

  const spans = D.s.map((s, i) => {
    const e = D.frames[0].s[i].scene ? el('em', '', stop(s.t)) : word(stop(s.t), () => sentence(i), 's')
    $('p').append(e, ' ')
    return e
  })
  let one = null,
    two = null,
    three = null,
    phrases = []
  const tint = (e, t) => {
      e.classList.toggle('stop', t === 'stop')
      e.classList.toggle('care', t === 'care')
    },
    worst = s => ['stop', 'care'].find(t => s.r.some(r => r.tone === t))
  // Everything code knows about a sentence or a reason, on the text itself, so that a taste needs no script: data-is, data-level, --progress, --done.
  const known = x => {
    const l = x.r ?? [x],
      weak = l.find(r => r.level === Math.min(...l.map(r => r.level))),
      sum = k => l.reduce((n, r) => n + r[k], 0)
    return { level: x.level, step: weak.word || 'not started', progress: x.level / 4, done: sum('done'), of: sum('of') }
  }
  const states = (x, tone, about) => {
    const step = known(x).step,
      l = x.r ?? [x]
    return [
      x.level === 4 ? 'works' : 'not-yet',
      ...(step === 'usable' ? [] : [step.replaceAll(' ', '-')]),
      tone,
      l.some(r => r.gap) && 'gap',
      about.some(r => r.problems.some(p => !over(p, frame().d))) && 'problem',
      about.some((r, i) => r.limit && l[i].level === 4) && 'limit'
    ].filter(Boolean)
  }
  const wear = (e, x, tone, about) => {
    const k = known(x)
    e.dataset.is = states(x, tone, about).join(' ')
    e.dataset.level = k.level
    e.style.setProperty('--progress', k.progress)
    e.style.setProperty('--done', k.of ? k.done / k.of : 0)
  }
  const announce = msg => {
    const n = $('live')
    if (n) {
      n.textContent = ''
      n.textContent = msg
    }
  }
  const mark = () => {
    $('foot').classList.toggle('back', at.s >= 0)
    spans.forEach((e, i) => {
      const s = frame().s[i]
      if (s.scene) {
        e.dataset.is = 'scene'
        e.classList.toggle('quiet', at.s >= 0)
        return
      }
      e.classList.toggle('on', s.level === 4)
      wear(e, s, worst(s), D.s[i].r)
      tint(e, worst(s))
      e.classList.toggle('quiet', at.s >= 0 && at.s !== i)
      e.setAttribute('aria-expanded', at.s === i)
    })
    one?.querySelectorAll('.join').forEach(e => e.classList.toggle('quiet', at.r >= 0))
    phrases.forEach((e, i) => {
      wear(e, frame().s[at.s].r[i], frame().s[at.s].r[i].tone, [D.s[at.s].r[i]])
      e.classList.toggle('on', frame().s[at.s].r[i].level === 4)
      tint(e, frame().s[at.s].r[i].tone)
      e.classList.toggle('quiet', at.r >= 0 && at.r !== i)
      e.setAttribute('aria-expanded', at.r === i)
    })
  }

  // Layer 1: the same sentence, told a little more slowly.
  function layer1() {
    const s = D.s[at.s],
      told = s.r.some(r => r.more),
      b = el('div', 'one')
    phrases = s.r.map((r, i) =>
      word(told ? stop(r.more ?? r.t) : r.t + (i === s.r.length - 1 ? '.' : ''), () => reason(i))
    )
    if (!told) b.append(el('span', 'join', 'Because '))
    phrases.forEach((e, i) => {
      if (i) b.append(told ? ' ' : el('span', 'join', i === phrases.length - 1 ? ' and ' : ', '))
      b.append(e)
    })
    for (const w of s.was) b.append(el('p', 'aside', `Until ${say(w.until)} this said: “${w.text}” ${w.why}`))
    return b
  }
  // Layer 2: what it looks like, and where it stands. Words, not a status.
  function layer2() {
    const r = D.s[at.s].r[at.r],
      n = frame().s[at.s].r[at.r],
      b = el('div', 'two'),
      work = [...r.makes, ...r.ground].filter(x => stateOn(x, frame().d)),
      bad = r.problems.filter(x => !over(x, frame().d))
    const where = {
      usable: `People have had this since ${say(n.since ?? frame().d)}.`,
      built: 'It is built, but not out yet.',
      'being built': 'It is being worked on.',
      groundwork: 'Only the groundwork is there so far.',
      'not started': 'It has not been started.',
      'no ticket yet': '',
      dropped: 'It was given up.',
      broken: 'It was built, but a problem stops it from working.'
    }[n.word]
    b.append(
      el('p', '', r.counts),
      el(
        'p',
        '',
        [where, n.gap ? `Nobody is on ${n.gap}.` : '', r.limit ? `One limit: ${stop(r.limit)}` : '']
          .filter(Boolean)
          .join(' ')
      )
    )
    const why = (cls, label, l) => l.length && b.append(el('p', '', el('span', cls, label), ` ${l.join('; ')}.`))
    why('stop', 'Waiting on:', n.stuck)
    why('stop', 'What stops it:', n.broke)
    why('care', 'Could go wrong:', n.risk)
    if (n.other > 0) {
      const had = n.broke.length + n.risk.length > 0
      b.children[1].append(
        n.other === 1
          ? had
            ? ' It has one other known problem.'
            : ' It has one known problem.'
          : had
            ? ` It has ${n.other} other known problems.`
            : ` It has ${n.other} known problems.`
      )
    }
    if (work.length || bad.length) {
      const w = word('Where this comes from', () => tickets(w), 'work')
      w.setAttribute('aria-expanded', false)
      b.append(w)
    }
    return b
  }
  const link = x => {
    if (!/^https?:\/\//i.test(x.u ?? '')) return el('span', '', x.t)
    const a = el('a', '', x.t)
    a.href = x.u
    a.target = '_blank'
    a.rel = 'noreferrer'
    return a
  }
  // Layer 3: where it comes from. A handful at a time, open work first, the rest only if asked.
  function layer3() {
    const r = D.s[at.s].r[at.r],
      day = frame().d,
      words = { todo: 'not started', doing: 'under way', review: 'in review', done: 'finished', dropped: 'given up' },
      order = ['doing', 'review', 'todo', 'done', 'dropped']
    const sort = l =>
        l.filter(x => stateOn(x, day)).sort((a, b) => order.indexOf(stateOn(a, day)) - order.indexOf(stateOn(b, day))),
      items = l => l.map(x => el('li', '', link(x), el('small', '', ' ' + words[stateOn(x, day)])))
    const b = el('div', 'three'),
      few = (label, l) => {
        if (!l.length) return
        const u = el('ul', '', ...items(l.slice(0, 4)))
        b.append(el('p', 'label', label), u)
        const rest = l.slice(4)
        if (rest.length) {
          const w = word(
            `and ${rest.length} more`,
            () =>
              change(w, () => {
                const m = el('ul', '', ...items(rest))
                w.setAttribute('aria-expanded', 'true')
                w.after(m)
                w.hidden = true
                const target = m.querySelector('a,span')
                if (target) {
                  if (target.tagName === 'SPAN' && !target.hasAttribute('tabindex')) target.tabIndex = -1
                  target.focus?.({ preventScroll: true })
                }
                return m
              }),
            'go'
          )
          w.setAttribute('aria-expanded', 'false')
          b.append(w)
        }
      }
    few(
      'Known problems',
      sort(r.problems).filter(x => !over(x, day))
    )
    few('What makes it true', sort(r.makes))
    few('What prepared the way', sort(r.ground))
    for (const [k, q] of r.quotes) {
      const x = [...r.makes, ...r.ground, ...r.problems].find(x => x.k === k)
      if (!x || stateOn(x, day)) {
        const p = el('p', 'aside', `“${q}” `)
        if (x && /^https?:\/\//i.test(x.u ?? '')) {
          const a = el('a', '', k)
          a.href = x.u
          a.target = '_blank'
          a.rel = 'noreferrer'
          p.append(a)
        } else p.append(k)
        b.append(p)
      }
    }
    return b
  }
  // What a wild taste hears: what was touched, and what opened under it.
  const heard = (depth, same, s, x, el, opened) =>
    window.sofar?.tell(same ? 'close' : 'open', {
      depth,
      sentence: at.s < 0 ? s : at.s,
      works: x.level === 4,
      tone: x.tone,
      el,
      opened,
      about: window.sofar?.sentences[at.s < 0 ? s : at.s]
    })
  // Safari forgets the space after a layer that was taken out, and the words around it move. Put a new one there.
  const lift = e => {
    const n = e?.nextSibling
    e?.remove()
    if (n?.nodeType === 3) n.replaceWith(n.data)
  }
  const shut = n => {
    if (n <= 1) {
      lift(one)
      one = null
      phrases = []
    }
    if (n <= 2) {
      lift(two)
      two = null
    }
    lift(three)
    three = null
  }
  const sentence = (i, r = -1, focusReason = false) =>
    change(spans[i], () => {
      const same = at.s === i && r < 0
      shut(1)
      at.s = same ? -1 : i
      at.r = -1
      at.w = false
      if (!same) {
        toggleMore(false)
        one = layer1()
        spans[i].after(one)
        if (r >= 0) {
          at.r = r
          two = layer2()
          phrases[r].after(two)
          if (focusReason) phrases[r].focus({ preventScroll: true })
        }
      }
      mark()
      heard(1, same, i, { level: frame().s[i].level, tone: worst(frame().s[i]) ?? '' }, spans[i], same ? null : one)
      announce(
        same
          ? 'Closed sentence details.'
          : r >= 0
            ? `Opened sentence ${i + 1}, reason ${r + 1}.`
            : `Opened details for sentence ${i + 1}.`
      )
      return same ? null : one
    })
  const reason = i =>
    change(phrases[i], () => {
      const same = at.r === i
      shut(2)
      at.r = same ? -1 : i
      at.w = false
      if (!same) {
        two = layer2()
        phrases[i].after(two)
      }
      mark()
      heard(2, same, at.s, frame().s[at.s].r[i], phrases[i], same ? null : two)
      announce(same ? 'Closed reason details.' : `Opened reason ${i + 1}.`)
      return same ? null : two
    })
  const tickets = w =>
    change(w, () => {
      at.w = !at.w
      w.setAttribute('aria-expanded', at.w)
      if (at.w) {
        three = layer3()
        w.after(three)
      } else shut(3)
      heard(3, !at.w, at.s, frame().s[at.s].r[at.r], w, three)
      announce(at.w ? 'Showing tickets and quotes.' : 'Hid tickets and quotes.')
      return three
    })

  // The keyboard walks the same path: up and down along a layer, right to go deeper, left to come back.
  addEventListener('keydown', async v => {
    const e = document.activeElement,
      layer = e?.classList.contains('s')
        ? 1
        : phrases.includes(e)
          ? 2
          : e?.matches('.work,.go') || e?.closest?.('.three')
            ? 3
            : 0,
      row = layer === 1 ? spans.filter(x => x.matches('.s')) : layer === 2 ? phrases : []
    if ((v.key === 'Enter' || v.key === ' ') && layer) {
      v.preventDefault()
      e.click()
    } else if ((v.key === 'ArrowDown' || v.key === 'ArrowUp') && row.length) {
      v.preventDefault()
      row[row.indexOf(e) + (v.key === 'ArrowDown' ? 1 : -1)]?.focus()
    } else if (v.key === 'ArrowRight' && layer) {
      v.preventDefault()
      if (e.getAttribute('aria-expanded') !== 'true') {
        e.click()
        await busy
      } else (layer === 1 ? phrases[0] : layer === 2 ? two?.querySelector('.work') : null)?.focus()
    } else if ((v.key === 'ArrowLeft' && layer) || v.key === 'Escape') {
      if (v.key === 'Escape' && moreOpen && (at.s < 0 || e === $('more') || $('drawer').contains(e))) {
        v.preventDefault()
        hold($('more'), () => toggleMore(false))
        $('more').focus({ preventScroll: true })
        return
      }
      if (at.s < 0) return
      v.preventDefault()
      const back = at.w ? two.querySelector('.work') : at.r >= 0 ? phrases[at.r] : spans[at.s]
      back.focus({ preventScroll: true })
      back.click()
    }
  })

  let openTab = null,
    moreOpen = false
  const firstTab = () =>
    ['care', 'past', 'out', 'gone'].find(k => {
      const b = $('b-' + k)
      return b && !b.hidden
    }) ?? null
  const panel = id => {
    openTab = id
    for (const k of ['care', 'past', 'out', 'gone']) {
      const p = $('p-' + k),
        b = $('b-' + k)
      if (p) p.hidden = openTab !== k
      if (b) {
        b.setAttribute('aria-expanded', openTab === k)
        b.classList.toggle('active', openTab === k)
      }
    }
  }
  const toggleMore = show => {
    moreOpen = show === undefined ? !moreOpen : show
    $('drawer').hidden = !moreOpen
    $('more').setAttribute('aria-expanded', moreOpen)
    $('more').classList.toggle('active', moreOpen)
    if (moreOpen && (!openTab || $('b-' + openTab)?.hidden)) panel(firstTab())
  }

  function day() {
    const f = frame()
    $('asof').textContent = say(f.d)
    $('date').textContent = say(f.d)
    $('d').setAttribute('aria-valuetext', say(f.d))
    $('shut').textContent = f.d === D.shut ? ' The tracker says: done.' : ''
    const real = f.s.map((s, i) => ({ ...s, i })).filter(s => !s.scene),
      on = real.filter(s => s.level === 4)
    // The key explains what is on the page now, and nothing else. A look of their own explains itself: a small sample, and what it means.
    const own = window.sofar?.looks ?? {},
      seen = new Set(f.s.flatMap((s, i) => (s.scene ? ['scene'] : states(s, worst(s), D.s[i].r)))),
      all = on.length === real.length
    const show = k => {
      const l = own[k]
      if (l.say !== undefined) return el('span', '', l.say)
      const e = el('span', 'sample ask', 'This')
      e.dataset.is = k
      if (k === 'works') e.classList.add('on')
      if (k === 'stop' || k === 'care') e.classList.add(k)
      return el('span', '', e, ' ' + l.means)
    }
    const ours = {
      works: () => el('b', '', all ? 'All of this works today.' : 'Bold works today.'),
      'not-yet': () => el('i', '', on.length ? 'Light does not yet.' : 'None of this works yet.'),
      stop: () => el('span', '', el('span', 'stop', 'Red'), ' is stopped.'),
      care: () => el('span', '', el('span', 'care', 'Amber'), ' has a risk.')
    }
    $('key').replaceChildren(
      ...['works', 'not-yet', 'stop', 'care', ...Object.keys(own).filter(k => !Object.hasOwn(ours, k))]
        .filter(k => seen.has(k))
        .flatMap(k => [(own[k]?.own || own[k]?.say !== undefined ? show : ours[k])(k), ' '])
    )
    // Each thing that needs attention leads to its own place in the story.
    const line = (id, label, pick) => {
      const seen = new Set(),
        l = real.flatMap(s =>
          s.r.flatMap((r, j) =>
            pick(r)
              .filter(x => !seen.has(x) && seen.add(x))
              .map(x => [x, s.i, j])
          )
        ),
        box = $(id)
      if (!l.length) {
        box.replaceChildren()
        return 0
      }
      const items = arr =>
          arr.flatMap(([x, i, j], k) => [
            k ? '; ' : '',
            word(x, () => sentence(i, j, true).then(() => reach(phrases[j])), 'go')
          ]),
        rest = l.slice(3)
      box.replaceChildren(
        el('span', 'tag ' + (id === 'stuck' ? 'stop' : id === 'risk' ? 'care' : ''), label),
        ' ',
        ...items(l.slice(0, 3))
      )
      if (rest.length) {
        const more = word(
          `and ${rest.length} more.`,
          () => {
            const extra = items(rest),
              first = extra.find(n => n instanceof HTMLElement)
            more.replaceWith(...extra, '.')
            first?.focus({ preventScroll: true })
            announce(`Showing ${rest.length} more ${label.replace(/:$/, '').toLowerCase()} items.`)
          },
          'go'
        )
        more.setAttribute('aria-expanded', 'false')
        box.append('; ', more)
      } else box.append('.')
      return l.length
    }
    const nCare =
      line('stuck', 'Stopped:', r => [...r.broke, ...r.stuck]) +
      line('risk', 'Could go wrong:', r => r.risk) +
      line('gaps', 'Nobody is on:', r => (r.gap ? [r.gap] : []))
    const bc = $('b-care')
    if (bc) {
      bc.hidden = !nCare
      if (!nCare && openTab === 'care') panel(firstTab())
    }
    $('more').hidden = !firstTab()
    $('stops')
      ?.querySelectorAll('button')
      .forEach(b => {
        const active = b.dataset.i === String($('d').value)
        b.classList.toggle('active', active)
        b.setAttribute('aria-pressed', String(active))
      })
    if (at.s >= 0) {
      const { s, r } = at
      shut(1)
      at.w = false
      one = layer1()
      spans[s].after(one)
      if (r >= 0) {
        two = layer2()
        phrases[r].after(two)
      }
    }
    mark()
    window.sofar?.tell('day', {
      date: f.d,
      sentences: f.s.map((s, i) => {
        const me = { el: spans[i], text: stop(D.s[i].t), scene: !!s.scene, was: D.s[i].was }
        if (s.scene) return { ...me, works: false, tone: '', reasons: [] }
        const tickets = l =>
          l
            .filter(x => stateOn(x, f.d))
            .map(x => ({ key: x.k, title: x.t, url: x.u, state: stateOn(x, f.d), over: over(x, f.d) }))
        return {
          ...me,
          works: s.level === 4,
          tone: worst(s) ?? '',
          ...known(s),
          reasons: s.r.map((r, j) => {
            const w = D.s[i].r[j]
            return {
              text: w.t,
              more: w.more,
              counts: w.counts,
              limit: w.limit,
              quotes: w.quotes,
              works: r.level === 4,
              tone: r.tone,
              ...known(r),
              since: r.since,
              gap: r.gap,
              stuck: r.stuck,
              breaks: r.broke,
              risks: r.risk,
              makes: tickets(w.makes),
              groundwork: tickets(w.ground),
              problems: tickets(w.problems)
            }
          })
        }
      })
    })
  }
  const addTab = (id, label) => {
    const b = el('button', 'tab', label)
    b.id = 'b-' + id
    b.type = 'button'
    b.setAttribute('aria-controls', 'p-' + id)
    b.setAttribute('aria-expanded', 'false')
    b.onclick = () => hold(b, () => panel(id))
    $('bar').append(b)
    return b
  }
  addTab('care', 'Needs attention')
  if (D.frames.length >= 3) {
    addTab('past', 'History')
    const stops = $('stops'),
      marks = [],
      usableOf = f => f.s.filter(s => !s.scene && s.level === 4).length
    D.frames.forEach((f, i) => {
      const u = usableOf(f),
        prev = i ? usableOf(D.frames[i - 1]) : -1
      if (i === 0 || i === D.frames.length - 1 || f.d === D.shut || u !== prev)
        marks.push({ i, d: f.d, note: f.d === D.shut ? 'tracker closed' : i === D.frames.length - 1 ? 'latest' : '' })
    })
    const keep =
      marks.length <= 8
        ? marks
        : [
            ...new Map([marks[0], ...marks.filter(m => m.d === D.shut), ...marks.slice(-6)].map(m => [m.i, m])).values()
          ].sort((a, b) => a.i - b.i)
    if (stops && keep.length > 1)
      for (const m of keep) {
        const b = el('button', 'tab', say(m.d) + (m.note ? ` (${m.note})` : ''))
        b.type = 'button'
        b.dataset.i = String(m.i)
        b.onclick = () =>
          hold(b, () => {
            $('d').value = m.i
            day()
          })
        stops.append(b)
      }
  }
  const out = D.aside.reduce((n, a) => n + a.l.length, 0)
  if (out) {
    addTab('out', `Left out (${out})`)
    $('p-out').append(
      ...D.aside.flatMap(a => [el('p', 'label', a.why), el('ul', '', ...a.l.map(x => el('li', '', link(x))))])
    )
  }
  if (D.gone.length) {
    addTab('gone', `Given up (${D.gone.length})`)
    $('p-gone').append(el('ul', '', ...D.gone.map(g => el('li', '', `${g.text} (until ${say(g.until)}): ${g.why}`))))
  }
  $('more').onclick = () => hold($('more'), () => toggleMore())
  // A taste can also drive the page: open, close, and go to any day.
  if (window.sofar)
    Object.assign(sofar, {
      title: D.title,
      days: D.frames.map(f => f.d),
      closed: D.shut,
      gone: D.gone,
      aside: D.aside.map(a => ({ why: a.why, tickets: a.l.map(x => ({ key: x.k, title: x.t, url: x.u })) })),
      open: (s, r = -1) => {
        if (D.s[s]?.r.length && !(at.s === s && r < 0)) sentence(s, D.s[s].r[r] ? r : -1)
      },
      close: () => {
        if (at.s >= 0) sentence(at.s)
      },
      show: d => {
        $('d').value = Math.max(
          0,
          D.frames.findLastIndex(f => f.d <= d)
        )
        day()
      }
    })
  $('d').max = D.frames.length - 1
  $('d').value = D.frames.length - 1
  $('d').oninput = () => hold($('d'), day)
  day()
  // Some fonts have one thickness, and then every sentence would look true. Weigh both looks here, on the reader's own machine, and use a plain font if they are alike.
  const root = getComputedStyle(document.documentElement),
    face = w => `${root.getPropertyValue(w)} 40px ${root.getPropertyValue('--font')}`
  const weigh = w => {
    const c = document.createElement('canvas'),
      x = c.getContext('2d')
    c.width = 480
    c.height = 60
    x.font = face(w)
    x.fillText('works today', 0, 44)
    return x.getImageData(0, 0, 480, 60).data.reduce((n, v, i) => (i % 4 === 3 ? n + v : n), 0)
  }
  if (!window.sofar)
    Promise.all(['--light', '--bold'].map(w => document.fonts.load(face(w))))
      .catch(() => {})
      .then(() => {
        if (weigh('--bold') < weigh('--light') * 1.06)
          document.documentElement.style.setProperty('--font', 'system-ui,sans-serif')
      })
  const [, s, r] = (sealed ? window.name.slice(6) : location.hash).match(/^#(\d+)(?:\.(\d+))?$/) ?? []
  if (D.s[s - 1]?.r.length)
    sentence(s - 1, D.s[s - 1].r[r - 1] ? r - 1 : -1).then(() => reach(phrases[r - 1] ?? spans[s - 1]))
}

// Every choice of taste arrives as a variable from taste.mjs. What is written out here is not up to taste.
// No text-wrap:pretty on #p or .one: a layer opens inside them and splits their text, and pretty would then wrap again the lines being read.
const STYLE = `
html{scrollbar-gutter:stable}
body{font-family:var(--font);background:var(--paper);color:var(--ink);line-height:1.6;margin:0;-webkit-font-smoothing:antialiased}
main{max-width:var(--width);margin:0 auto;padding:clamp(3.5rem,18vh,10rem) 1.25rem 4rem}
#note{margin:0 0 1.6rem;font-size:.75rem;opacity:var(--note);}#note:hover{opacity:.75}
#p{font-size:calc(var(--size)/1.65*clamp(1.35rem,1.1rem + 1.15vw,1.65rem));line-height:var(--line);letter-spacing:var(--tracking)}
.ask{cursor:pointer;border-radius:3px;font-weight:var(--light);color:color-mix(in srgb,currentColor var(--not-yet),transparent);transition:opacity .26s ease-out,text-decoration-color .1s;text-decoration:underline transparent 1px;text-underline-offset:.24em}
.ask.on{font-weight:var(--bold);color:inherit}
em{font-weight:var(--light);color:color-mix(in srgb,currentColor var(--not-yet),transparent);transition:opacity .26s ease-out}
.join{font-weight:var(--light);color:color-mix(in srgb,currentColor var(--not-yet),transparent);transition:opacity .26s ease-out}
.quiet{opacity:.42}
@media(hover:hover){.ask:hover{text-decoration-color:color-mix(in srgb,currentColor 45%,transparent)}.quiet:hover{opacity:.85;transition-duration:.14s,.1s}}
.stop,.ask.stop{color:var(--stop)}.care,.ask.care{color:var(--care)}.tag{font-weight:500}
.ask:focus-visible,.tab:focus-visible{outline:2px solid color-mix(in srgb,currentColor 55%,transparent);outline-offset:3px;opacity:1}
.one,.two,.three{letter-spacing:0}.two,.three{text-wrap:pretty}
.one{font-size:1.125rem;line-height:1.65;padding:.7rem 0 1.1rem 1.35rem}
.two{font-size:1rem;line-height:1.65;padding:.45rem 0 .8rem 1.35rem}
.two p,.three p{margin:0 0 .5rem}
.three{font-size:.9rem;line-height:1.55;padding:.5rem 0 .2rem}
.three .label,#drawer .label{opacity:.65;margin:.7rem 0 .2rem;font-size:.85rem}.three a{text-decoration-color:color-mix(in srgb,currentColor 20%,transparent)}.three a:hover,.three a:focus-visible{text-decoration-color:currentColor}.three ul,#drawer ul{list-style:none;margin:0;padding:0}.three li,#drawer li{margin:.3rem 0}.three small{opacity:.7;font-size:1em}
.work,.go{font-weight:400;text-decoration-color:color-mix(in srgb,currentColor 25%,transparent)}
.aside{opacity:.75;font-size:.95em;margin:.6rem 0 0}
a{color:inherit;text-decoration:underline 1px color-mix(in srgb,currentColor 35%,transparent);text-underline-offset:.22em}a:hover{text-decoration-color:currentColor}
#foot{margin-top:2.2rem;transition:opacity .26s ease-out}#foot.back:not(:hover):not(:focus-within){opacity:.3}
#row{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;flex-wrap:wrap}
#key{margin:0;font-size:.85rem;color:color-mix(in srgb,currentColor calc(var(--key)*100%),transparent)}#key b{font-weight:var(--bold)}#key i{font-style:normal;font-weight:var(--light)}
#key .sample{cursor:auto}
#more{opacity:.48}#more:hover,#more:focus-visible,#more.active{opacity:.9}
#drawer{margin-top:1.15rem;padding-top:1rem;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent);font-size:.88rem}
#nav{display:flex;align-items:baseline;justify-content:space-between;gap:.75rem;flex-wrap:wrap;margin-bottom:.75rem}
#bar{display:flex;flex-wrap:wrap;gap:.25rem .9rem}
#meta-line{font-size:.78rem;opacity:.48}
.tab{background:none;border:0;padding:0;font:inherit;font-size:.82rem;color:inherit;cursor:pointer;opacity:.55;text-decoration:underline transparent 1px;text-underline-offset:.24em;transition:text-decoration-color .1s}
.tab:hover,.tab.active{opacity:1;text-decoration-color:color-mix(in srgb,currentColor 45%,transparent)}
.tab[hidden]{display:none}
#drawer p{margin:.35rem 0}#drawer p:empty{display:none}
#stops{display:flex;flex-wrap:wrap;gap:.3rem .85rem;margin-top:.45rem}
input{width:100%;margin-top:.4rem;accent-color:currentColor}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:30rem){.one,.two{padding-left:.9rem}}
#back,#front{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}#back{z-index:-1}#front{z-index:2}.word{display:inline-block;white-space:nowrap}.letter{display:inline-block;position:relative}
.wild #note{visibility:hidden}.wild #read{position:relative;z-index:0}.wild body{overflow-x:clip}
.wild #read::before{content:"";position:absolute;z-index:-1;inset:calc(clamp(3.5rem,18vh,10rem) - 3rem) max(-2rem,(100% - 100vw)/2) 1rem;border-radius:2rem;filter:blur(.6rem);background:color-mix(in srgb,var(--paper) var(--veil),transparent)}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
@media print{body{background:#fff;color:#000}main{padding:1.5rem 0}#more,#bar,#p-care,#p-past,#p-out,#p-gone,#back,#front{display:none!important}#drawer{display:block!important;border:0;margin-top:.75rem;padding:0}#nav{margin:0}#meta-line{opacity:.75}#foot{opacity:1!important}}`

const plain = (
  S,
  L,
  today,
  taste
) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="viewport" content="width=device-width"><title>${S.title.replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])}</title><style>@layer page{${tasteStyle(taste)}${STYLE}}</style></head><body>${BEFORE}<main id="read">
<p id="note">AI can make mistakes.</p>
<div id="p"></div><div id="foot"><div id="row"><p id="key"></p><button id="more" class="tab" type="button" aria-controls="drawer" aria-expanded="false">More</button></div><div id="drawer" hidden><div id="nav"><div id="bar"></div><span id="meta-line">${S.title.replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c])} · <span id="asof"></span></span></div><div id="p-care" hidden><p id="stuck"></p><p id="risk"></p><p id="gaps"></p></div><div id="p-past" hidden><p><label><b id="date"></b>.<span id="shut"></span><input id="d" type="range" min="0"></label></p><div id="stops"></div></div><div id="p-out" hidden></div><div id="p-gone" hidden></div></div></div><div id="live" class="sr" aria-live="polite"></div></main><script>
const D=${JSON.stringify(data(S, L, today)).replace(/</g, '\\u003c')},CALM=${taste.motion !== 'none'};
${stateOn}
${over}
(${PAGE})()</script>${AFTER}</body></html>`
// A plain page is one document. A wild one is the same document in a sealed frame, with the plain page one touch away.
export function page(S, L, today, taste = {}) {
  const own = wildFiles(taste),
    clear = plainTaste(taste),
    html = plain(S, L, today, clear)
  if (!isWild(own)) return html
  if (clear !== taste) own.style.unshift(tasteStyle(taste))
  return seal(html, own, {
    title: S.title.replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c]),
    look: tasteStyle({ ...clear, fontFiles: [] }),
    links: [...new Set(L.map(t => safeUrl(t.url)).filter(Boolean))]
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [a, b, out = 'paragraph.html', chosen] = process.argv.slice(2)
  if (!b) {
    console.error('paragraph.mjs <tickets.json> <story.json> [out.html] [taste.json]')
    process.exit(1)
  }
  const { list: L, story: S, day, headings } = open(a, b),
    bad = check(S, L, undefined, headings)
  if (bad.length) {
    console.error(bad.join('\n'))
    process.exit(1)
  }
  try {
    writePage(S, L, day, b, out, chosen)
    console.log(out)
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}

export function writePage(S, L, day, storyFile, out, chosen) {
  const taste = openTaste(storyFile, chosen)
  writeFileSync(out, page(S, L, day, taste))
  if (taste.network)
    console.error(
      `This page can use the internet${Array.isArray(taste.network) ? `: ${taste.network.join(', ')}` : ''}, because its taste says so.`
    )
}
