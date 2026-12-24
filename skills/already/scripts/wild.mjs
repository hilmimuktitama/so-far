// A wild taste may change everything on the page, the text too. Nothing inside is locked.
// Two things make that safe, and both are outside its reach: the page runs in a sealed frame, and one button brings the plain page back.
export const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' data: blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src data: blob:; worker-src blob:; frame-src 'none'"
export const BEFORE = '<!--before-->', AFTER = '<!--after-->'   // where a wild taste goes into the plain page

// Runs in the page before the story is written. Gives the person's scripts everything they need: window.already.
const BOOT = ({ files, key }) => {
  const hear = {}, sounds = new Set(), last = {}; let touched = false, point = null
  document.documentElement.classList.add('wild')
  const canvas = name => { const c = document.createElement('canvas'); c.id = name; c.setAttribute('aria-hidden', 'true'); document.body.append(c)
    // A page can run before it has a size, so the canvas is watched, not the window.
    const fit = () => { const k = Math.min(devicePixelRatio, 2), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } }; new ResizeObserver(fit).observe(c); return c }
  // The policy does not cover calls between browsers. This closes the plain way, not every way: see "Someone else's taste" in taste.md.
  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection']) delete window[k]
  // Nothing makes a sound before the reader touches something.
  const Sound = window.AudioContext, play = HTMLMediaElement.prototype.play
  if (Sound) window.AudioContext = class extends Sound { constructor(o) { super(o); sounds.add(this); if (!touched) super.suspend() } resume() { return touched ? super.resume() : Promise.resolve() } }
  HTMLMediaElement.prototype.play = function () { return touched ? play.call(this) : Promise.reject(new DOMException('Sound waits for a touch.', 'NotAllowedError')) }
  const touch = () => { if (!touched) { touched = true; sounds.forEach(s => s.resume()) } }
  addEventListener('click', v => { touch(); point = v.detail ? { x: v.clientX, y: v.clientY } : null }, true); addEventListener('keydown', touch, true)
  addEventListener('pointermove', v => tell('move', { x: v.clientX, y: v.clientY }))
  const paint = v => { const e = document.createElement('i'); e.style.color = v; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c }
  const tell = (type, m) => {
    const b = m.el?.getClientRects()[0], e = { type, ...m, ...(b && (point ?? { x: b.x + b.width / 2, y: b.y + b.height / 2 })) }
    if (type === 'day') { already.colours = Object.fromEntries(['paper', 'ink', 'stop', 'care'].map(k => [k, paint(`var(--${k})`)])); already.sentences = m.sentences; last.day = e }
    // One broken effect never stops the story.
    for (const f of hear[type] ?? []) try { f(e) } catch (x) { console.error(x) }
  }
  window.already = {
    files, key, tell, sentences: [], colours: {}, back: canvas('back'), front: canvas('front'),
    on(type, f) { (hear[type] ??= []).push(f); if (last[type]) f(last[type]) },
    // Cuts a text into letters that can move alone. Words still wrap as words, and a screen reader still hears the text.
    split(el) {
      const text = el.textContent, all = document.createElement('span'), said = document.createElement('span'), letters = []; all.setAttribute('aria-hidden', 'true'); said.className = 'sr'; said.textContent = text
      for (const part of text.split(/(\s+)/)) { if (!part.trim()) { all.append(part); continue } const w = document.createElement('span'); w.className = 'word'; for (const c of part) { const l = document.createElement('span'); l.className = 'letter'; l.textContent = c; l.style.setProperty('--i', letters.length); letters.push(l); w.append(l) } all.append(w) }
      el.replaceChildren(said, all); return letters
    }
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => last.day && tell('day', last.day))
}

// Runs around the page. The only part a wild taste cannot touch, so it stays small.
const SHELL = () => {
  const button = document.querySelector('button'); let frame, on
  const saved = () => { try { return localStorage.getItem('already-effects') } catch { return null } }
  const show = wild => {
    on = wild; button.textContent = on ? 'Effects off' : 'Effects on'; frame?.remove(); frame = document.createElement('iframe'); frame.title = document.title
    frame.setAttribute('sandbox', 'allow-scripts'); frame.allow = 'autoplay'; frame.name = 'already' + location.hash
    frame.srcdoc = on ? PLAIN.replace(MARKS[0], () => WILD[0]).replace(MARKS[1], () => WILD[1]) : PLAIN; document.body.prepend(frame)
  }
  button.onclick = () => { show(!on); try { localStorage.setItem('already-effects', on ? 'on' : 'off') } catch {} }
  // The page inside can ask for two things: to remember the place, and to open a ticket this story really has.
  addEventListener('message', ({ source, data }) => {
    if (source !== frame.contentWindow || !data) return
    if (/^#[\d.]*$/.test(data.place)) try { history.replaceState(null, '', data.place) } catch {}
    if (LINKS.includes(data.link) && navigator.userActivation?.isActive !== false) open(data.link, '_blank', 'noopener,noreferrer')
  })
  show(saved() ? saved() === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches)
}

const safe = x => JSON.stringify(x).replace(/</g, '\\u003c'), script = '<' + 'script', end = '<' + '/script>'
export const isWild = w => !!(w?.style || w?.script.length)
export function seal(plain, w, { title, look, links }) {
  const before = `<style>${w.style.replace(/<\//g, '<\\/')}</style>${script}>(${BOOT})(${safe({ files: w.files, key: w.key })})${end}`, after = w.script.map(s => `${script} src="${s}">${end}`).join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${look}
html,body{margin:0;height:100%;background:var(--paper)}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}
#bar{position:fixed;z-index:1;top:.6rem;right:.6rem;padding:.25rem .7rem;border-radius:1rem;background:var(--paper);color:var(--ink);font:.75rem/1.5 system-ui,sans-serif}
#bar span{opacity:.7}button{all:unset;cursor:pointer;margin-left:.6rem;text-decoration:underline 1px;text-underline-offset:.24em}button:focus-visible{outline:2px solid;outline-offset:2px}</style></head><body><div id="bar"><span>AI can make mistakes.</span><button type="button"></button></div><script>
const PLAIN=${safe(plain)},WILD=${safe([before, after])},MARKS=${safe([BEFORE, AFTER])},LINKS=${safe(links)};
(${SHELL})()</script></body></html>`
}
