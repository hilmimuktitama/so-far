import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { page } from '../skills/already/scripts/paragraph.mjs'
import { checkTaste, openTaste, tasteStyle, DEFAULT } from '../skills/already/scripts/taste.mjs'

const c = t => checkTaste(t).join('\n'), root = join(import.meta.dirname, '..'), story = { title: 't', sentences: [], aside: {} }, L = [{ key: 'G', title: 'g', text: '', url: 'u', history: [['2026-01-01', 'todo']] }]
const temp = t => { const d = realpathSync(mkdtempSync(join(tmpdir(), 'taste-'))); t.after(() => rmSync(d, { recursive: true })); return (name, x) => { const f = join(d, name); if (x !== undefined) writeFileSync(f, typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x)); return f } }

test('the default and every example taste hold together', () => { assert.equal(c({}), ''); assert.equal(c(DEFAULT), ''); for (const f of ['book', 'terminal', 'orbit/taste', 'kana/taste', 'loud/taste']) assert.doesNotThrow(() => openTaste('nowhere/story.json', `${root}/examples/tastes/${f}.json`)) })
test('no taste can blur what works and what does not', () => {
  for (const t of [{ bold: 500 }, { light: 500 }, { light: null }, { bold: '700' }, { bold: NaN }]) assert.ok(c(t).includes('cannot tell what works'), JSON.stringify(t))
  assert.ok(c({ font: 'X', fontFiles: [{ file: 'x.woff2', weight: '700' }] }).includes('would look bold')); assert.equal(c({ font: 'X', fontFiles: [{ file: 'x.woff2', weight: '200 900' }] }), '') })
test('red stays red, amber stays amber, and both can be told from the text', () => {
  assert.ok(c({ stop: '#1b8a3a' }).includes('not a shade of red')); assert.ok(c({ care: '#c62828' }).includes('not a shade of amber')); assert.ok(c({ stop: '#6b6060' }).includes('not a shade of red'))
  assert.ok(c({ ink: '#8a1010', mode: 'light' }).includes('too much like ordinary text')); assert.equal(c({ stop: ['#b3261e', '#ff7f70'] }), '') })
test('text can be read on every page the reader can get', () => {
  assert.ok(c({ ink: '#777777', mode: 'light' }).includes('too faint')); assert.ok(c({ paper: '#111', ink: '#eee' }).includes('add "mode": "dark"')); assert.equal(c({ paper: '#111', ink: '#eee', mode: 'dark' }), '')
  const note = t => +/--note:([\d.]+)/.exec(tasteStyle(t))[1]; assert.equal(note({}), .38); assert.ok(note({ mode: 'light', paper: '#fbf6ea', ink: '#33302a' }) > .38) })
test('what is not taste cannot be set, and nothing breaks out of the stylesheet', () => {
  for (const k of ['notice', 'css', 'stage', 'colour']) assert.ok(c({ [k]: 'x' }).includes(`"${k}" is not a matter of taste`))
  for (const font of ['</style><script>', 'a;b', 'a}b', 'url(x)', '', ' , ', 7, null]) assert.ok(c({ font }).includes('font names'), String(font))
  for (const paper of ['red', '#ffff', 'url(x)', [], ['#fff', '#000', '#111'], 5]) assert.ok(c({ paper }).includes('is a colour such as')); for (const t of [[], null, 'x', 3]) assert.ok(c(t).includes('holds one object')) })
test('the page keeps the notice, the key and the layers in any taste, and motion can be off', () => {
  const plain = page(story, L, '2026-01-01'), own = page(story, L, '2026-01-01', { font: "'Press Start 2P', serif", motion: 'none' }), body = h => h.slice(h.indexOf('<body'), h.indexOf('<script>'))
  assert.equal(body(plain), body(own)); assert.ok(own.includes('--font:"Press Start 2P",serif,system-ui,sans-serif')); assert.ok(own.includes('CALM=false') && plain.includes('CALM=true'))
  const style = plain.slice(plain.indexOf('<style>'), plain.indexOf('</style>')), set = new Set([...style.matchAll(/(--[\w-]+):/g)].map(m => m[1])); for (const [, v] of style.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(set.has(v), v) })
test('a project’s taste wins over the taste of the fork, field by field', t => {
  const f = temp(t), house = f('house.json', { font: 'House', fontFiles: [{ file: 'h.woff2', weight: '200 900' }], width: 44 }), s = f('story.json'); f('h.woff2', 'wOF2....')
  const both = openTaste(s, undefined, house); assert.equal(both.width, 44); assert.equal(both.fontFiles[0].file, f('h.woff2')); assert.ok(tasteStyle(both).includes('@font-face{font-family:"House"'))
  f('taste.json', { font: 'Georgia' }); const own = openTaste(s, undefined, house); assert.deepEqual([own.font, own.width, own.fontFiles], ['Georgia', 44, []]); assert.deepEqual(openTaste(f('x/story.json'), undefined, f('none.json')), {}) })
test('a taste that cannot be read says which file and why', t => {
  const f = temp(t), no = x => { try { openTaste('x/story.json', x, 'none') } catch (e) { return e.message } return '' }
  assert.ok(no(f('a.json', '{ font: 1 }')).includes('a.json: this is not valid JSON')); assert.ok(no(f('gone.json')).includes('no such file')); assert.ok(no(f('n.json', 'null')).includes('holds one object'))
  assert.ok(no(f('b.json', { font: 'X', fontFiles: [{ file: 'no.woff2', weight: '400' }] })).includes('there is no file')); f('fake.woff2', 'secret'); assert.ok(no(f('d.json', { font: 'X', fontFiles: [{ file: 'fake.woff2', weight: '400' }] })).includes('is not a font')) })
test('the command stops on a bad taste, and the skill works when it is copied or linked', t => {
  const f = temp(t), args = ['checkout/tickets.json', 'checkout/story.json'].map(x => join(root, 'examples', x)), run = (dir, ...more) => spawnSync(process.execPath, [join(dir, 'scripts/paragraph.mjs'), ...args, ...more], { encoding: 'utf8' })
  const bad = run(join(root, 'skills/already'), f('bad.html'), f('bad.json', { bold: 400 })); assert.equal(bad.status, 1); assert.ok(bad.stderr.includes('"bold" is a number')); assert.ok(!existsSync(f('bad.html')))
  symlinkSync(join(root, 'skills/already'), f('linked')); assert.equal(run(f('linked'), f('linked.html')).status, 0); assert.ok(existsSync(f('linked.html')))
  assert.ok(execFileSync(process.execPath, [join(f('linked'), 'scripts/lens.mjs'), 'check', ...args], { encoding: 'utf8' }).startsWith('Fine.'))
  cpSync(join(root, 'skills/already'), f('copy'), { recursive: true }); writeFileSync(join(f('copy'), 'taste.json'), '{"width":44}'); run(f('copy'), f('copy.html')); assert.ok(readFileSync(f('copy.html'), 'utf8').includes('--width:44rem')) })
test('a wild taste may change everything, inside a sealed frame with the plain page one touch away', t => {
  const f = temp(t), s = f('story.json'); f('a.js', 'already.on("open", f)'); f('b.js', '</script><b>'); f('p.png', 'png'); f('s.css', 'main{background:url(p.png)}</style><b>x')
  f('taste.json', { mode: 'light', script: ['a.js', 'b.js'], style: 's.css', files: 'p.png', key: ['Yes.', 'No.'] })
  const link = { ...L[0], url: 'https://x.example/G' }, bad = { ...L[0], key: 'J', url: 'javascript:alert(1)' }, h = page({ ...story, title: '</title><b>' }, [link, bad], '2026-01-01', openTaste(s, undefined, 'none')), outer = h.slice(0, h.indexOf('<script>')), get = (n, next) => JSON.parse(h.slice(h.indexOf(`${n}=`) + n.length + 1, h.lastIndexOf(`,${next}=`)))
  assert.equal(h.split('</script>').length, 2); assert.ok(outer.includes('AI can make mistakes.') && outer.includes('<button') && !outer.includes('<b>')); assert.ok(h.includes("setAttribute('sandbox', 'allow-scripts')") && !h.includes('allow-same-origin') && !h.includes('allow-popups'))
  const plain = get('PLAIN', 'WILD'), [before, after] = get('WILD', 'MARKS'); assert.equal(plain, page({ ...story, title: '</title><b>' }, [link, bad], '2026-01-01', { mode: 'light' }).replace(/--(note|key|veil):[^;}]+/g, m => plain.match(new RegExp(m.split(':')[0] + ':[^;}]+'))[0]))
  assert.ok(plain.includes('<!--before-->') && plain.includes('<!--after-->') && !plain.includes('already.on("open"')); assert.ok(before.includes(`url("data:image/png;base64,${Buffer.from('png').toString('base64')}")`)); assert.equal(before.split('</style>').length, 2); assert.equal(after.split('<script').length, 3)
  assert.ok(h.includes('LINKS=["https://x.example/G"];')) })
test('no page can reach the network, wild or not', () => { const h = page(story, L, '2026-01-01'); assert.ok(/Content-Security-Policy" content="default-src 'none'/.test(h)); assert.ok(/frame-src 'none'"/.test(h)); assert.ok(!/https?:|\*;/.test(/Content-Security-Policy" content="([^"]+)"/.exec(h)[1])); assert.ok(!h.includes('PLAIN=')) })
test('a taste cannot take files from outside its folder, or files a page cannot hold', t => {
  const f = temp(t), no = x => { try { openTaste('x/story.json', f('t.json', x), 'none') } catch (e) { return e.message } return '' }
  f('key.json', '{}'); execFileSync('mkdir', [f('in')]); symlinkSync(f('key.json'), f('in/link.json')); f('in/up.css', 'a{background:url(../key.json)}'); f('up.css', 'a{background:url(gone.png)}')
  const inner = x => { try { openTaste('x/story.json', f('in/t.json', x), 'none') } catch (e) { return e.message } return '' }
  for (const x of [{ files: '../key.json' }, { files: 'link.json' }, { style: 'up.css' }]) assert.ok(inner(x).includes('outside the folder'), JSON.stringify(x))
  assert.ok(no({ script: 'x.exe' }).includes('files that end in .js')); assert.ok(no({ files: '.env' }).includes('files that end in')); assert.ok(no({ script: 'gone.js' }).includes('no file')); assert.ok(no({ style: 'up.css' }).includes('no file')) })
test('a project can turn off the wild taste of the fork', t => { const f = temp(t); f('a.js', ''); const house = f('house.json', { script: 'a.js', width: 44 }); f('taste.json', { script: null }); assert.deepEqual([openTaste(f('story.json'), undefined, house).script, openTaste('x/story.json', undefined, house).script], [null, [f('a.js')]]) })
test('text stays readable over any background', () => { const v = t => +/--veil:([\d.]+)%/.exec(tasteStyle(t))[1]; assert.ok(v({ script: 'x.js' }) >= 70); assert.ok(v({ script: 'x.js', mode: 'dark', paper: '#000', ink: '#fff' }) < v({ script: 'x.js', mode: 'dark', paper: '#1d1a16', ink: '#d8cfc0' })) })
test('a look of its own can explain itself, a plain page cannot', () => { const key = ['English works.', '日本語 does not yet.']; assert.equal(c({ key, style: 'x.css' }), ''); assert.ok(c({ key }).includes('a look of your own')); for (const k of [['a'], 'a', ['a', ''], ['a', 'b'.repeat(61)]]) assert.ok(c({ key: k, style: 'x.css' }).includes('two short lines')) })
test('a taste gets every step of progress, and counting tickets adds no days to the history', async () => {
  const { data } = await import('../skills/already/scripts/paragraph.mjs'), k = (key, ...h) => ({ key, title: key, text: '', url: 'u', history: h }), S = { title: 't', sentences: [{ text: 'a', because: [{ text: 'r', counts: 'c', makes: ['A', 'B', 'C'] }] }] }
  const T = [k('A', ['2026-01-01', 'todo'], ['2026-01-02', 'done']), k('B', ['2026-01-01', 'todo'], ['2026-01-03', 'done']), k('C', ['2026-01-01', 'todo'])], f = data(S, T, '2026-01-09').frames
  assert.deepEqual(f.map(x => [x.d, x.s[0].level, x.s[0].r[0].done, x.s[0].r[0].of]), [['2026-01-01', 0, 0, 3], ['2026-01-02', 2, 1, 3], ['2026-01-09', 2, 2, 3]]) })
