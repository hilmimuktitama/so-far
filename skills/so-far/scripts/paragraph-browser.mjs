// Runs in the browser, inside the paragraph page. paragraph.mjs copies it there as text,
// after D (the story, see paragraph-data.mjs), CALM (whether the page may move), stateOn and over.
/* global D, CALM, stateOn, over */
export const PAGE = () => {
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
    // What so-far worked out for the day, before the reader changes anything.
    fact = () => D.frames[$('d').value],
    // Judgement calls the reader disagrees with, as "sentence.reason.ticket". Never saved.
    doubts = new Set(),
    open = x => stateOn(x, fact().d) && !over(x, fact().d),
    // The same day in the reader's view: a problem they call a stop takes the bold away, by the rule in progress.mjs.
    frame = () => {
      const f = fact()
      if (!doubts.size) return f
      return {
        ...f,
        s: f.s.map((s, i) => {
          if (s.scene) return s
          const r = s.r.map((r, j) => {
            const all = D.s[i].r[j].problems,
              isDoubt = x => doubts.has(`${i}.${j}.${x.k}`) && open(x),
              l = all.filter(isDoubt),
              rest = all.filter(x => open(x) && !isDoubt(x))
            if (!l.length || r.level < 3) return r
            return {
              ...r,
              level: 2,
              word: 'broken',
              tone: 'stop',
              broke: [...new Set([...r.broke, ...l.map(x => x.risk ?? x.t)])],
              risk: r.risk.filter(n => !l.some(x => x.risk === n) || rest.some(x => x.risk === n)),
              other: r.other - l.filter(x => !x.risk).length
            }
          })
          return { ...s, r, level: Math.min(...r.map(r => r.level)) }
        })
      }
    }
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
  // The words change when a promise starts or stops holding, and only then: a taste may have cut them into letters.
  const said = D.s.map(s => stop(s.t))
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
      const says = stop(s.level < 4 ? (D.s[i].yet ?? D.s[i].t) : D.s[i].t)
      if (said[i] !== says) e.textContent = said[i] = says
      e.classList.toggle('on', s.level === 4)
      wear(e, s, worst(s), D.s[i].r)
      tint(e, worst(s))
      e.classList.toggle('quiet', at.s >= 0 && at.s !== i)
      e.setAttribute('aria-expanded', at.s === i)
      const t = worst(s)
      e.setAttribute(
        'aria-label',
        `${says} (${s.level === 4 ? 'works today' : 'not usable yet'}${t === 'stop' ? ', stopped' : t === 'care' ? ', has a risk' : ''})`
      )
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
    few(
      'Waiting on',
      sort(r.stuckTickets ?? []).filter(x => !over(x, day))
    )
    few('What makes it true', sort(r.makes))
    few('What prepared the way', sort(r.ground))
    for (const [k, q] of r.quotes) {
      const x = [...r.makes, ...r.ground, ...r.problems, ...(r.stuckTickets ?? []), ...(r.quoteTickets ?? [])].find(
        x => x.k === k
      )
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
      row = (layer === 1 || layer === 2) ? (layer === 1 ? spans.filter(x => x.matches('.s')) : phrases) : []
    if (
      (v.key === 'Enter' || v.key === ' ') &&
      layer &&
      e?.tagName !== 'A' &&
      (v.key !== ' ' || e?.getAttribute?.('role') === 'button')
    ) {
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

  const TABS = ['care', 'calls', 'past', 'out', 'gone']
  let openTab = null,
    moreOpen = false
  const firstTab = () =>
    TABS.find(k => {
      const b = $('b-' + k)
      return b && !b.hidden
    }) ?? null
  const panel = id => {
    openTab = id
    for (const k of TABS) {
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

  const showTab = (id, wanted) => {
    const b = $('b-' + id)
    b.hidden = !wanted
    if (!wanted && openTab === id) panel(firstTab())
  }

  // The bold rests on these. Code cannot tell whether an open problem stops a promise, so the agent decided,
  // and the reader can disagree. Under a reason that works, every open problem is one the agent called survivable.
  let everyCall = false
  function calls() {
    const l = fact().s.flatMap((s, i) =>
        s.scene || s.level < 4
          ? []
          : s.r.flatMap((r, j) => (r.level < 4 ? [] : D.s[i].r[j].problems.filter(open).map(x => ({ x, i, j }))))
      ),
      item = ({ x, i, j }) => {
        const id = `${i}.${j}.${x.k}`,
          why = word(D.s[i].r[j].t, () => sentence(i, j, true).then(() => reach(phrases[j])), 'go'),
          b = el('button', 'tab doubt', doubts.has(id) ? 'Undo' : 'What if it does?')
        b.type = 'button'
        b.dataset.call = id
        b.setAttribute('aria-label', `${b.textContent} ${x.t}`)
        b.onclick = () => {
          doubts.has(id) ? doubts.delete(id) : doubts.add(id)
          rethink(id)
        }
        return el('li', doubts.has(id) ? 'doubted' : '', link(x), el('small', '', ' under “', why, '”'), ' ', b)
      },
      n = everyCall ? l.length : 5,
      first = el('ul', '', ...l.slice(0, n).map(item)),
      rest = l.slice(n)
    $('b-calls').textContent = `Judgement calls (${l.length})`
    $('p-calls').replaceChildren(
      el(
        'p',
        '',
        'An AI judged that these open problems do not stop what is bold. If you disagree with one, see what it changes.'
      ),
      first
    )
    if (rest.length) {
      const more = word(
        `and ${rest.length} more`,
        () => {
          everyCall = true
          const added = rest.map(item)
          first.append(...added)
          more.remove()
          added[0].querySelector('a,.go')?.focus({ preventScroll: true })
          announce(`Showing ${rest.length} more judgement calls.`)
        },
        'go'
      )
      $('p-calls').append(more)
    }
    return l.length
  }
  // The reader changed a judgement call. Work the paragraph out again, and say what it cost.
  const works = f => f.s.filter(s => !s.scene && s.level === 4).length
  function rethink(id) {
    hold($('p-calls'), day)
    ;[...$('p-calls').querySelectorAll('.doubt')].find(b => b.dataset.call === id)?.focus({ preventScroll: true })
    announce($('mine').textContent || 'Back to what so-far worked out.')
  }
  function mine() {
    const n = [...doubts].filter(id => {
        const [i, j] = id.split('.'),
          k = id.slice(i.length + j.length + 2)
        return D.s[i].r[j].problems.some(x => x.k === k && open(x)) && fact().s[i].level === 4
      }).length,
      box = $('mine')
    box.replaceChildren()
    if (!n) return
    const undo = el('button', 'tab', 'Undo all')
    undo.type = 'button'
    undo.onclick = () => {
      doubts.clear()
      rethink()
      $('more').focus({ preventScroll: true })
    }
    const was = works(fact()),
      now = works(frame())
    box.append(
      `Your view, with ${n} judgement call${n === 1 ? '' : 's'} changed: ${now} of ${fact().s.filter(s => !s.scene).length} promises work${was === now ? ', as before' : `, down from ${was}`}. Only you see this. `,
      undo
    )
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
        .flatMap(k => [(own[k]?.own || own[k]?.say !== undefined ? show : ours[k])(k), ' ']),
      ...(!window.sofar && real.length > 0 ? [el('span', '', 'Click any sentence for why.')] : [])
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
    showTab('care', nCare)
    showTab('calls', calls())
    mine()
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
        const me = { el: spans[i], text: said[i], scene: !!s.scene, was: D.s[i].was }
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
              problems: tickets(w.problems),
              waiting: tickets(w.stuckTickets ?? [])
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
  addTab('calls', 'Judgement calls')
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
    if (!x) return 0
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
        const light = weigh('--light'),
          bold = weigh('--bold')
        if (light > 0 && bold < light * 1.06)
          document.documentElement.style.setProperty('--font', 'system-ui,sans-serif')
      })
  const hash = sealed ? window.name.slice(6) : location.hash
  // A link can also lead to a day, such as #2026-03-15. It opens the history there.
  if (/^#\d{4}-\d\d-\d\d$/.test(hash)) {
    $('d').value = Math.max(
      0,
      D.frames.findLastIndex(f => f.d <= hash.slice(1))
    )
    day()
    if ($('b-past')) {
      toggleMore(true)
      panel('past')
    }
  }
  const [, s, r] = hash.match(/^#(\d+)(?:\.(\d+))?$/) ?? []
  if (D.s[s - 1]?.r.length)
    sentence(s - 1, D.s[s - 1].r[r - 1] ? r - 1 : -1).then(() => reach(phrases[r - 1] ?? spans[s - 1]))
}
