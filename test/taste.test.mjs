import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { page } from '../skills/so-far/scripts/paragraph.mjs'
import { page as fullStoryPage } from '../skills/so-far/scripts/full-story.mjs'
import { checkTaste, openTaste, plainTaste, tasteStyle, wildFiles, DEFAULT } from '../skills/so-far/scripts/taste.mjs'

const c = t => checkTaste(t).join('\n'),
  root = join(import.meta.dirname, '..'),
  story = { title: 't', sentences: [], aside: {} },
  L = [{ key: 'G', title: 'g', text: '', url: 'u', history: [['2026-01-01', 'todo']] }]
const temp = t => {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'taste-')))
  t.after(() => rmSync(d, { recursive: true }))
  return (name, x) => {
    const f = join(d, name)
    if (x !== undefined) writeFileSync(f, typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x))
    return f
  }
}

test('the default and every example taste hold together', () => {
  assert.equal(c({}), '')
  assert.equal(c(DEFAULT), '')
  for (const f of [
    'book',
    'terminal',
    'signs',
    'orbit/taste',
    'kana/taste',
    'loud/taste',
    'islands/taste',
    'worlds/balloons',
    'worlds/city'
  ])
    assert.doesNotThrow(() => openTaste('nowhere/story.json', `${root}/examples/tastes/${f}.json`))
})
test('no taste can blur what works and what does not', () => {
  for (const t of [{ bold: 500 }, { light: 500 }, { light: null }, { bold: '700' }, { bold: NaN }])
    assert.ok(c(t).includes('cannot tell what works'), JSON.stringify(t))
  assert.ok(c({ font: 'X', fontFiles: [{ file: 'x.woff2', weight: '700' }] }).includes('would look bold'))
  assert.equal(c({ font: 'X', fontFiles: [{ file: 'x.woff2', weight: '200 900' }] }), '')
})
test('red stays red, amber stays amber, and both can be told from the text', () => {
  assert.ok(c({ stop: '#1b8a3a' }).includes('not a shade of red'))
  assert.ok(c({ care: '#c62828' }).includes('not a shade of amber'))
  assert.ok(c({ stop: '#6b6060' }).includes('not a shade of red'))
  assert.ok(c({ ink: '#8a1010', mode: 'light' }).includes('too much like ordinary text'))
  assert.equal(c({ stop: ['#b3261e', '#ff7f70'] }), '')
})
test('text can be read on every page the reader can get', () => {
  assert.ok(c({ ink: '#777777', mode: 'light' }).includes('too faint'))
  assert.ok(c({ paper: '#111', ink: '#eee' }).includes('add "mode": "dark"'))
  assert.equal(c({ paper: '#111', ink: '#eee', mode: 'dark' }), '')
  const note = t => +/--note:([\d.]+)/.exec(tasteStyle(t))[1]
  assert.equal(note({}), 0.38)
  assert.ok(note({ mode: 'light', paper: '#fbf6ea', ink: '#33302a' }) > 0.38)
})
test('what is not taste cannot be set, and nothing breaks out of the stylesheet', () => {
  for (const k of ['notice', 'css', 'stage', 'colour'])
    assert.ok(c({ [k]: 'x' }).includes(`"${k}" is not a matter of taste`))
  for (const font of ['</style><script>', 'a;b', 'a}b', 'url(x)', '', ' , ', 7, null])
    assert.ok(c({ font }).includes('font names'), String(font))
  for (const paper of ['red', '#ffff', 'url(x)', [], ['#fff', '#000', '#111'], 5])
    assert.ok(c({ paper }).includes('is a colour such as'))
  for (const t of [[], null, 'x', 3]) assert.ok(c(t).includes('holds one object'))
})
test('the page keeps the notice, the key and the layers in any taste, and motion can be off', () => {
  const plain = page(story, L, '2026-01-01'),
    own = page(story, L, '2026-01-01', { font: "'Press Start 2P', serif", motion: 'none' }),
    body = h => h.slice(h.indexOf('<body'), h.indexOf('<script>'))
  assert.equal(body(plain), body(own))
  assert.ok(own.includes('--font:"Press Start 2P",serif,system-ui,sans-serif'))
  assert.ok(own.includes('CALM=false') && plain.includes('CALM=true'))
  const style = plain.slice(plain.indexOf('<style>'), plain.indexOf('</style>')),
    set = new Set([...style.matchAll(/(--[\w-]+):/g)].map(m => m[1]))
  for (const [, v] of style.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(set.has(v), v)
})
test('a project’s taste wins over the taste of the fork, field by field', t => {
  const f = temp(t),
    house = f('house.json', { font: 'House', fontFiles: [{ file: 'h.woff2', weight: '200 900' }], width: 44 }),
    s = f('story.json')
  f('h.woff2', 'wOF2....')
  const both = openTaste(s, undefined, house)
  assert.equal(both.width, 44)
  assert.equal(both.fontFiles[0].file, f('h.woff2'))
  assert.ok(tasteStyle(both).includes('@font-face{font-family:"House"'))
  f('taste.json', { font: 'Georgia' })
  const own = openTaste(s, undefined, house)
  assert.deepEqual([own.font, own.width, own.fontFiles], ['Georgia', 44, []])
  assert.deepEqual(openTaste(f('x/story.json'), undefined, f('none.json')), {})
})
test('a taste that cannot be read says which file and why', t => {
  const f = temp(t),
    no = x => {
      try {
        openTaste('x/story.json', x, 'none')
      } catch (e) {
        return e.message
      }
      return ''
    }
  assert.ok(no(f('a.json', '{ font: 1 }')).includes('a.json: this is not valid JSON'))
  assert.ok(no(f('gone.json')).includes('no such file'))
  assert.ok(no(f('n.json', 'null')).includes('holds one object'))
  assert.ok(
    no(f('b.json', { font: 'X', fontFiles: [{ file: 'no.woff2', weight: '400' }] })).includes('there is no file')
  )
  f('fake.woff2', 'secret')
  assert.ok(
    no(f('d.json', { font: 'X', fontFiles: [{ file: 'fake.woff2', weight: '400' }] })).includes('is not a font')
  )
})
test('the command stops on a bad taste, and the skill works when it is copied or linked', t => {
  const f = temp(t),
    args = ['checkout/tickets.json', 'checkout/story.json'].map(x => join(root, 'examples', x)),
    run = (dir, ...more) =>
      spawnSync(process.execPath, [join(dir, 'scripts/paragraph.mjs'), ...args, ...more], { encoding: 'utf8' })
  const bad = run(join(root, 'skills/so-far'), f('bad.html'), f('bad.json', { bold: 400 }))
  assert.equal(bad.status, 1)
  assert.ok(bad.stderr.includes('"bold" is a number'))
  assert.ok(!existsSync(f('bad.html')))
  symlinkSync(join(root, 'skills/so-far'), f('linked'))
  assert.equal(run(f('linked'), f('linked.html')).status, 0)
  assert.ok(existsSync(f('linked.html')))
  assert.ok(
    execFileSync(process.execPath, [join(f('linked'), 'scripts/lens.mjs'), 'check', ...args], {
      encoding: 'utf8'
    }).startsWith('Fine.')
  )
  cpSync(join(root, 'skills/so-far'), f('copy'), { recursive: true })
  writeFileSync(join(f('copy'), 'taste.json'), '{"width":44}')
  run(f('copy'), f('copy.html'))
  assert.ok(readFileSync(f('copy.html'), 'utf8').includes('--width:44rem'))
})
test('a wild taste may change everything, inside a sealed frame with the plain page one touch away', t => {
  const f = temp(t),
    s = f('story.json')
  f('a.js', 'sofar.on("open", f)')
  f('b.js', '</script><b>')
  f('p.png', 'png')
  f('s.css', 'main{background:url(p.png)}</style><b>x')
  f('taste.json', { mode: 'light', script: ['a.js', 'b.js'], style: 's.css', files: 'p.png' })
  const link = { ...L[0], url: 'https://x.example/G' },
    bad = { ...L[0], key: 'J', url: 'javascript:alert(1)' },
    h = page({ ...story, title: '</title><b>' }, [link, bad], '2026-01-01', openTaste(s, undefined, 'none')),
    outer = h.slice(0, h.indexOf('<script>')),
    get = (n, next) => JSON.parse(h.slice(h.indexOf(`${n}=`) + n.length + 1, h.lastIndexOf(`,${next}=`)))
  assert.equal(h.split('</script>').length, 2)
  assert.ok(outer.includes('AI can make mistakes.') && outer.includes('<button') && !outer.includes('<b>'))
  assert.ok(/MAY=\["allow-scripts /.test(h) && !/allow-same-origin|allow-popups|allow-top-navigation/.test(h))
  const plain = get('PLAIN', 'WILD'),
    [before, after] = get('WILD', 'MARKS')
  assert.equal(
    plain,
    page({ ...story, title: '</title><b>' }, [link, bad], '2026-01-01', { mode: 'light' }).replace(
      /--(note|key|veil):[^;}]+/g,
      m => plain.match(new RegExp(m.split(':')[0] + ':[^;}]+'))[0]
    )
  )
  assert.ok(plain.includes('<!--before-->') && plain.includes('<!--after-->') && !plain.includes('sofar.on("open"'))
  assert.ok(before.includes(`url("data:image/png;base64,${Buffer.from('png').toString('base64')}")`))
  assert.equal(before.split('</style>').length, 2)
  assert.equal(after.split('<script').length, 3)
  assert.ok(h.includes('LINKS=["https://x.example/G"];'))
})
test('a plain page cannot reach the network', () => {
  const h = page(story, L, '2026-01-01')
  assert.ok(/Content-Security-Policy" content="default-src 'none'/.test(h))
  assert.ok(/frame-src 'none'; form-action 'none'"/.test(h))
  assert.ok(!/https?:|\*;/.test(/Content-Security-Policy" content="([^"]+)"/.exec(h)[1]))
  assert.ok(!h.includes('PLAIN='))
})
test('a taste cannot take files from outside its folder, or hidden ones', t => {
  const f = temp(t),
    no = x => {
      try {
        openTaste('x/story.json', f('t.json', x), 'none')
      } catch (e) {
        return e.message
      }
      return ''
    }
  f('key.json', '{}')
  execFileSync('mkdir', [f('in')])
  symlinkSync(f('key.json'), f('in/link.json'))
  f('in/up.css', 'a{background:url(../key.json)}')
  f('up.css', 'a{background:url(gone.png)}')
  const inner = x => {
    try {
      openTaste('x/story.json', f('in/t.json', x), 'none')
    } catch (e) {
      return e.message
    }
    return ''
  }
  for (const x of [{ files: '../key.json' }, { files: 'link.json' }, { style: 'up.css' }])
    assert.ok(inner(x).includes('outside the folder'), JSON.stringify(x))
  assert.ok(no({ script: 'x.exe' }).includes('files that end in .js'))
  f('.env', 'x')
  assert.ok(no({ files: '.env' }).includes('hidden file'))
  assert.ok(no({ script: 'gone.js' }).includes('no file'))
  assert.ok(no({ style: 'up.css' }).includes('no file'))
})
test('a project can turn off the wild taste of the fork', t => {
  const f = temp(t)
  f('a.js', '')
  const house = f('house.json', { script: 'a.js', width: 44 })
  f('taste.json', { script: null })
  assert.deepEqual(
    [openTaste(f('story.json'), undefined, house).script, openTaste('x/story.json', undefined, house).script],
    [null, [f('a.js')]]
  )
})
test('text stays readable over any background', () => {
  const v = t => +/--veil:([\d.]+)%/.exec(tasteStyle(t))[1]
  assert.ok(v({ script: 'x.js' }) >= 70)
  assert.ok(
    v({ script: 'x.js', mode: 'dark', paper: '#000', ink: '#fff' }) <
      v({ script: 'x.js', mode: 'dark', paper: '#1d1a16', ink: '#d8cfc0' })
  )
})
test('any state can have any look, and it replaces ours', t => {
  const css = x => wildFiles({ looks: x }).style.join(''),
    l = {
      stop: '✋',
      care: { css: 'text-decoration:underline wavy' },
      gap: { after: '"</style>\\' },
      works: { say: 'Yes.' }
    }
  assert.equal(c({ looks: l }), '')
  assert.ok(
    css(l).includes('--stop:currentColor') && css(l).includes('--care:currentColor') && !css(l).includes('.ask.on')
  )
  assert.ok(css(l).includes('[data-is~="stop"]{--before-stop:"✋\u00a0";}'))
  assert.ok(css(l).includes('"\\22 \\3c /style>\\5c "'))
  assert.equal(css({ works: { say: 'Yes.' } }), '')
  assert.ok(page(story, L, '2026-01-01', { looks: { stop: { say: 'x' } } }).includes('PLAIN='))
  assert.deepEqual(wildFiles({ looks: l }).looks.works, { say: 'Yes.', own: false, means: 'is in place.' })
  assert.ok(c({ looks: { red: '✋' } }).includes('there is no state "red"'))
  for (const bad of [{ stop: 3 }, { stop: {} }, { stop: null }, { stop: { colour: 'x' } }])
    assert.ok(c({ looks: bad }).includes('write a sign'))
  assert.ok(c({ looks: ['x'] }).includes('gives a state a look'))
  const f = temp(t)
  f('i.png', 'png')
  f('taste.json', { looks: { stop: { css: 'background:url(i.png)' } } })
  assert.ok(openTaste(f('story.json'), undefined, 'none').looks.stop.css.includes('data:image/png'))
  f('taste.json', { looks: { stop: { css: 'background:url(../x.png)' } } })
  assert.throws(() => openTaste(f('story.json'), undefined, 'none'))
})
test('a taste gets every step of progress, and counting tickets adds no days to the history', async () => {
  const { data } = await import('../skills/so-far/scripts/paragraph.mjs'),
    k = (key, ...h) => ({ key, title: key, text: '', url: 'u', history: h }),
    S = { title: 't', sentences: [{ text: 'a', because: [{ text: 'r', counts: 'c', makes: ['A', 'B', 'C'] }] }] }
  const T = [
      k('A', ['2026-01-01', 'todo'], ['2026-01-02', 'done']),
      k('B', ['2026-01-01', 'todo'], ['2026-01-03', 'done']),
      k('C', ['2026-01-01', 'todo'])
    ],
    f = data(S, T, '2026-01-09').frames
  assert.deepEqual(
    f.map(x => [x.d, x.s[0].level, x.s[0].r[0].done, x.s[0].r[0].of]),
    [
      ['2026-01-01', 0, 0, 3],
      ['2026-01-02', 2, 1, 3],
      ['2026-01-09', 2, 2, 3]
    ]
  )
})

test('a wild taste works like an ordinary folder: modules, libraries, folders, any kind of file', t => {
  const f = temp(t),
    text = u => Buffer.from(u.split(',')[1], 'base64').toString()
  execFileSync('mkdir', ['-p', f('src'), f('lib/more'), f('art/deep')])
  f(
    'src/main.mjs',
    "import a from './a.js'; import { x } from 'big'; import 'big/more/y.js'; import 'far'; import('./gone.js')"
  )
  f('src/a.js', "import '../src/main.mjs'; export default 1")
  f('lib/big.js', 'export const x = 1')
  f('lib/more/y.js', '')
  f('old.js', 'var a = 1')
  f('art/ship.zzz', '1')
  f('art/deep/b.bin', '2')
  f('art/.secret', '3')
  f('one.css', '@import "two.css"; a{}')
  f('two.css', 'b{background:url(art/ship.zzz)}')
  f('taste.json', {
    style: ['one.css', 'two.css'],
    script: ['old.js', 'src/main.mjs', 'src/a.js'],
    files: ['art', 'old.js'],
    imports: { big: 'lib/big.js', 'big/': 'lib', far: 'https://x.example/far.js' }
  })
  const w = wildFiles(openTaste(f('story.json'), undefined, 'none')),
    of = n => Object.entries(w.imports).find(([k]) => k.endsWith('/' + n)),
    main = text(of('main.mjs')[1])
  assert.deepEqual(
    w.script.map(s => Object.keys(s)[0]),
    ['src', 'module', 'module']
  )
  assert.deepEqual(Object.keys(w.files).sort(), ['art/deep/b.bin', 'art/ship.zzz', 'old.js'])
  assert.ok(w.files['art/ship.zzz'].startsWith('data:application/octet-stream'))
  for (const n of ['a.js', 'big.js', 'y.js']) assert.ok(main.includes(`${of(n)[0]}'`), n)
  assert.ok(main.includes("import 'far'") && main.includes("import('./gone.js')"))
  assert.equal(w.imports.far, 'https://x.example/far.js')
  assert.ok(text(of('a.js')[1]).includes(of('main.mjs')[0]))
  assert.equal(w.style.length, 2)
  assert.ok(text(/url\("([^"]+)/.exec(w.style[0])[1]).includes('data:application/octet-stream'))
  f('taste.json', { script: 'src/main.mjs', imports: { big: '../out.js' } })
  f('../out.js')
  assert.throws(() => openTaste(f('story.json'), undefined, 'none'))
})
test('the network is a choice of the taste, and only of a wild one', t => {
  const f = temp(t)
  f('a.js', '')
  const html = n =>
      page(story, L, '2026-01-01', { script: f('a.js'), ...(n !== undefined && { network: n }) }),
    outerCsp = h => /Content-Security-Policy" content="([^"]+)"/.exec(h)[1],
    innerCsp = h => JSON.parse(h.slice(h.indexOf('WILD=') + 5, h.lastIndexOf(',MARKS=')))[2]
  for (const n of [undefined, [], ['https://x.example'], true]) {
    const h = html(n)
    // Outer shell must match the wild ceiling so srcdoc iframes can load data:/blob:/network assets; PLAIN tightens back to POLICY.
    assert.equal(outerCsp(h), innerCsp(h))
    assert.ok(h.includes('default-src \'none\'; script-src \'unsafe-inline\';'))
  }
  const off = innerCsp(html()),
    offEmpty = innerCsp(html([])),
    allow = innerCsp(html(['https://x.example'])),
    all = innerCsp(html(true))
  for (const x of [off, offEmpty]) {
    assert.ok(x.includes("frame-src 'none';") && x.includes("form-action 'none'"))
    assert.ok(!/https?:|\*/.test(x))
  }
  assert.ok(
    allow.includes('frame-src data: blob: https://x.example;') &&
      allow.includes('connect-src data: blob: https://x.example;')
  )
  assert.ok(
    all.includes('frame-src data: blob: *;') &&
      all.includes('connect-src data: blob: *;') &&
      all.includes('form-action *') &&
      !all.includes('form-action  *')
  )
  assert.ok(html(true).includes('allow-popups'))
  assert.ok(/default-src 'none'; script-src 'unsafe-inline';/.test(page(story, L, '2026-01-01', { network: true })))
  for (const bad of ['yes', ['https://x.example; script-src *'], [3]])
    assert.ok(c({ network: bad }).includes('"network" is true'))
})
test('a wild frame has least privilege and no wildcard-all network', () => {
  const h = page(story, L, '2026-01-01', { looks: { stop: 'x' } })
  assert.ok(h.includes('MAY='))
  for (const forbidden of [
    'fullscreen',
    'allow-modals',
    'allow-pointer-lock',
    'allow-downloads',
    'allow-forms',
    'clipboard-read',
    'clipboard-write',
    'bluetooth',
    'usb',
    'serial',
    'hid',
    'local-fonts',
    'web-share'
  ])
    assert.ok(!new RegExp(`(^|[\\s;"]|\\b)${forbidden}(\\b|$)`).test(h.match(/MAY=(\[.*?\]),LINKS=/)[1]))
  const may = JSON.parse(h.match(/MAY=(\[.*?\]),LINKS=/)[1])
  assert.ok(may[0].startsWith('allow-scripts ') && !may[0].includes('allow-same-origin'))
  const allowed = may[1].split('; ').map(x => x.split(' ')[0])
  assert.ok(allowed.includes('autoplay') && allowed.includes('picture-in-picture') && !allowed.includes('fullscreen'))
  for (const bad of [['https://*'], ['http://*'], ['wss://*'], ['ws://*'], ['https://*:'], ['https://*.']])
    assert.ok(c({ network: bad }).includes('"network" is true'))
  for (const ok of [
    ['https://cdn.jsdelivr.net'],
    ['https://*.example.com'],
    ['http://localhost:8080'],
    ['wss://socket.example.com'],
    ['https://127.0.0.1:9000']
  ])
    assert.equal(c({ network: ok }), '')
})
test('boot survives about:srcdoc and closes the offline WebRTC edge', () => {
  const bootOf = network => {
      const h = page(story, L, '2026-01-01', { looks: { stop: 'x' }, network }),
        wild = JSON.parse(h.slice(h.indexOf('WILD=') + 5, h.lastIndexOf(',MARKS='))),
        m = /<script>\(([\s\S]*?)\)\(\{"files":[\s\S]*?\},\/\*saved\*\/null\)<\/script>/.exec(wild[0])
      assert.ok(m, 'boot script is present')
      const el = () => {
          class E {
            get src() {
              return ''
            }
            set src(v) {}
          }
          return E
        },
        [A, B, C] = [el(), el(), el()],
        sandbox = {
          document: {
            baseURI: 'about:srcdoc',
            documentElement: { classList: { add() {} } },
            body: { append() {} },
            createElement: () => ({
              id: '',
              style: {},
              clientWidth: 0,
              clientHeight: 0,
              width: 0,
              height: 0,
              classList: { add() {} },
              setAttribute() {},
              append() {},
              remove() {}
            })
          },
          ResizeObserver: class {
            observe() {}
          },
          XMLHttpRequest: class {
            open() {}
          },
          HTMLImageElement: A,
          HTMLMediaElement: B,
          HTMLSourceElement: C,
          Audio: function Audio() {},
          Worker: function Worker() {},
          fetch: () => {},
          addEventListener() {},
          matchMedia: () => ({ addEventListener() {} }),
          RTCPeerConnection: class {},
          webkitRTCPeerConnection: class {},
          mozRTCPeerConnection: class {}
        }
      sandbox.window = sandbox
      runInNewContext(`(${m[1]})({"files":{},"looks":{},"network":${network ? 'true' : 'false'}},null)`, sandbox)
      return sandbox
    },
    off = bootOf(false)
  assert.equal(typeof off.sofar.url, 'function')
  assert.equal(off.sofar.url('hello'), 'hello')
  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection'])
    assert.equal(typeof off.window[k], 'undefined')
  const on = bootOf(true)
  assert.equal(typeof on.window.RTCPeerConnection, 'function')
  assert.equal(typeof on.window.mozRTCPeerConnection, 'function')
})
test('imports are rewritten only in real code, and missing static imports fail', t => {
  const f = temp(t),
    text = u => Buffer.from(u.split(',')[1], 'base64').toString()
  f(
    'main.mjs',
    `const re = /'/;
const re2 = /"/;
const n = a / b / c;
// import './comment.mjs'
/* from './block.mjs' */
const s = "import './str.mjs'"
const tpl = \`import './tpl.mjs' and \${"'"}\`
import { x } from './helper.mjs'
import('./dynamic.mjs')
`
  )
  f('helper.mjs', 'export const x = 1')
  f('dynamic.mjs', 'export const d = 2')
  f('taste.json', { script: 'main.mjs' })
  const w = wildFiles(openTaste(f('story.json'), undefined, 'none')),
    mainName = w.script[0].module,
    main = text(w.imports[mainName]),
    helperEntry = Object.entries(w.imports).find(([k]) => k.includes('helper.mjs'))
  assert.ok(helperEntry && text(helperEntry[1]).includes('export const x = 1'))
  assert.ok(main.includes(`import { x } from '${helperEntry[0]}'`))
  assert.ok(!main.includes("from './helper.mjs'"))
  assert.ok(main.includes("import './comment.mjs'"))
  assert.ok(main.includes("from './block.mjs'"))
  assert.ok(main.includes("import './str.mjs'"))
  assert.ok(main.includes("import './tpl.mjs'"))
  assert.ok(main.includes("const re = /'/;") && main.includes('const re2 = /"/;'))
  assert.ok(main.includes('const n = a / b / c;'))
  const dynEntry = Object.entries(w.imports).find(([k]) => k.includes('dynamic.mjs'))
  assert.ok(dynEntry && main.includes(`import('${dynEntry[0]}')`))
  f('main.mjs', "import './missing.mjs'")
  assert.throws(() => wildFiles(openTaste(f('story.json'), undefined, 'none')), /there is no file/)
  f('main.mjs', "import('./gone.js')")
  assert.ok(wildFiles(openTaste(f('story.json'), undefined, 'none')).imports[mainName])
})
test('a wild taste may break every rule of a simple one, and the plain page behind it stays clear', t => {
  const f = temp(t)
  f('a.js', '')
  const own = { stop: '#0000ff', bold: 400, size: 9, width: 44 }
  assert.ok(c(own))
  assert.equal(c({ ...own, script: 'a.js' }), '')
  assert.equal(c({ ...own, looks: { stop: '✋' } }), '')
  assert.ok(c({ ...own, script: 'a.js', size: 'big' }).includes('"size" is a number'))
  const clear = plainTaste({ ...own, script: 'a.js' })
  assert.deepEqual([clear.stop, clear.bold, clear.size, clear.width], [undefined, undefined, undefined, 44])
  assert.equal(plainTaste(clear), clear)
  const h = page(story, L, '2026-01-01', { ...own, script: f('a.js') }),
    wild = h.indexOf(',WILD=')
  assert.ok(h.slice(wild).includes('--size:9;'))
  assert.ok(!h.slice(0, wild).includes('--size:9;') && h.slice(0, wild).includes('--width:44rem'))
})

test('house and project wild tastes merge cleanly with separate roots, and JS comments are not rewritten', t => {
  const f = temp(t)
  execFileSync('mkdir', ['-p', f('house/lib'), f('proj')])
  f('house/bg.png', 'png')
  f('house/house.css', 'main{background:url(bg.png)}')
  f('house/lib/util.js', 'export const ok = 1')
  const house = f('house/taste.json', { style: 'house.css', imports: { util: 'lib/util.js' } })
  f('proj/local.js', 'export const y = 2')
  f(
    'proj/app.mjs',
    "// import './local.js'\n/* from './local.js' */\nimport { ok } from 'util'; import { y } from './local.js'; console.log(ok + y)"
  )
  f('proj/taste.json', { script: 'app.mjs' })
  const merged = openTaste(f('proj/story.json'), undefined, house)
  const w = wildFiles(merged)
  assert.equal(w.style.length, 1)
  assert.ok(w.style[0].includes('data:image/png;base64,'))
  const appEntry = Object.entries(w.imports).find(([k]) => k.endsWith('/app.mjs'))
  const appSrc = Buffer.from(appEntry[1].split(',')[1], 'base64').toString()
  assert.ok(appSrc.includes("// import './local.js'"))
  assert.ok(appSrc.includes("/* from './local.js' */"))
  assert.ok(appSrc.includes("from 'so-far/"))
})

test('taste security: JS import scanner handles URLs/templates/regexes, blocks hidden symlinks, prefix ../ escape, circular CSS, and merges imports', t => {
  const f = temp(t)
  execFileSync('mkdir', ['-p', f('house/lib'), f('proj'), f('sec/.secretdir')])
  f('house/lib/ok.js', 'export const ok = 1')
  f('house/secret.js', 'export const leak = 1')
  const house = f('house/taste.json', { imports: { 'hlib/': 'lib/' } })
  f('proj/dep.js', 'export const dep = 2')
  f(
    'proj/app.mjs',
    [
      "const u = 'https://example.com'; import { dep } from './dep.js'",
      "const r = /https:\\/\\//; import { ok } from 'hlib/ok.js'",
      "const tpl = `/* not a comment */ import { x } from './dep.js'`",
      'console.log(u, r, tpl, dep, ok)'
    ].join('\n')
  )
  f('proj/taste.json', { script: 'app.mjs', imports: { extra: 'dep.js' } })
  const merged = openTaste(f('proj/story.json'), undefined, house)
  const w = wildFiles(merged)
  const appSrc = Buffer.from(
    Object.entries(w.imports)
      .find(([k]) => k.endsWith('/app.mjs'))[1]
      .split(',')[1],
    'base64'
  ).toString()
  assert.ok(appSrc.includes("`/* not a comment */ import { x } from './dep.js'`"))
  assert.equal((appSrc.match(/so-far\/\d+\//g) ?? []).length, 2)

  // Prefix ../ sibling escape blocked
  f('proj/escape.mjs', "import { leak } from 'hlib/../secret.js'; console.log(leak)")
  f('proj/bad-esc.json', { script: 'escape.mjs' })
  assert.throws(() => openTaste(f('proj/story.json'), f('proj/bad-esc.json'), house), /outside the folder/)

  // Hidden-file symlink and hidden-dir symlink blocked
  f('sec/.env', 'SECRET=1')
  f('sec/.secretdir/x.js', 'SECRET=2')
  symlinkSync(f('sec/.env'), f('sec/safe.js'))
  symlinkSync(f('sec/.secretdir'), f('sec/pub'))
  assert.throws(() => openTaste('x/story.json', f('sec/t1.json', { script: 'safe.js' }), 'none'), /hidden file/)
  assert.throws(() => openTaste('x/story.json', f('sec/t2.json', { script: 'pub/x.js' }), 'none'), /hidden file/)

  // Circular CSS @import throws cleanly instead of stack overflow
  f('sec/c1.css', '@import "c2.css";')
  f('sec/c2.css', '@import "c1.css";')
  assert.throws(() => openTaste('x/story.json', f('sec/t3.json', { style: 'c1.css' }), 'none'), /loop/)

  // Prototype keys rejected by checkTaste (top-level and looks)
  assert.ok(c({ toString: 'x' }).includes('not a matter of taste'))
  assert.ok(c({ looks: { toString: 'X' } }).includes('there is no state "toString"'))
})

test('taste security: quote breakout, {file} bypass, font weight type, symlink loop, base-uri, nested arrays', t => {
  const f = temp(t)
  execFileSync('mkdir', ['-p', f('loop/sub'), f('q')])
  const evilName = "x',alert(1),'.js"
  f('q/' + evilName, 'export const v = 1')
  f('q/app.mjs', "import { v } from 'alias'; console.log(v)")
  f('q/taste.json', { script: 'app.mjs', imports: { alias: evilName } })
  const qw = wildFiles(openTaste(f('q/story.json'), undefined, 'none'))
  const qSrc = Buffer.from(
    Object.entries(qw.imports)
      .find(([k]) => k.endsWith('/app.mjs'))[1]
      .split(',')[1],
    'base64'
  ).toString()
  assert.ok(!qSrc.includes("',alert(1),'") && qSrc.includes('%27'))

  assert.ok(c({ style: { file: '/etc/passwd' } }).includes('"style" names files'))
  assert.ok(c({ files: [{ file: '/etc/passwd' }] }).includes('"files" names files'))
  assert.ok(c({ font: 'MyFont', fontFiles: [{ file: 'a.woff2', weight: 400 }] }).includes('"fontFiles"'))
  assert.ok(c({ paper: [['#ffffff']] }).includes('is a colour'))
  assert.ok(c({ network: [['https://example.com']] }).includes('"network" is true'))
  assert.ok(wildFiles({ looks: { stop: { before: 'a\rb\fc' } } }).style[0].includes('\\d '))

  f('loop/sub/a.txt', 'ok')
  symlinkSync(f('loop/sub'), f('loop/sub/back'))
  f('loop/taste.json', { files: 'sub' })
  assert.ok(openTaste(f('loop/story.json'), undefined, 'none').files.some(x => x.name === 'sub/a.txt'))
  symlinkSync(f('q/' + evilName), f('q/.hidden_link.js'))
  assert.throws(
    () => openTaste(f('q/story.json'), f('q/t4.json', { script: '.hidden_link.js' }), 'none'),
    /hidden file/
  )

  assert.ok(page(story, L, '2026-01-01').includes("base-uri 'none'"))
  assert.ok(page(story, L, '2026-01-01', { script: f('q/app.mjs') }).includes("base-uri 'none'"))
})
test('dark mode works without light-dark() in older browsers', () => {
  const own = {
      paper: ['#ffffff', '#111111'],
      ink: ['#111111', '#eeeeee'],
      stop: ['#b3261e', '#ff7f70'],
      care: ['#8a5a00', '#e0a33a']
    },
    light = tasteStyle({ ...own, mode: 'light' }),
    dark = tasteStyle({ ...own, mode: 'dark' }),
    auto = tasteStyle({ ...own, mode: 'auto' })
  for (const css of [light, dark, auto]) assert.ok(!css.includes('light-dark('), css)
  assert.ok(light.includes('--paper:#ffffff;--ink:#111111;--stop:#b3261e;--care:#8a5a00'))
  assert.ok(dark.includes('--paper:#111111;--ink:#eeeeee;--stop:#ff7f70;--care:#e0a33a'))
  assert.ok(auto.includes(':root{color-scheme:light dark;--paper:#ffffff;--ink:#111111;--stop:#b3261e;--care:#8a5a00'))
  assert.ok(
    auto.includes(
      '@media (prefers-color-scheme:dark){:root{--paper:#111111;--ink:#eeeeee;--stop:#ff7f70;--care:#e0a33a}}'
    )
  )
  const system = tasteStyle({ mode: 'auto', stop: '#b3261e', care: '#8a5a00' })
  assert.ok(system.includes('--paper:var(--background,Canvas);--ink:var(--foreground,CanvasText)'))
  assert.ok(!system.includes('@media (prefers-color-scheme:dark)'))
  const all = new Set([...auto.matchAll(/(--[\w-]+):/g)].map(m => m[1]))
  for (const v of ['paper', 'ink', 'stop', 'care', 'font', 'light', 'bold', 'not-yet', 'size', 'line', 'width', 'tracking', 'note', 'key', 'veil'])
    assert.ok(all.has('--' + v), v)
})
test('effects on/off is remembered for each page, not every page on the site', () => {
  const h = page(story, L, '2026-01-01', { looks: { stop: 'x' } })
  assert.ok(h.includes("'so-far-effects:' + location.pathname"))
  assert.ok(h.includes('localStorage.setItem(EFFECTS,'))
  assert.ok(!h.includes("'so-far-effects'"))
})
test('the full story shows yet, more, and survives a ticket created after asOf', () => {
  const S = {
      title: 't',
      sentences: [
        {
          text: 'It holds.',
          yet: 'It does not hold yet.',
          because: [{ text: 'reason', counts: 'c', more: 'More detail.', makes: ['A'] }]
        }
      ],
      aside: {}
    },
    T = [
      {
        key: 'A',
        title: 'A',
        url: 'u',
        history: [
          ['2026-01-10', 'todo'],
          ['2026-01-11', 'done']
        ],
        shipped: '2026-01-11'
      }
    ],
    h = fullStoryPage(S, T, '2026-01-05')
  assert.ok(h.includes('s.yet ?? s.text'))
  assert.ok(h.includes('if (r.more) b.append'))
  assert.ok(h.includes('if (!days.length) days.push(DATA.asOf)'))
  const make = () => ({
      textContent: '',
      value: '0',
      max: '0',
      style: {},
      children: [],
      append(...x) {
        this.children.push(...x)
      },
      replaceChildren() {
        this.children = []
      },
      setAttribute() {},
      addEventListener() {},
      scrollIntoView() {}
    }),
    nodes = {},
    document = {
      getElementById: id => (nodes[id] ??= make()),
      createElement: () => make()
    },
    code = h.slice(h.indexOf('<script>') + '<script>'.length, h.lastIndexOf('</script>'))
  runInNewContext(code, { document })
  assert.equal(nodes.date.textContent, '5 January 2026')
  assert.ok(!code.includes('Invalid Date'))
})
test('without 3D, the letter looks still tell what works from what does not', () => {
  for (const name of ['city', 'balloons']) {
    const css = readFileSync(new URL(`../examples/tastes/worlds/${name}.css`, import.meta.url), 'utf8')
    const rule = selector => css.split(selector + ' { ')[1]?.split(' }')[0]
    const light = rule('.flat #p > .s, .flat #p > .s *'),
      bold = rule(".flat #p > .s[data-level='4'], .flat #p > .s[data-level='4'] *")
    assert.match(light, /font-weight: 300/)
    assert.match(bold, /font-weight: 800/)
    assert.notEqual(light.match(/color: (#\w+)/)[1], bold.match(/color: (#\w+)/)[1])
  }
})
