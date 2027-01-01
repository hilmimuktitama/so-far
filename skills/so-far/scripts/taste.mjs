// How the paragraph looks. Taste belongs to a person and lives in taste.json. What the look means stays in code.
//   <skill>/taste.json         the taste of a whole team or fork. Not shipped, so an update never overwrites it.
//   taste.json by story.json   the taste of one project. It wins, field by field.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { Script } from 'node:vm'
import { fileURLToPath } from 'node:url'

export const HOUSE = join(dirname(fileURLToPath(import.meta.url)), '..', 'taste.json')
// A colour is one value, or two: on a light page, on a dark page. null leaves it to the browser.
export const DEFAULT = {
  mode: 'auto',
  font: 'system-ui',
  fontFiles: [],
  light: 300,
  bold: 680,
  paper: null,
  ink: null,
  stop: ['#c62828', '#ff7b72'],
  care: ['#9a5700', '#e0a33a'],
  size: 1.65,
  line: 1.58,
  width: 38,
  tracking: -0.012,
  motion: 'calm',
  style: null,
  script: null,
  files: [],
  looks: null,
  imports: null,
  network: false
}

// At 400 or less, and 600 or more, the two looks stay apart: a browser thickens a font that has no bold of its own. The page checks again when it opens.
const RANGE = {
  light: [200, 400],
  bold: [600, 900],
  size: [1.4, 2.4],
  line: [1.3, 2],
  width: [28, 50],
  tracking: [-0.03, 0.06]
}
const CHOICE = { mode: ['auto', 'light', 'dark'], motion: ['calm', 'none'] },
  FONT = { '.woff2': 'woff2', '.woff': 'woff', '.ttf': 'truetype', '.otf': 'opentype' }
const GENERIC = [
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'serif',
  'sans-serif',
  'monospace'
]
const WILD = { style: ['.css'], script: ['.js', '.mjs'], files: null },
  ROOTS = Symbol('the owning folder of each taste file'),
  RESOLVED = Symbol('resolved taste file'),
  list = v => (v == null ? [] : [v].flat())
const TYPE = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'image/vnd.radiance',
  '.glsl': 'text/plain',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf'
}
// Every state the engine knows, and what the key says about it. A taste can give any of them any look.
export const STATES = {
  works: 'is in place.',
  'not-yet': 'is not yet in place.',
  stop: 'is stopped.',
  care: 'has a risk.',
  gap: 'has a part nobody is on.',
  problem: 'has a known problem.',
  limit: 'has a limit.',
  'not-started': 'has not been started.',
  groundwork: 'has only the groundwork.',
  'being-built': 'is under way.',
  built: 'is finished, with the outcome still unconfirmed.',
  broken: 'is finished but still blocked.',
  dropped: 'was given up.',
  'no-ticket-yet': 'has no ticket yet.',
  scene: 'sets the scene.'
}
const LOOK = ['before', 'after', 'css', 'say'],
  full = l => (typeof l === 'string' ? { before: l + '\u00a0' } : l)
const BROWSER = { paper: ['#ffffff', '#1e1e1e'], ink: ['#000000', '#ffffff'] } // what null comes to, close enough to measure

// ---- colour
const HEX = /^#([\da-f]{3}|[\da-f]{6})$/i,
  isColour = v =>
    (typeof v === 'string' && HEX.test(v)) ||
    (Array.isArray(v) && (v.length === 1 || v.length === 2) && v.every(x => typeof x === 'string' && HEX.test(x)))
const rgb = h => (h.length === 4 ? [...h.slice(1)].map(c => c + c) : h.slice(1).match(/../g)).map(x => parseInt(x, 16))
const lin = c => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
  lum = c => {
    const [r, g, b] = c.map(lin)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const mix = (a, b, p) => a.map((x, i) => x * p + b[i] * (1 - p))
const lab = c => {
  const [r, g, b] = c.map(lin),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}
const apart = (a, b) => Math.hypot(...lab(a).map((x, i) => x - lab(b)[i])),
  hue = c => {
    const [, a, b] = lab(c)
    return { h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, c: Math.hypot(a, b) }
  }
const SIDES = { auto: [0, 1], light: [0], dark: [1] },
  on = (t, k, i) => {
    const v = [t[k] ?? BROWSER[k]].flat()
    return rgb(v[i] ?? v[0])
  }
const NOT_YET = 0.78 // how much ink a light sentence keeps

// Finds what is written wrong. In a simple taste, also what would blur the page. A wild taste may blur whatever it wants.
export const checkTaste = own => {
  const { out, blur } = look(own)
  return own && isWild(own) ? out : [...out, ...blur]
}
const isWild = t => wild(t) || !!Object.keys(t.looks ?? {}).length
function look(own) {
  if (!own || typeof own !== 'object' || Array.isArray(own))
    return { out: ['taste.json holds one object, such as { "font": "Georgia, serif" }.'], blur: [] }
  const out = [],
    blur = [],
    t = { ...DEFAULT, ...own }
  for (const k of Object.keys(own))
    if (!Object.hasOwn(DEFAULT, k))
      out.push(`"${k}" is not a matter of taste here. You can choose: ${Object.keys(DEFAULT).join(', ')}.`)
  for (const [k, l] of Object.entries(CHOICE)) if (!l.includes(t[k])) out.push(`"${k}" is one of: ${l.join(', ')}.`)
  for (const [k, [a, b]] of Object.entries(RANGE))
    if (typeof t[k] !== 'number' || !(t[k] >= a && t[k] <= b))
      (Number.isFinite(t[k]) ? blur : out).push(
        `"${k}" is a number from ${a} to ${b}.${k === 'light' || k === 'bold' ? ' Closer together, people cannot tell what works from what does not.' : ''}`
      )
  if (typeof t.font !== 'string' || !names(t.font).length || !names(t.font).every(n => /^[\p{L}\p{N} _.-]+$/u.test(n)))
    out.push('"font" is one or more font names with commas between them.')
  if (!Array.isArray(t.fontFiles))
    out.push('"fontFiles" is a list, such as [{ "file": "My.woff2", "weight": "200 900" }].')
  else if (t.fontFiles.length) {
    const good = t.fontFiles.filter(f => {
      const ok =
        f &&
        typeof f.file === 'string' &&
        FONT[extname(f.file).toLowerCase()] &&
        typeof f.weight === 'string' &&
        /^\d{3}( \d{3})?$/.test(f.weight)
      if (!ok)
        out.push(
          `"fontFiles": each needs a "file" (${Object.keys(FONT).join(', ')}) and a "weight", such as "400" or "200 900".`
        )
      return ok
    })
    if (GENERIC.includes(names(String(t.font))[0]))
      out.push('"fontFiles" needs "font" to start with the name of that font.')
    if (good.length && !good.some(f => !f.italic && parseInt(f.weight) <= 400))
      blur.push('"fontFiles" has no upright file of weight 400 or less, so a light sentence would look bold.')
  }
  for (const [k, only] of Object.entries(WILD))
    for (const f of list(t[k]))
      if (!f?.[RESOLVED] && (typeof f !== 'string' || !f || (only && !only.includes(extname(f).toLowerCase()))))
        out.push(only ? `"${k}" names files that end in ${only.join(', ')}.` : `"${k}" names files or folders.`)
  if (
    t.imports !== null &&
    (typeof t.imports !== 'object' ||
      Array.isArray(t.imports) ||
      !Object.values(t.imports).every(v => typeof v === 'string' && v))
  )
    out.push('"imports" says where a name in a script leads, such as { "three": "lib/three.module.js" }.')
  if (
    typeof t.network !== 'boolean' &&
    !(
      Array.isArray(t.network) &&
      t.network.every(
        x =>
          typeof x === 'string' &&
          /^(https?|wss?):\/\/(?:\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*(?::\d+)?$/i.test(x)
      )
    )
  )
    out.push('"network" is true, or a list of places such as ["https://cdn.jsdelivr.net"].')
  if (t.looks !== null && (typeof t.looks !== 'object' || Array.isArray(t.looks)))
    out.push('"looks" gives a state a look, such as { "stop": "✋" }.')
  else
    for (const [k, l] of Object.entries(t.looks ?? {})) {
      if (!Object.hasOwn(STATES, k))
        out.push(`"looks": there is no state "${k}". There is: ${Object.keys(STATES).join(', ')}.`)
      if (
        typeof l !== 'string' &&
        !(
          l &&
          typeof l === 'object' &&
          Object.keys(l).length &&
          Object.entries(l).every(([n, v]) => LOOK.includes(n) && typeof v === 'string')
        )
      )
        out.push(`"looks", "${k}": write a sign, such as "✋", or any of ${LOOK.join(', ')} as text.`)
    }
  const wrong = ['paper', 'ink', 'stop', 'care'].filter(k => !(t[k] === null && k in BROWSER) && !isColour(t[k]))
  for (const k of wrong)
    out.push(`"${k}" is a colour such as "#1a1a1a", or two: ["on a light page", "on a dark page"].`)
  if (wrong.length || !SIDES[t.mode]) return { out, blur }
  for (const i of SIDES[t.mode]) {
    const [paper, ink, stop, care] = ['paper', 'ink', 'stop', 'care'].map(k => on(t, k, i)),
      faint = mix(ink, paper, NOT_YET),
      page = `On the ${i ? 'dark' : 'light'} page, `,
      say = x => blur.push(page + x)
    if (contrast(faint, paper) < 4.5)
      say('light sentences are too faint to read. Move "ink" and "paper" further apart.')
    for (const [k, c, what, ok] of [
      ['stop', stop, 'red', h => h >= 345 || h <= 45],
      ['care', care, 'amber', h => h >= 50 && h <= 110]
    ]) {
      const { h, c: strong } = hue(c)
      if (strong < 0.07 || !ok(h))
        say(`"${k}" is not a shade of ${what}. Choose any ${what}, so it means the same to everyone.`)
      if (contrast(c, paper) < 4.5) say(`"${k}" is too faint to read on "paper".`)
      if (Math.min(apart(c, ink), apart(c, faint)) < 0.12)
        say(`"${k}" looks too much like ordinary text. Make it stronger, or change "ink".`)
    }
    if (apart(stop, care) < 0.08) say('"stop" and "care" look too much alike.')
  }
  const one = [t.paper].flat()
  if (t.mode === 'auto' && one[0] && one.length === 1 && blur.some(x => x.startsWith('On the ')))
    blur.push(
      `"paper" is one colour for both pages. If the page is always the same, add "mode": "${lum(rgb(one[0])) < 0.18 ? 'dark' : 'light'}".`
    )
  return { out, blur }
}
// The plain page behind a wild taste stays clear: it takes over every simple choice that does not blur it.
export function plainTaste(t) {
  if (!look(t).blur.length) return t
  let keep = Object.fromEntries(['style', 'script', 'looks'].filter(k => k in t).map(k => [k, t[k]]))
  for (const g of [
    ['mode', 'paper', 'ink', 'stop', 'care'],
    ['font', 'fontFiles'],
    ...['light', 'bold', 'size', 'line', 'width', 'tracking', 'motion'].map(k => [k])
  ]) {
    const next = { ...keep, ...Object.fromEntries(g.filter(k => k in t).map(k => [k, t[k]])) }
    if (!look(next).blur.length) keep = next
  }
  return keep
}

const names = s =>
  s
    .split(',')
    .map(x =>
      x
        .trim()
        .replace(/^(["'])(.*)\1$/, '$2')
        .trim()
    )
    .filter(Boolean)
// In a wild taste anything may move behind the text. A veil of paper lies between, just thick enough to read on. Their own style may take it away.
const wild = t => !!(t.style || list(t.script).length),
  behind = (t, i, veil) =>
    wild(t)
      ? [
          [0, 0, 0],
          [255, 255, 255]
        ].map(x => mix(on(t, 'paper', i), x, veil))
      : [on(t, 'paper', i)]
const veilOf = t => {
  let v = 0.5
  while (
    v < 1 &&
    SIDES[t.mode].some(i =>
      behind(t, i, v).some(
        b =>
          contrast(mix(on(t, 'ink', i), b, NOT_YET), b) < 4.5 ||
          ['stop', 'care'].some(k => contrast(on(t, k, i), b) < 3)
      )
    )
  )
    v += 0.02
  return Math.min(1, +v.toFixed(2))
}
// The notice and the key are quiet, but no taste makes them quieter than they are by default.
const quiet = (t, from, least) => {
  let p = from
  const v = veilOf(t)
  while (p < 1 && SIDES[t.mode].some(i => behind(t, i, v).some(b => contrast(mix(on(t, 'ink', i), b, p), b) < least)))
    p += 0.02
  return Math.min(1, +p.toFixed(2))
}

// Taste as CSS variables. paragraph.mjs holds the only stylesheet that reads them.
export function tasteStyle(own = {}) {
  const t = { ...DEFAULT, ...own },
    pick = (v, i) => {
      const [a, b = a] = [v].flat()
      return i ? b : a
    },
    // A page inside another page takes its colours from there, unless someone chose their own.
    inherit = t.paper === null && t.ink === null,
    colours = i => ({
      paper: t.paper !== null ? pick(t.paper, i) : inherit ? 'var(--background,Canvas)' : 'Canvas',
      ink: t.ink !== null ? pick(t.ink, i) : inherit ? 'var(--foreground,CanvasText)' : 'CanvasText',
      stop: pick(t.stop, i),
      care: pick(t.care, i)
    }),
    light = colours(0),
    dark = colours(1),
    mode = t.mode === 'dark' ? 1 : 0,
    chosen = colours(mode),
    darkOver = Object.entries(dark).filter(([k, v]) => v !== light[k]),
    family = [...new Set([...names(t.font), 'system-ui', 'sans-serif'])]
      .map(n => (GENERIC.includes(n) ? n : `"${n}"`))
      .join(','),
    faces = t.fontFiles
      .map(
        f =>
          `@font-face{font-family:"${names(t.font)[0]}";font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'};src:url(data:font/${extname(f.file).slice(1).toLowerCase()};base64,${readFileSync(f.file).toString('base64')}) format("${FONT[extname(f.file).toLowerCase()]}")}\n`
      )
      .join(''),
    root = `:root{color-scheme:${t.mode === 'auto' ? 'light dark' : t.mode};--paper:${chosen.paper};--ink:${chosen.ink};--stop:${chosen.stop};--care:${chosen.care};--font:${family};--light:${t.light};--bold:${t.bold};--not-yet:${NOT_YET * 100}%;--size:${t.size};--line:${t.line};--width:${t.width}rem;--tracking:${t.tracking}em;--note:${quiet(t, 0.38, 2.6)};--key:${quiet(t, 0.52, 3.9)};--veil:${veilOf(t) * 100}%}`,
    auto =
      t.mode === 'auto' && darkOver.length
        ? `\n@media (prefers-color-scheme:dark){:root{${darkOver.map(([k, v]) => `--${k}:${v}`).join(';')}}}`
        : ''
  return `${faces}${root}${auto}${t.motion === 'none' ? '\n*{transition:none!important}' : ''}`
}

// The person's own files, as they go into the page. They work as in an ordinary folder: styles and scripts can point at what lies next to them.
const pack = (type, x) => `data:${type};base64,${Buffer.from(x).toString('base64')}`,
  typeOf = f => TYPE[extname(f).toLowerCase()] ?? 'application/octet-stream',
  data = f => pack(typeOf(f), readFileSync(f))
const embed = (css, dir, root = dir, seen = new Set()) =>
  css.replace(
    /(@import\s+)?(?:url\(\s*(["']?)(?!data:|#|https?:|\/\/)([^"')]+)\2\s*\)|(?<=@import\s+)(["'])(?!data:|https?:|\/\/)([^"']+)\4)/gi,
    (_, at = '', q, f, q2, g) => {
      const clean = (f ?? g).trim().replace(/[?#].*$/, ''),
        x = inside(dir, clean, root)
      if (extname(x).toLowerCase() === '.css') {
        if (seen.has(x)) throw new Error(`${clean} imports itself in a loop.`)
        const nextSeen = new Set(seen)
        nextSeen.add(x)
        return `${at}url("${pack('text/css', embed(readFileSync(x, 'utf8'), dirname(x), root, nextSeen))}")`
      }
      return `${at}url("${data(x)}")`
    }
  )
// Comment/string/template/regex-aware JS import specifier rewriter so URLs, comments and template text are never misread.
const BLOCKS_REGEX = new Set([')', ']', '}', '++', '--']),
  WORD_BEFORE_REGEX = new Set(
    'return throw case in of typeof void delete await yield else do new instanceof'.split(' ')
  )
function rewriteImports(code, resolveSpec) {
  const n = code.length
  let i = 0,
    out = '',
    prev = null
  const isWord = c => /[\w$]/.test(c),
    regexOk = p => (!p ? true : p.k === 'v' ? false : p.k === 'p' ? !BLOCKS_REGEX.has(p.t) : WORD_BEFORE_REGEX.has(p.t)),
    skipLine = () => {
      while (i < n && code[i] !== '\n') i++
    },
    skipBlock = () => {
      i += 2
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++
      i = Math.min(n, i + 2)
    },
    readString = q => {
      i++
      while (i < n) {
        const c = code[i++]
        if (c === '\\') {
          if (i < n) i++
          continue
        }
        if (c === q || c === '\n') break
      }
    },
    readRegex = () => {
      i++
      let cls = false
      while (i < n) {
        const c = code[i++]
        if (c === '\\') {
          if (i < n) i++
          continue
        }
        if (c === '[') cls = true
        else if (c === ']') cls = false
        else if (c === '/' && !cls) break
        else if (c === '\n') break
      }
      while (i < n && /[a-z]/i.test(code[i])) i++
    },
    readTemplate = () => {
      i++
      while (i < n) {
        const c = code[i]
        if (c === '\\') {
          i += 2
          continue
        }
        if (c === '`') {
          i++
          return
        }
        if (c === '$' && code[i + 1] === '{') {
          i += 2
          readExpr()
          continue
        }
        i++
      }
    },
    readExpr = () => {
      let depth = 1,
        p = null
      while (i < n && depth) {
        const c = code[i]
        if (c === '/' && code[i + 1] === '/') {
          skipLine()
          continue
        }
        if (c === '/' && code[i + 1] === '*') {
          skipBlock()
          continue
        }
        if (c === '"' || c === "'") {
          readString(c)
          p = { k: 'v' }
          continue
        }
        if (c === '`') {
          readTemplate()
          p = { k: 'v' }
          continue
        }
        if (c === '/' && regexOk(p)) {
          readRegex()
          p = { k: 'v' }
          continue
        }
        if (/\s/.test(c)) {
          i++
          continue
        }
        if (isWord(c)) {
          const s = i
          while (i < n && isWord(code[i])) i++
          p = /[0-9]/.test(code[s]) ? { k: 'v' } : { k: 'w', t: code.slice(s, i) }
          continue
        }
        if (c === '{') depth++
        else if (c === '}') depth--
        if (c === '+' && code[i + 1] === '+') {
          i += 2
          p = { k: 'p', t: '++' }
          continue
        }
        if (c === '-' && code[i + 1] === '-') {
          i += 2
          p = { k: 'p', t: '--' }
          continue
        }
        i++
        p = { k: 'p', t: c }
      }
    }
  while (i < n) {
    const c = code[i]
    if (c === '/' && code[i + 1] === '/') {
      const s = i
      skipLine()
      out += code.slice(s, i)
      continue
    }
    if (c === '/' && code[i + 1] === '*') {
      const s = i
      skipBlock()
      out += code.slice(s, i)
      continue
    }
    if (c === '"' || c === "'") {
      const s = i
      readString(c)
      out += code.slice(s, i)
      prev = { k: 'v' }
      continue
    }
    if (c === '`') {
      const s = i
      readTemplate()
      out += code.slice(s, i)
      prev = { k: 'v' }
      continue
    }
    if (c === '/' && regexOk(prev)) {
      const s = i
      readRegex()
      out += code.slice(s, i)
      prev = { k: 'v' }
      continue
    }
    if (/\s/.test(c)) {
      out += c
      i++
      continue
    }
    if (isWord(c)) {
      const s = i
      while (i < n && isWord(code[i])) i++
      const w = code.slice(s, i)
      if ((w === 'import' || w === 'from') && !(prev && prev.k === 'p' && prev.t === '.')) {
        let j = i
        while (j < n && /\s/.test(code[j])) j++
        let dynamic = false
        if (w === 'import' && code[j] === '(') {
          dynamic = true
          j++
          while (j < n && /\s/.test(code[j])) j++
        }
        if (code[j] === '"' || code[j] === "'") {
          const q = code[j]
          let e = j + 1
          while (e < n && code[e] !== q && code[e] !== '\n') {
            if (code[e] === '\\') e++
            e++
          }
          if (code[e] === q) {
            const spec = code.slice(j + 1, e),
              rep = resolveSpec(spec, { dynamic })
            if (rep != null) {
              out += w + code.slice(i, j + 1) + rep.replace(/\\/g, '\\\\').replaceAll(q, '\\' + q) + q
              i = e + 1
              prev = { k: 'v' }
              continue
            }
          }
        }
      }
      out += code.slice(s, i)
      prev = /[0-9]/.test(w[0]) ? { k: 'v' } : { k: 'w', t: w }
      continue
    }
    if (c === '+' && code[i + 1] === '+') {
      out += '++'
      i += 2
      prev = { k: 'p', t: '++' }
      continue
    }
    if (c === '-' && code[i + 1] === '-') {
      out += '--'
      i += 2
      prev = { k: 'p', t: '--' }
      continue
    }
    out += c
    i++
    prev = { k: 'p', t: c }
  }
  return out
}
// Scripts can import each other, and libraries. Everything found is packed into the page under a name of its own.
const isModule = f => {
  if (extname(f).toLowerCase() === '.mjs') return true
  try {
    new Script(readFileSync(f, 'utf8'))
  } catch (e) {
    return /import|export|await/.test(e.message)
  }
  return false
}
function scripts(t) {
  const names = new Map(),
    map = {},
    own = t.imports ?? {},
    web = /^(https?:)?\/\//,
    prefix = Object.keys(own)
      .filter(k => k.endsWith('/'))
      .sort((a, b) => b.length - a.length)
  const find = (x, from, root) => {
    if (/^\.\.?\//.test(x)) return [resolve(dirname(from), x), root]
    const p = Object.hasOwn(own, x) ? x : prefix.find(k => x.startsWith(k))
    if (!p || web.test(own[p])) return [null, root]
    const target = join(own[p], x.slice(p.length)),
      bound = p.endsWith('/') ? own[p] : (t[ROOTS]?.get(own[p]) ?? root)
    return [target, bound]
  }
  const visit = (f, root) => {
    if (names.has(f)) return names.get(f)
    const name = `so-far/${names.size}/${encodeURIComponent(basename(f)).replace(/'/g, '%27')}`
    names.set(f, name)
    map[name] =
      typeOf(f) !== 'text/javascript'
        ? data(f)
        : pack(
            'text/javascript',
            rewriteImports(readFileSync(f, 'utf8'), (x, { dynamic }) => {
              const [g, r] = find(x, f, root)
              if (g && existsSync(g) && statSync(g).isFile()) return visit(inside(r, g), r)
              if (g && !dynamic) throw new Error(`there is no file ${g}.`)
              return null
            })
          )
    return name
  }
  const all = list(t.script).map(f => {
    const name = visit(f, t[ROOTS]?.get(f) ?? dirname(f))
    return isModule(f) ? { module: name } : { src: map[name] }
  })
  return { script: all, imports: { ...Object.fromEntries(Object.entries(own).filter(([, v]) => web.test(v))), ...map } }
}
export function wildFiles(t = {}) {
  return {
    style: [
      looksStyle(t.looks),
      ...list(t.style).map(f => embed(readFileSync(f, 'utf8'), dirname(f), t[ROOTS]?.get(f) ?? dirname(f)))
    ].filter(Boolean),
    ...scripts(t),
    network: t.network ?? false,
    looks: Object.fromEntries(
      Object.entries(t.looks ?? {}).map(([k, l]) => {
        const { css, ...x } = full(l)
        return [k, { ...x, own: !!(css || x.before || x.after), means: STATES[k] }]
      })
    ),
    files: Object.fromEntries(list(t.files).map(f => [f.name, data(f.file)]))
  }
}
// A look of their own replaces ours: no bold where they say what works, no red where they say what is stopped. Several looks on one sentence add up.
function looksStyle(looks) {
  const all = Object.entries(looks ?? {})
    .map(([k, l]) => [k, full(l)])
    .filter(([, l]) => l.css || l.before || l.after)
  if (!all.length) return ''
  const text = x => `"${x.replace(/[\\"<\n\r\f]/g, c => `\\${c.charCodeAt(0).toString(16)} `)}"`,
    at = k => `[data-is~="${k}"]`,
    plain = {
      works: `.ask.on{font-weight:var(--light)}`,
      stop: ':root{--stop:currentColor}',
      care: ':root{--care:currentColor}'
    }
  const sides = ['before', 'after'].filter(p => all.some(([, l]) => l[p]))
  return [
    ...all.map(([k]) => plain[k]),
    ...all.flatMap(([k, l]) => [
      `${at(k)}{${sides.map(p => (l[p] ? `--${p}-${k}:${text(l[p])};` : '')).join('')}${l.css ?? ''}}`
    ]),
    ...sides.map(
      p =>
        `[data-is]::${p}{content:${all
          .filter(([, l]) => l[p])
          .map(([k]) => `var(--${p}-${k},"")`)
          .join(' ')}}`
    )
  ]
    .filter(Boolean)
    .join('\n')
}
// A taste can come from someone else. It may only take files from its own folder, so that nothing private ends up in a page.
function inside(dir, f, root = dir, allowDir = false) {
  const at = resolve(dir, f)
  if (!existsSync(at)) throw new Error(`there is no file ${at}.`)
  const realRoot = realpathSync(root),
    realAt = realpathSync(at)
  if (!realAt.startsWith(realRoot + sep)) throw new Error(`${f} is outside the folder of the taste. Copy it there.`)
  const rel = relative(realRoot, realAt),
    rawRel = relative(resolve(root), at)
  if (rel.split(sep).some(seg => seg.startsWith('.')) || rawRel.split(sep).some(seg => seg.startsWith('.')))
    throw new Error(`${f} is a hidden file. Rename it if it belongs in the page.`)
  const st = statSync(realAt)
  if (!st.isFile() && !(allowDir && st.isDirectory())) throw new Error(`${f} is not a regular file.`)
  return at
}
// A file, or everything in a folder, under the name a script would use for it.
const within = (root, f, seen = new Set()) => {
  const at = inside(root, f, root, true),
    real = realpathSync(at),
    name = x => relative(root, x).split(sep).join('/')
  if (statSync(at).isDirectory()) {
    if (seen.has(real)) return []
    const nextSeen = new Set(seen)
    nextSeen.add(real)
    return readdirSync(at)
      .filter(x => !x.startsWith('.'))
      .flatMap(x => within(root, join(at, x), nextSeen))
  }
  return [{ [RESOLVED]: true, name: name(at), file: at }]
}

// Reads the tastes that apply, the widest first. Throws one readable message if they do not hold together.
export function openTaste(storyFile, chosen, house = HOUSE) {
  const project = chosen ?? join(dirname(storyFile), 'taste.json'),
    files = [house, project].filter(f => f === chosen || existsSync(f))
  let t = {}
  for (const f of files) {
    let own
    try {
      own = JSON.parse(readFileSync(f, 'utf8'))
    } catch (e) {
      throw new Error(
        `${f}: ${e.code === 'ENOENT' ? 'there is no such file.' : `this is not valid JSON. ${e.message}`}`
      )
    }
    // Font files belong to the font they came with.
    const next = { ...t, ...(own?.font && !own.fontFiles && { fontFiles: [] }), ...own },
      bad = checkTaste(own && typeof own === 'object' && !Array.isArray(own) ? next : own)
    const find = (x, allowDir = false) => {
      try {
        return inside(dirname(f), x, dirname(f), allowDir)
      } catch (e) {
        bad.push(e.message)
        return x
      }
    }
    if (!bad.length) {
      const roots = new Map(t[ROOTS]),
        dir = dirname(resolve(f))
      if (own.fontFiles) next.fontFiles = own.fontFiles.map(x => ({ ...x, file: find(x.file) }))
      for (const k of Object.keys(WILD))
        if (own[k]) {
          next[k] =
            k === 'files'
              ? list(own[k]).flatMap(x => {
                  try {
                    return within(dirname(f), x)
                  } catch (e) {
                    bad.push(e.message)
                    return []
                  }
                })
              : list(own[k]).map(x => {
                  const resolved = find(x)
                  roots.set(resolved, dir)
                  return resolved
                })
        }
      if (own.imports)
        next.imports = {
          ...(t.imports ?? {}),
          ...Object.fromEntries(
            Object.entries(own.imports).map(([k, v]) => {
              if (/^(https?:)?\/\//.test(v)) return [k, v]
              const resolved = find(v, k.endsWith('/'))
              roots.set(resolved, dir)
              return [k, resolved]
            })
          )
        }
      if (roots.size) next[ROOTS] = roots
      if (!bad.length && own.fontFiles)
        for (const x of next.fontFiles)
          if (
            !['wOF2', 'wOFF', 'OTTO', 'true', '\0\x01\0\0'].includes(
              readFileSync(x.file).subarray(0, 4).toString('latin1')
            )
          )
            bad.push(`${x.file} is not a font.`)
      if (own.looks)
        next.looks = Object.fromEntries(
          Object.entries(own.looks).map(([k, l]) => {
            try {
              return [k, l.css ? { ...l, css: embed(l.css, dirname(f)) } : l]
            } catch (e) {
              bad.push(e.message)
              return [k, l]
            }
          })
        )
      if (!bad.length && (own.style || own.script || (own.imports && next.script)))
        try {
          wildFiles({ style: next.style, script: next.script, imports: next.imports, [ROOTS]: next[ROOTS] })
        } catch (e) {
          bad.push(e.message)
        }
    }
    if (bad.length) throw new Error(bad.map(x => `${f}: ${x}`).join('\n'))
    t = next
  }
  return t
}
