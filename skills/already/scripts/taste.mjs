// How the paragraph looks. Taste belongs to a person and lives in taste.json. What the look means stays in code.
//   <skill>/taste.json         the taste of a whole team or fork. Not shipped, so an update never overwrites it.
//   taste.json by story.json   the taste of one project. It wins, field by field.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HOUSE = join(dirname(fileURLToPath(import.meta.url)), '..', 'taste.json')
// A colour is one value, or two: on a light page, on a dark page. null leaves it to the browser.
export const DEFAULT = { mode: 'auto', font: 'system-ui', fontFiles: [], light: 300, bold: 680, paper: null, ink: null, stop: ['#c62828', '#ff7b72'], care: ['#9a5700', '#e0a33a'], size: 1.65, line: 1.58, width: 38, tracking: -.012, motion: 'calm', style: null, script: null, files: [], key: null }

// At 400 or less, and 600 or more, the two looks stay apart: a browser thickens a font that has no bold of its own. The page checks again when it opens.
const RANGE = { light: [200, 400], bold: [600, 900], size: [1.4, 2.4], line: [1.3, 2], width: [28, 50], tracking: [-.03, .06] }
const CHOICE = { mode: ['auto', 'light', 'dark'], motion: ['calm', 'none'] }, FONT = { '.woff2': 'woff2', '.woff': 'woff', '.ttf': 'truetype', '.otf': 'opentype' }
const GENERIC = ['system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'serif', 'sans-serif', 'monospace']
const WILD = { style: ['.css'], script: ['.js'], files: null }, list = v => v == null ? [] : [v].flat()
const TYPE = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.hdr': 'image/vnd.radiance', '.glsl': 'text/plain', '.json': 'application/json', '.wasm': 'application/wasm', '.js': 'text/javascript', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' }
const BROWSER = { paper: ['#ffffff', '#1e1e1e'], ink: ['#000000', '#ffffff'] }   // what null comes to, close enough to measure

// ---- colour
const HEX = /^#([\da-f]{3}|[\da-f]{6})$/i, isColour = v => [v].flat().every(x => HEX.test(x)) && [1, 2].includes([v].flat().length)
const rgb = h => (h.length === 4 ? [...h.slice(1)].map(c => c + c) : h.slice(1).match(/../g)).map(x => parseInt(x, 16))
const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, lum = c => { const [r, g, b] = c.map(lin); return .2126 * r + .7152 * g + .0722 * b }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
const mix = (a, b, p) => a.map((x, i) => x * p + b[i] * (1 - p))
const lab = c => { const [r, g, b] = c.map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s] }
const apart = (a, b) => Math.hypot(...lab(a).map((x, i) => x - lab(b)[i])), hue = c => { const [, a, b] = lab(c); return { h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, c: Math.hypot(a, b) } }
const SIDES = { auto: [0, 1], light: [0], dark: [1] }, on = (t, k, i) => { const v = [t[k] ?? BROWSER[k]].flat(); return rgb(v[i] ?? v[0]) }
const NOT_YET = .78   // how much ink a light sentence keeps

// Refuses a taste that would change what the page says. Never judges whether it is pretty.
export function checkTaste(own) {
  if (!own || typeof own !== 'object' || Array.isArray(own)) return ['taste.json holds one object, such as { "font": "Georgia, serif" }.']
  const out = [], t = { ...DEFAULT, ...own }
  for (const k of Object.keys(own)) if (!(k in DEFAULT)) out.push(`"${k}" is not a matter of taste here. You can choose: ${Object.keys(DEFAULT).join(', ')}.`)
  for (const [k, l] of Object.entries(CHOICE)) if (!l.includes(t[k])) out.push(`"${k}" is one of: ${l.join(', ')}.`)
  for (const [k, [a, b]] of Object.entries(RANGE)) if (typeof t[k] !== 'number' || !(t[k] >= a && t[k] <= b)) out.push(`"${k}" is a number from ${a} to ${b}.${k === 'light' || k === 'bold' ? ' Closer together, people cannot tell what works from what does not.' : ''}`)
  if (typeof t.font !== 'string' || !names(t.font).length || !names(t.font).every(n => /^[\p{L}\p{N} _.-]+$/u.test(n))) out.push('"font" is one or more font names with commas between them.')
  if (!Array.isArray(t.fontFiles)) out.push('"fontFiles" is a list, such as [{ "file": "My.woff2", "weight": "200 900" }].')
  else if (t.fontFiles.length) {
    const good = t.fontFiles.filter(f => { const ok = f && typeof f.file === 'string' && FONT[extname(f.file).toLowerCase()] && /^\d{3}( \d{3})?$/.test(f.weight ?? ''); if (!ok) out.push(`"fontFiles": each needs a "file" (${Object.keys(FONT).join(', ')}) and a "weight", such as "400" or "200 900".`); return ok })
    if (GENERIC.includes(names(String(t.font))[0])) out.push('"fontFiles" needs "font" to start with the name of that font.')
    if (good.length && !good.some(f => !f.italic && parseInt(f.weight) <= 400)) out.push('"fontFiles" has no upright file of weight 400 or less, so a light sentence would look bold.')
  }
  for (const [k, only] of Object.entries(WILD)) for (const f of list(t[k])) if (typeof f !== 'string' || !(only ?? Object.keys(TYPE)).includes(extname(f).toLowerCase())) out.push(`"${k}" names files that end in ${(only ?? Object.keys(TYPE)).join(', ')}.`)
  if (t.key !== null && !(Array.isArray(t.key) && t.key.length === 2 && t.key.every(x => typeof x === 'string' && x.trim() && x.length <= 60))) out.push('"key" is two short lines: what works, and what does not yet.')
  else if (t.key && !wild(t)) out.push('"key" explains a look of your own, so it needs a "style" or a "script".')
  const wrong = ['paper', 'ink', 'stop', 'care'].filter(k => !(t[k] === null && k in BROWSER) && !isColour(t[k]))
  for (const k of wrong) out.push(`"${k}" is a colour such as "#1a1a1a", or two: ["on a light page", "on a dark page"].`)
  if (wrong.length || !SIDES[t.mode]) return out
  for (const i of SIDES[t.mode]) {
    const [paper, ink, stop, care] = ['paper', 'ink', 'stop', 'care'].map(k => on(t, k, i)), faint = mix(ink, paper, NOT_YET), page = `On the ${i ? 'dark' : 'light'} page, `, say = x => out.push(page + x)
    if (contrast(faint, paper) < 4.5) say('light sentences are too faint to read. Move "ink" and "paper" further apart.')
    for (const [k, c, what, ok] of [['stop', stop, 'red', h => h >= 345 || h <= 45], ['care', care, 'amber', h => h >= 50 && h <= 110]]) {
      const { h, c: strong } = hue(c)
      if (strong < .07 || !ok(h)) say(`"${k}" is not a shade of ${what}. Choose any ${what}, so it means the same to everyone.`)
      if (contrast(c, paper) < 4.5) say(`"${k}" is too faint to read on "paper".`)
      if (Math.min(apart(c, ink), apart(c, faint)) < .12) say(`"${k}" looks too much like ordinary text. Make it stronger, or change "ink".`)
    }
    if (apart(stop, care) < .08) say('"stop" and "care" look too much alike.')
  }
  const one = [t.paper].flat(); if (t.mode === 'auto' && one[0] && one.length === 1 && out.some(x => x.startsWith('On the '))) out.push(`"paper" is one colour for both pages. If the page is always the same, add "mode": "${lum(rgb(one[0])) < .18 ? 'dark' : 'light'}".`)
  return out
}

const names = s => s.split(',').map(x => x.trim().replace(/^(["'])(.*)\1$/, '$2').trim()).filter(Boolean)
// In a wild taste anything may move behind the text. A veil of paper lies between, just thick enough to read on. Their own style may take it away.
const wild = t => !!(t.style || list(t.script).length), behind = (t, i, veil) => wild(t) ? [[0, 0, 0], [255, 255, 255]].map(x => mix(on(t, 'paper', i), x, veil)) : [on(t, 'paper', i)]
const veilOf = t => { let v = .5; while (v < 1 && SIDES[t.mode].some(i => behind(t, i, v).some(b => contrast(mix(on(t, 'ink', i), b, NOT_YET), b) < 4.5 || ['stop', 'care'].some(k => contrast(on(t, k, i), b) < 3)))) v += .02; return Math.min(1, +v.toFixed(2)) }
// The notice and the key are quiet, but no taste makes them quieter than they are by default.
const quiet = (t, from, least) => { let p = from; const v = veilOf(t); while (p < 1 && SIDES[t.mode].some(i => behind(t, i, v).some(b => contrast(mix(on(t, 'ink', i), b, p), b) < least))) p += .02; return Math.min(1, +p.toFixed(2)) }

// Taste as CSS variables. paragraph.mjs holds the only stylesheet that reads them.
export function tasteStyle(own = {}) {
  const t = { ...DEFAULT, ...own }, two = v => { const [a, b = a] = [v].flat(); return `light-dark(${a},${b})` }
  // A page inside another page takes its colours from there, unless someone chose their own.
  const inherit = t.paper === null && t.ink === null, paper = t.paper !== null ? two(t.paper) : inherit ? 'var(--background,Canvas)' : 'Canvas', ink = t.ink !== null ? two(t.ink) : inherit ? 'var(--foreground,CanvasText)' : 'CanvasText'
  const family = [...new Set([...names(t.font), 'system-ui', 'sans-serif'])].map(n => GENERIC.includes(n) ? n : `"${n}"`).join(',')
  const faces = t.fontFiles.map(f => `@font-face{font-family:"${names(t.font)[0]}";font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'};src:url(data:font/${extname(f.file).slice(1).toLowerCase()};base64,${readFileSync(f.file).toString('base64')}) format("${FONT[extname(f.file).toLowerCase()]}")}\n`).join('')
  return `${faces}:root{color-scheme:${t.mode === 'auto' ? 'light dark' : t.mode};--paper:${paper};--ink:${ink};--stop:${two(t.stop)};--care:${two(t.care)};--font:${family};--light:${t.light};--bold:${t.bold};--not-yet:${NOT_YET * 100}%;--size:${t.size};--line:${t.line};--width:${t.width}rem;--tracking:${t.tracking}em;--note:${quiet(t, .38, 2.6)};--key:${quiet(t, .52, 3.9)};--veil:${veilOf(t) * 100}%}${t.motion === 'none' ? '\n*{transition:none!important}' : ''}`
}

// The person's own files, as they go into the page. Styles may point at pictures and fonts next to them.
const data = f => `data:${TYPE[extname(f).toLowerCase()]};base64,${readFileSync(f).toString('base64')}`
export function wildFiles(t = {}) {
  const css = t.style && readFileSync(t.style, 'utf8').replace(/url\(\s*(["']?)(?!data:|#|https?:)([^"')]+)\1\s*\)/gi, (_, q, f) => `url("${data(inside(dirname(t.style), f.trim()))}")`)
  return { style: css || '', script: list(t.script).map(data), key: t.key ?? null, files: Object.fromEntries(list(t.files).map(f => [basename(f), data(f)])) }
}
// A taste can come from someone else. It may only take files from its own folder, so that nothing private ends up in a page.
function inside(dir, f) {
  const at = resolve(dir, f); if (!existsSync(at)) throw new Error(`there is no file ${at}.`)
  if (!realpathSync(at).startsWith(realpathSync(dir) + sep)) throw new Error(`${f} is outside the folder of the taste. Copy it there.`)
  if (!TYPE[extname(at).toLowerCase()] && extname(at).toLowerCase() !== '.css') throw new Error(`${f} is not a kind of file a page can hold.`)
  return at
}

// Reads the tastes that apply, the widest first. Throws one readable message if they do not hold together.
export function openTaste(storyFile, chosen, house = HOUSE) {
  const project = chosen ?? join(dirname(storyFile), 'taste.json'), files = [house, project].filter(f => f === chosen || existsSync(f)); let t = {}
  for (const f of files) {
    let own; try { own = JSON.parse(readFileSync(f, 'utf8')) } catch (e) { throw new Error(`${f}: ${e.code === 'ENOENT' ? 'there is no such file.' : `this is not valid JSON. ${e.message}`}`) }
    // Font files belong to the font they came with.
    const next = { ...t, ...(own?.font && !own.fontFiles && { fontFiles: [] }), ...own }, bad = checkTaste(own && typeof own === 'object' && !Array.isArray(own) ? next : own)
    const find = x => { try { return inside(dirname(f), x) } catch (e) { bad.push(e.message); return x } }
    if (!bad.length) {
      if (own.fontFiles) next.fontFiles = own.fontFiles.map(x => ({ ...x, file: find(x.file) }))
      for (const k of Object.keys(WILD)) if (own[k]) next[k] = k === 'style' ? find([own[k]].flat()[0]) : list(own[k]).map(find)
      if (!bad.length && own.fontFiles) for (const x of next.fontFiles) if (!['wOF2', 'wOFF', 'OTTO', 'true', '\0\x01\0\0'].includes(readFileSync(x.file).subarray(0, 4).toString('latin1'))) bad.push(`${x.file} is not a font.`)
      if (!bad.length && own.style) try { wildFiles({ style: next.style }) } catch (e) { bad.push(e.message) }
    }
    if (bad.length) throw new Error(bad.map(x => `${f}: ${x}`).join('\n'))
    t = next
  }
  return t
}
