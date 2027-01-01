// A wild taste may change everything on the page, the text too. Nothing inside is locked.
// Two things make that safe, and both are outside its reach: the page runs in a sealed frame, and one button brings the plain page back.
// A plain page never needs the network. A wild one gets everything a page can do, and the network if the taste says so.
export const POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; frame-src 'none'; form-action 'none'"
export const policy = network => {
  const net =
      network === true
        ? ' *'
        : [network || []]
            .flat()
            .map(x => ' ' + x)
            .join(''),
    own = `data: blob:${net}`
  return `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' ${own}; style-src 'unsafe-inline' ${own}; ${['img', 'media', 'font', 'connect', 'worker'].map(k => `${k}-src ${own}`).join('; ')}; frame-src ${net ? own : "'none'"}; base-uri 'none'; form-action${net || " 'none'"}`
}
// Only what would let a taste reach the notice and the button is missing here. A browser refuses a camera, a microphone and the place of the reader in a sealed frame.
const SANDBOX = 'allow-scripts allow-orientation-lock allow-presentation',
  ALLOW =
    'accelerometer autoplay encrypted-media gamepad gyroscope magnetometer midi picture-in-picture screen-wake-lock xr-spatial-tracking'
      .split(' ')
      .map(x => x + ' *')
      .join('; ')
export const BEFORE = '<!--before-->',
  AFTER = '<!--after-->',
  SAVED = '/*saved*/null' // where a wild taste goes into the plain page

// Runs in the page before the story is written. Gives the person's scripts everything they need: window.sofar.
const BOOT = ({ files, looks, network }, saved) => {
  const hear = Object.create(null),
    sounds = new Set(),
    last = {}
  let point = null
  document.documentElement.classList.add('wild')
  const canvas = name => {
    const c = document.createElement('canvas')
    c.id = name
    c.setAttribute('aria-hidden', 'true')
    document.body.append(c)
    // A page can run before it has a size, so the canvas is watched, not the window.
    const fit = () => {
      const k = Math.min(devicePixelRatio, 2),
        w = Math.round(c.clientWidth * k),
        h = Math.round(c.clientHeight * k)
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
    }
    new ResizeObserver(fit).observe(c)
    return c
  }
  // Without the network, the policy does not cover calls between browsers. This closes the plain way, not every way: see "Someone else's taste" in taste.md.
  if (!network)
    for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection']) delete window[k]
  // The person's files lie inside the page. Code that asks for them by name, as in an ordinary folder, finds them.
  let base = ''
  try {
    base = new URL('.', document.baseURI).href
  } catch {}
  const unpct = s => {
      try {
        return decodeURI(s)
      } catch {
        return s
      }
    }
  const url = x => {
    const s = String(x),
      name = (base && s.startsWith(base) ? unpct(s.slice(base.length)) : s).replace(/^\.\//, '').replace(/[?#].*$/, ''),
      end = s.slice(s.lastIndexOf('/') + 1)
    return Object.hasOwn(files, name)
      ? files[name]
      : s.startsWith('data:') && end.includes('.')
        ? (files[Object.keys(files).find(k => k === end || k.endsWith('/' + end))] ?? s)
        : s
  }
  const get = window.fetch,
    ask = XMLHttpRequest.prototype.open
  window.fetch = (x, o) => {
    if (!(x instanceof Request)) return get(url(x), o)
    const u = url(x.url)
    return get(u === x.url ? x : u, u === x.url ? o : { signal: x.signal, ...o })
  }
  XMLHttpRequest.prototype.open = function (how, x, ...more) {
    return ask.call(this, how, url(x), ...more)
  }
  for (const C of [HTMLImageElement, HTMLMediaElement, HTMLSourceElement]) {
    const src = Object.getOwnPropertyDescriptor(C.prototype, 'src')
    Object.defineProperty(C.prototype, 'src', {
      ...src,
      set(x) {
        src.set.call(this, url(x))
      }
    })
  }
  for (const k of ['Audio', 'Worker'])
    window[k] = new Proxy(window[k], {
      construct: (C, [x, ...more]) => new C(...(x === undefined ? [] : [url(x)]), ...more)
    })
  // A browser holds sound back until the reader touches something. What was made before then starts at that touch.
  if (window.AudioContext)
    window.AudioContext = new Proxy(AudioContext, {
      construct: (C, a) => {
        const s = new C(...a)
        sounds.add(s)
        return s
      }
    })
  const touch = () => {
    sounds.forEach(s => s.state === 'suspended' && s.resume())
    sounds.clear()
  }
  addEventListener(
    'click',
    v => {
      touch()
      point = v.detail ? { x: v.clientX, y: v.clientY } : null
    },
    true
  )
  addEventListener('keydown', touch, true)
  let mv = null,
    raf = 0
  addEventListener(
    'pointermove',
    v => {
      if (!hear.move?.length) return
      mv = { x: v.clientX, y: v.clientY }
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0
          if (mv) tell('move', mv)
        })
    },
    { passive: true }
  )
  const palette = () => {
    const e = document.createElement('i')
    document.body.append(e)
    const out = Object.fromEntries(
      ['paper', 'ink', 'stop', 'care'].map(k => {
        e.style.color = `var(--${k})`
        return [k, getComputedStyle(e).color]
      })
    )
    e.remove()
    return out
  }
  let colours = null,
    _back = null,
    _front = null
  const tell = (type, m) => {
    const b = m.el?.getClientRects()[0],
      e = { type, ...m, ...(b && (point ?? { x: b.x + b.width / 2, y: b.y + b.height / 2 })) }
    if (type === 'day') {
      sofar.colours = colours ??= palette()
      sofar.sentences = m.sentences
      last.day = e
    }
    // One broken effect never stops the story.
    for (const f of hear[type] ?? [])
      try {
        f(e)
      } catch (x) {
        console.error(x)
      }
  }
  window.sofar = {
    files,
    url,
    looks,
    tell,
    saved,
    sentences: [],
    colours: {},
    get back() {
      return (_back ??= canvas('back'))
    },
    get front() {
      return (_front ??= canvas('front'))
    },
    on(type, f) {
      ;(hear[type] ??= []).push(f)
      if (last[type]) f(last[type])
    },
    // Remembers one value for the next visit: a score, a choice, anything that can be JSON.
    save(x) {
      sofar.saved = x
      parent.postMessage({ save: x }, '*')
    },
    // Cuts a text into letters that can move alone. Words still wrap as words, and a screen reader still hears the text.
    split(el) {
      const text = el.textContent,
        all = document.createElement('span'),
        said = document.createElement('span'),
        letters = []
      all.setAttribute('aria-hidden', 'true')
      said.className = 'sr'
      said.textContent = text
      for (const part of text.split(/(\s+)/)) {
        if (!part.trim()) {
          all.append(part)
          continue
        }
        const w = document.createElement('span')
        w.className = 'word'
        for (const c of part) {
          const l = document.createElement('span')
          l.className = 'letter'
          l.textContent = c
          l.style.setProperty('--i', letters.length)
          letters.push(l)
          w.append(l)
        }
        all.append(w)
      }
      el.replaceChildren(said, all)
      return letters
    }
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    colours = null
    if (last.day) tell('day', last.day)
  })
}

// Runs around the page. The only part a wild taste cannot touch, so it stays small.
const SHELL = () => {
  const button = document.querySelector('button')
  let frame, on
  const EFFECTS = 'so-far-effects:' + location.pathname,
    KEEP = 'so-far-taste:' + location.pathname,
    saved = (k = EFFECTS) => {
      try {
        return localStorage.getItem(k)
      } catch {
        return null
      }
    }
  const safeSaved = () => {
    const raw = saved(KEEP)
    if (!raw) return 'null'
    try {
      return (JSON.stringify(JSON.parse(raw)) ?? 'null').replace(/</g, '\\u003c')
    } catch {
      return 'null'
    }
  }
  const splice = () => {
    const p = PLAIN.indexOf(MARKS[2]),
      b = PLAIN.indexOf(MARKS[0]),
      a = PLAIN.lastIndexOf(MARKS[1])
    if (p < 0 || b < 0 || a < 0 || !(p < b && b < a)) return PLAIN
    return (
      PLAIN.slice(0, p) +
      WILD[2] +
      PLAIN.slice(p + MARKS[2].length, b) +
      putSaved(WILD[0]) +
      PLAIN.slice(b + MARKS[0].length, a) +
      WILD[1] +
      PLAIN.slice(a + MARKS[1].length)
    )
  }
  const putSaved = s => {
    const at = s.lastIndexOf(MARKS[3])
    return at < 0 ? s : s.slice(0, at) + safeSaved() + s.slice(at + MARKS[3].length)
  }
  const show = wild => {
    on = wild
    button.textContent = on ? 'Effects off' : 'Effects on'
    frame?.remove()
    frame = document.createElement('iframe')
    frame.title = document.title
    frame.setAttribute('sandbox', MAY[0])
    frame.allow = MAY[1]
    frame.name = 'so-far' + location.hash
    frame.srcdoc = on ? splice() : PLAIN
    document.body.prepend(frame)
  }
  button.onclick = () => {
    show(!on)
    try {
      localStorage.setItem(EFFECTS, on ? 'on' : 'off')
    } catch {}
  }
  // The page inside can ask for three things: to remember the place, to keep a value for the next visit, and to open a ticket this story really has. With the whole network, any page.
  addEventListener('message', ({ source, data }) => {
    if (source !== frame?.contentWindow || !data || typeof data !== 'object') return
    if (typeof data.place === 'string' && /^#[\d.]*$/.test(data.place))
      try {
        history.replaceState(null, '', data.place)
      } catch {}
    if ('save' in data)
      try {
        localStorage.setItem(KEEP, JSON.stringify(data.save) ?? 'null')
      } catch {}
    if (
      typeof data.link === 'string' &&
      (LINKS.includes(data.link) || (MAY[2] && /^https?:\/\//i.test(data.link))) &&
      navigator.userActivation?.isActive !== false
    )
      open(data.link, '_blank', 'noopener,noreferrer')
  })
  show(saved() ? saved() === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches)
}

const safe = x => JSON.stringify(x).replace(/</g, '\\u003c'),
  script = '<' + 'script',
  end = '<' + '/script>'
export const isWild = w => !!(w && (w.style.length || w.script.length || Object.keys(w.looks).length))
export function seal(plain, w, { title, look, links }) {
  const before = `${w.style.map(s => `<style>${s.replace(/<\//g, '<\\/')}</style>`).join('')}${Object.keys(w.imports).length ? `${script} type="importmap">${safe({ imports: w.imports })}${end}` : ''}${script}>(${BOOT})(${safe({ files: w.files, looks: w.looks, network: !!w.network })},${SAVED})${end}`,
    after = w.script
      .map(s =>
        s.module ? `${script} type="module">import ${safe(s.module)}${end}` : `${script} src="${s.src}">${end}`
      )
      .join(''),
    all = w.network === true
  // An iframe srcdoc inherits and intersects the parent CSP, so the outer shell carries policy(w.network) as the ceiling while PLAIN tightens back to POLICY when Effects are off.
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy(w.network)}"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${look}
html,body{margin:0;height:100%;background:var(--paper)}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}
#bar{position:fixed;z-index:1;top:.6rem;right:.6rem;padding:.25rem .7rem;border-radius:1rem;background:var(--paper);color:var(--ink);font:.75rem/1.5 system-ui,sans-serif}
#bar span{opacity:.7}button{all:unset;cursor:pointer;margin-left:.6rem;text-decoration:underline 1px;text-underline-offset:.24em}button:focus-visible{outline:2px solid;outline-offset:2px}</style></head><body><div id="bar"><span>AI can make mistakes.</span><button type="button"></button></div><script>
const PLAIN=${safe(plain)},WILD=${safe([before, after, policy(w.network)])},MARKS=${safe([BEFORE, AFTER, POLICY, SAVED])},MAY=${safe([SANDBOX + (all ? ' allow-popups allow-popups-to-escape-sandbox' : ''), ALLOW, all])},LINKS=${safe(links)};
(${SHELL})()</script></body></html>`
}
