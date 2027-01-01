import test from 'node:test'
import assert from 'node:assert/strict'
import { Script, createContext, runInContext } from 'node:vm'
import { join } from 'node:path'
import { brief, check, formatBrief, open, page as fullPage } from '../skills/so-far/scripts/lens.mjs'
import { data, page as paragraphPage } from '../skills/so-far/scripts/paragraph.mjs'
import { openTaste } from '../skills/so-far/scripts/taste.mjs'
import { POLICY, seal } from '../skills/so-far/scripts/wild.mjs'

const root = join(import.meta.dirname, '..')
const inlineScripts = html =>
  [...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .filter(m => !/type="importmap"|type="module"|src="/.test(m[0]))
    .map(m => m[1])

test('generated pages have valid JS syntax, CSP, print CSS, and ARIA scaffolding', () => {
  const { list, story, day } = open(
    join(root, 'examples/checkout/tickets.json'),
    join(root, 'examples/checkout/story.json')
  )
  const html = paragraphPage(story, list, day)
  for (const code of inlineScripts(html)) assert.doesNotThrow(() => new Script(code))
  assert.ok(html.includes("base-uri 'none'") && html.includes('aria-live="polite"') && html.includes('@media print {'))

  const full = fullPage(story, list, day)
  for (const code of inlineScripts(full)) assert.doesNotThrow(() => new Script(code))
  assert.ok(full.includes('Content-Security-Policy') && full.includes("base-uri 'none'"))

  const taste = openTaste(join(root, 'examples/checkout/story.json'), join(root, 'examples/tastes/kana/taste.json'))
  const wild = paragraphPage(story, list, day, taste)
  for (const code of inlineScripts(wild)) assert.doesNotThrow(() => new Script(code))
  assert.ok(wild.includes('Effects off') && wild.includes('AI can make mistakes.'))
})

test('full story shows a live wallet failure as a blocker with evidence only once reported', () => {
  const { list, story } = open(join(root, 'examples/checkout/tickets.json'), join(root, 'examples/checkout/story.json'))
  const { byId } = mockPage(fullPage(story, list, '2026-03-02'))
  const box = byId.get('story')
  const wallet = box.children
    .flatMap(p => p.children)
    .find(e => e.textContent === 'express wallet completes guest orders')
  wallet.onclick()
  const detail = () => box.children.find(e => e.tagName === 'BLOCKQUOTE').textContent
  assert.match(detail(), /Blocked by: express wallet payments fail after the address step/)
  assert.doesNotMatch(detail(), /Could go wrong:/)
  assert.match(detail(), /“every express wallet payment fails after the address step” SHOP-21/)
  const slider = byId.get('day')
  slider.value--
  slider.oninput()
  assert.doesNotMatch(detail(), /Blocked by:|Could go wrong:|SHOP-21/)
})

test('data() surfaces breaks fallback, non-double-counted other problems, and Kafka milestones', () => {
  const L = [
    {
      key: 'S-1',
      title: 'Build feature',
      text: '',
      url: 'javascript:alert(1)',
      shipped: '2026-01-10',
      history: [
        ['2026-01-01', 'todo'],
        ['2026-01-05', 'done']
      ]
    },
    {
      key: 'B-1',
      title: 'Login returns 500 for everyone',
      text: 'all logins return 500',
      url: 'https://ex/B-1',
      history: [['2026-01-12', 'todo']]
    },
    { key: 'T-1', title: 'Minor glitch', text: 'minor', url: 'https://ex/T-1', history: [['2026-01-13', 'todo']] }
  ]
  const S = {
    title: 'Login',
    promises: [['Users can log in', 'login works', 'S-1']],
    sentences: [
      {
        text: 'Users can log in.',
        because: [
          {
            text: 'login works',
            counts: 'Users sign in.',
            makes: ['S-1'],
            breaks: ['B-1'],
            trouble: ['T-1'],
            quotes: [['B-1', 'all logins return 500']]
          }
        ]
      }
    ]
  }
  const d = data(S, L, '2026-01-15')
  const r = d.frames.at(-1).s[0].r[0]
  assert.equal(r.tone, 'stop')
  assert.deepEqual(r.broke, ['Login returns 500 for everyone'])
  assert.equal(r.other, 1)
  assert.equal(d.s[0].r[0].makes[0].u, '')

  const fin = open(join(root, 'examples/finished/tickets.json'), join(root, 'examples/finished/story.json'))
  const fd = data(fin.story, fin.list, fin.day)
  assert.equal(fd.shut, '2024-08-15')
  const shutFrame = fd.frames.find(f => f.d === fd.shut)
  assert.equal(shutFrame.s.filter(s => !s.scene && s.level === 4).length, 0)
  assert.ok(fd.frames.at(-1).s.filter(s => !s.scene && s.level === 4).length > 0)
})

test('wild SHELL single-pass splice protects markers and literal POLICY in story data', () => {
  const L = [
    {
      key: 'K1',
      title: POLICY,
      text: '',
      url: 'https://ex/1',
      shipped: '2026-01-10',
      history: [['2026-01-01', 'done']]
    }
  ]
  const S = {
    title: 'P',
    promises: [['p', 'r']],
    sentences: [{ text: 'S.', because: [{ text: 'r', counts: 'c', makes: ['K1'] }] }]
  }
  const plain = paragraphPage(S, L, '2026-01-15')
  const sealed = seal(
    plain,
    {
      style: ['/* <!--after--> */ body{}'],
      script: [{ src: 'data:text/javascript,1' }],
      imports: {},
      network: false,
      looks: {},
      files: {}
    },
    { title: 'P', look: '', links: ['https://ex/1'] }
  )
  for (const code of inlineScripts(sealed)) assert.doesNotThrow(() => new Script(code))
  assert.ok(sealed.includes('PLAIN.lastIndexOf(MARKS[1])'))
  assert.ok(sealed.includes("typeof data.place === 'string'"))
  assert.ok(sealed.includes('JSON.stringify(JSON.parse(raw))'))
})

test('a promise says in words that it does not hold yet, until it does', () => {
  const at = join(root, 'examples/checkout'),
    { list, story, day } = open(join(at, 'tickets.json'), join(at, 'story.json')),
    said = brief(story, list, day).paragraph
  assert.ok(said.includes('Guests cannot check out with an express wallet yet.'))
  assert.ok(!said.includes('Guests can check out with an express wallet'))
  assert.ok(said.includes('**Now the shop saves cards after the first purchase, so repeat orders take one tap.**'))
  const older = structuredClone(story)
  for (const s of older.sentences) delete s.yet
  assert.ok(brief(older, list, day).paragraph.includes('Guests can check out with an express wallet'))
  const wrong = yet => {
    const s = structuredClone(story)
    s.sentences[1].yet = yet
    return check(s, list).filter(x => x.includes('"yet"')).length
  }
  assert.deepEqual([undefined, story.sentences[1].text, ' ', 'Out in 2027.'].map(wrong), [0, 1, 1, 1])
})

test('the page can take back a judgement call, and names the problem that would stop the promise', () => {
  const at = join(root, 'examples/checkout'),
    { list, story, day } = open(join(at, 'tickets.json'), join(at, 'story.json')),
    [problem] = data(story, list, day).s[1].r[0].problems
  assert.equal(problem.k, 'SHOP-18')
  assert.equal(problem.risk, 'a deleted card can briefly reappear after refresh')
  const html = paragraphPage(story, list, day)
  assert.ok(html.includes('What if it does?') && html.includes('id="mine"'))
})

test('the reply names a promise that was given up, and the day a built one is planned for', () => {
  const done = (key, shipped) => ({ key, title: key, text: '', history: [['2026-01-02', 'done']], shipped }),
    list = [done('A-1', '2026-01-05'), done('A-2', '2026-03-01')],
    reason = (text, k) => ({ text, counts: text, makes: [k] }),
    story = {
      title: 'T',
      promises: [
        ['pay', 'paying', 'A-1'],
        ['invoice', 'an invoice', 'A-2']
      ],
      design: { Pay: 'pay', Invoice: 'invoice', Trips: 'Sign a trip form.' },
      sentences: [
        { text: 'People pay.', because: [reason('paying', 'A-1')] },
        { text: 'They get an invoice.', yet: 'There is no invoice yet.', because: [reason('an invoice', 'A-2')] }
      ],
      gone: [{ text: 'Sign a trip form.', until: '2026-01-20', why: 'The city wants paper.' }]
    },
    headings = ['Pay', 'Invoice', 'Trips'].map(name => ({ name, under: [] }))
  assert.deepEqual(check(story, list, undefined, headings), [])
  const said = formatBrief(brief(story, list, '2026-02-01'))
  assert.match(said, /Finished, outcome pending — an invoice \(planned for 1 March 2026\)\./)
  assert.match(said, /Given up — Sign a trip form \(The city wants paper\)\./)
  const later = formatBrief(brief(story, list, '2026-02-02', { story, list, day: '2026-02-01' }))
  assert.ok(!later.includes('Given up') && later.includes('No change in outcomes'))
})

test('the warning precedes one story, with project and date under More', () => {
  const { list, story, day } = open(
    join(root, 'examples/checkout/tickets.json'),
    join(root, 'examples/checkout/story.json')
  )
  const html = paragraphPage(story, list, day)
  const note = html.indexOf('<p id="note">AI can make mistakes.</p>')
  const meta = html.indexOf('<span id="meta-line">')
  const drawer = html.indexOf('<div id="drawer" hidden>')
  const paragraph = html.indexOf('<div id="p"></div>')
  assert.ok(note >= 0 && note < paragraph && paragraph < drawer && drawer < meta)
  assert.equal(html.match(/id="p"/g).length, 1)
})

test('P2: print CSS keeps blockers and given-up promises, and stop/care differ beyond color', () => {
  const { list, story, day } = open(
    join(root, 'examples/checkout/tickets.json'),
    join(root, 'examples/checkout/story.json')
  )
  const html = paragraphPage(story, list, day)
  const print = html.slice(html.indexOf('@media print {'))
  assert.ok(print.includes('#p-care') && print.includes('#p-gone'))
  assert.ok(!/#more,\s*#bar,\s*#p-care/.test(print), 'print hide list must not include #p-care')
  assert.ok(!/,\s*#p-gone,/.test(print), 'print hide list must not include #p-gone')
  assert.match(html, /@media \(prefers-contrast: more\), \(forced-colors: active\)\s*\{\s*\.ask\.stop/)
  assert.match(html, /\.ask\.stop\s*\{[^}]*underline dashed/)
  assert.match(html, /\.ask\.care\s*\{[^}]*underline dotted/)
  assert.match(html, /#p-care,\s*#p-gone\s*\{[^}]*display:\s*block\s*!important/)
})

function mockPage(html, { canvasContext = null } = {}) {
  const byId = new Map()
  class El {
    constructor(tag = 'div') {
      this._tag = String(tag).toUpperCase()
      this.children = []
      this.className = ''
      this._attrs = {}
      this.dataset = {}
      this.hidden = false
      this.value = ''
      this.style = { setProperty: (k, v) => (this.style[k] = v) }
      this._id = ''
    }
    get tagName() {
      return this._tag
    }
    get id() {
      return this._id
    }
    set id(v) {
      this._id = String(v)
      this._attrs.id = this._id
      byId.set(this._id, this)
    }
    get classList() {
      const self = this,
        list = () => self.className.split(/\s+/).filter(Boolean)
      return {
        contains: c => list().includes(c),
        add: c => {
          if (!list().includes(c)) self.className = [...list(), c].join(' ')
        },
        remove: c => {
          self.className = list()
            .filter(x => x !== c)
            .join(' ')
        },
        toggle: (c, force) => {
          const on = force === undefined ? !list().includes(c) : force
          if (on) {
            if (!list().includes(c)) self.className = [...list(), c].join(' ')
          } else
            self.className = list()
              .filter(x => x !== c)
              .join(' ')
          return on
        }
      }
    }
    get textContent() {
      return this.children.map(c => (typeof c === 'string' ? c : c.textContent)).join('')
    }
    set textContent(v) {
      this.children = [String(v)]
    }
    append(...k) {
      for (const c of k) {
        if (typeof c === 'object' && c !== null) c.parent = this
        this.children.push(c)
      }
    }
    replaceChildren(...k) {
      this.children = []
      this.append(...k)
    }
    after(...k) {
      if (!this.parent) return
      const at = this.parent.children.indexOf(this)
      for (const c of k) {
        if (typeof c === 'object' && c !== null) c.parent = this.parent
      }
      this.parent.children.splice(at + 1, 0, ...k)
    }
    remove() {
      if (!this.parent) return
      const at = this.parent.children.indexOf(this)
      if (at >= 0) this.parent.children.splice(at, 1)
    }
    setAttribute(k, v) {
      this._attrs[k] = String(v)
      if (k === 'id') this.id = v
    }
    getAttribute(k) {
      return this._attrs[k] ?? null
    }
    hasAttribute(k) {
      return k in this._attrs
    }
    matches(sel) {
      return sel.split(',').some(part => {
        const s = part.trim()
        if (!s) return false
        if (s.startsWith('.')) return this.classList.contains(s.slice(1))
        if (s.startsWith('[')) return false
        return this.tagName === s.toUpperCase()
      })
    }
    closest(sel) {
      let n = this
      while (n) {
        if (n.matches?.(sel)) return n
        n = n.parent
      }
      return null
    }
    contains(n) {
      if (n === this) return true
      return n instanceof El && this.children.some(c => typeof c !== 'string' && c.contains(n))
    }
    querySelectorAll(sel) {
      const out = []
      const walk = e => {
        for (const c of e.children) {
          if (typeof c === 'string') continue
          if (c.matches(sel)) out.push(c)
          walk(c)
        }
      }
      walk(this)
      return out
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] ?? null
    }
    focus() {}
    click() {}
    getClientRects() {
      return []
    }
    getBoundingClientRect() {
      return { top: 0, bottom: 0 }
    }
    animate() {}
    scrollIntoView() {}
    getContext() {
      return canvasContext
    }
  }
  const document = {
    documentElement: new El('html'),
    body: new El('body'),
    activeElement: null,
    createElement: tag => new El(tag),
    getElementById: id => byId.get(id) ?? null,
    fonts: { load: () => Promise.resolve() }
  }
  for (const m of html.matchAll(/<(\w+)[^>]*\bid="([^"]+)"/g)) {
    const e = new El(m[1])
    e.id = m[2]
  }
  const ctx = {
    document,
    HTMLElement: El,
    matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({
      getPropertyValue: w => ({ '--light': '300', '--bold': '700', '--font': 'sans-serif' })[w] ?? ''
    }),
    addEventListener() {},
    scrollTo() {},
    scrollBy() {},
    innerHeight: 800,
    scrollY: 0,
    history: { replaceState() {} },
    location: { hash: '' },
    getSelection: () => '',
    console,
    Promise,
    Set,
    Map,
    JSON,
    Object,
    String,
    Number,
    Math,
    Date,
    Array,
    Boolean,
    Error
  }
  ctx.window = ctx
  ctx.parent = ctx
  ctx.name = ''
  const context = createContext(ctx)
  for (const code of inlineScripts(html)) runInContext(code, context)
  return { document, byId, El }
}

test('page runtime keeps the key short, labels sentences and handles a null canvas context', async () => {
  const { list, story, day } = open(
    join(root, 'examples/checkout/tickets.json'),
    join(root, 'examples/checkout/story.json')
  )
  const { document, byId } = mockPage(paragraphPage(story, list, day), { canvasContext: null })
  assert.ok(byId.get('asof').textContent.length > 0, '#asof is populated')
  const spans = byId.get('p').children.filter(c => typeof c !== 'string' && c.tagName === 'SPAN')
  assert.ok(spans.length > 0)
  for (const s of spans) {
    const label = s.getAttribute('aria-label') ?? ''
    assert.match(label, /\((?:in place|not yet in place)(?:, stopped|, has a risk)?\)$/)
    assert.ok(label.includes(s.textContent))
  }
  assert.ok(spans.some(s => s.getAttribute('aria-label').includes('(in place')))
  assert.ok(spans.some(s => s.getAttribute('aria-label').includes('not yet in place')))
  assert.doesNotMatch(byId.get('key').textContent, /Click any sentence/)
  await new Promise(r => setTimeout(r, 0))
  assert.equal(document.documentElement.style['--font'], undefined, 'null canvas context does not overwrite the font')
})

test('P2: calls() ignores a level-4 reason inside a sentence that is still light', async () => {
  const L = [
    {
      key: 'M-1',
      title: 'Works',
      text: '',
      url: 'https://ex/M-1',
      shipped: '2026-01-05',
      history: [
        ['2026-01-01', 'todo'],
        ['2026-01-04', 'done']
      ]
    },
    {
      key: 'M-2',
      title: 'Later',
      text: '',
      url: 'https://ex/M-2',
      history: [['2026-01-12', 'todo']]
    },
    {
      key: 'P-1',
      title: 'Open problem',
      text: 'something is open',
      url: 'https://ex/P-1',
      history: [['2026-01-10', 'todo']]
    }
  ]
  const S = {
    title: 'Demo',
    promises: [['Users log in', 'login works', 'M-1']],
    sentences: [
      {
        text: 'Users log in.',
        because: [
          {
            text: 'login works',
            counts: 'They log in.',
            makes: ['M-1'],
            trouble: ['P-1'],
            quotes: [['P-1', 'something is open']]
          },
          { text: 'and it stays later', counts: 'Later.', makes: ['M-2'] }
        ]
      }
    ]
  }
  const { byId } = mockPage(paragraphPage(S, L, '2026-01-15'))
  const d = data(S, L, '2026-01-15'),
    f = d.frames.at(-1)
  assert.ok(f.s[0].level < 4, 'sentence is light')
  assert.ok(f.s[0].r.some(r => r.level === 4))
  assert.ok(d.s[0].r.some((r, j) => f.s[0].r[j].level === 4 && r.problems.some(p => p.k === 'P-1')))
  assert.equal(byId.get('b-calls').textContent, 'Judgement calls (0)')
  assert.ok(!byId.get('p-calls').textContent.includes('Open problem'))
  await new Promise(r => setTimeout(r, 0))
})

test('P2: doubting one judgement call preserves unrelated and shared risks from remaining open problems', async () => {
  const L = [
    {
      key: 'M-1',
      title: 'Works',
      text: '',
      url: 'https://ex/M-1',
      shipped: '2026-01-05',
      history: [['2026-01-01', 'done']]
    },
    { key: 'P-1', title: 'Crash 1', text: 'crashes on save', url: 'https://ex/P-1', history: [['2026-01-06', 'todo']] },
    { key: 'P-2', title: 'Crash 2', text: 'crashes on load', url: 'https://ex/P-2', history: [['2026-01-06', 'todo']] },
    { key: 'P-3', title: 'Slow', text: 'slow response', url: 'https://ex/P-3', history: [['2026-01-06', 'todo']] }
  ]
  const S = {
    title: 'Demo',
    promises: [['Feature works', 'works', 'M-1']],
    sentences: [
      {
        text: 'Feature works.',
        yet: 'Feature does not work yet.',
        because: [
          {
            text: 'works',
            counts: 'It works.',
            makes: ['M-1'],
            trouble: ['P-1', 'P-2', 'P-3'],
            risk: [
              ['P-1', 'can crash'],
              ['P-2', 'can crash'],
              ['P-3', 'can be slow']
            ],
            quotes: [
              ['P-1', 'crashes on save'],
              ['P-2', 'crashes on load'],
              ['P-3', 'slow response']
            ]
          }
        ]
      }
    ]
  }
  const { byId } = mockPage(paragraphPage(S, L, '2026-01-15'))
  const doubts = byId.get('p-calls').querySelectorAll('.doubt')
  assert.equal(doubts.length, 3)
  // Doubt P-1 ("can crash"): P-2 still carries "can crash", P-3 still carries "can be slow"
  doubts[0].onclick()
  assert.ok(byId.get('stuck').textContent.includes('can crash'))
  assert.ok(byId.get('risk').textContent.includes('can crash'), 'shared risk stays while P-2 is not doubted')
  assert.ok(byId.get('risk').textContent.includes('can be slow'), 'unrelated risk stays')
  // Also doubt P-2 ("can crash"): "can crash" leaves risk and is deduplicated in stuck, while "can be slow" stays
  const doubtsAfter = byId.get('p-calls').querySelectorAll('.doubt')
  doubtsAfter[1].onclick()
  assert.equal(byId.get('stuck').textContent.match(/can crash/g)?.length, 1, 'broke is deduplicated')
  assert.ok(!byId.get('risk').textContent.includes('can crash'), 'risk clears once all carriers are doubted')
  assert.ok(byId.get('risk').textContent.includes('can be slow'), 'unrelated risk still remains')
  await new Promise(r => setTimeout(r, 0))
})

test('P0: stuck-only and quote-only tickets carry metadata for the page and full story', () => {
  const L = [
    {
      key: 'S-1',
      title: 'Build feature',
      text: '',
      url: 'https://ex/S-1',
      shipped: '2026-01-10',
      history: [
        ['2026-01-01', 'todo'],
        ['2026-01-05', 'done']
      ]
    },
    {
      key: 'ST-1',
      title: 'Waiting on design',
      text: 'design question',
      url: 'https://ex/ST-1',
      history: [['2026-01-12', 'todo']]
    },
    {
      key: 'Q-1',
      title: 'Quote ticket',
      text: 'the exact words',
      url: 'https://ex/Q-1',
      history: [['2026-01-12', 'todo']]
    }
  ]
  const S = {
    title: 'Feature',
    promises: [['Users can use it', 'it works', 'S-1']],
    sentences: [
      {
        text: 'Users can use it.',
        because: [
          {
            text: 'it works',
            counts: 'They use it.',
            makes: ['S-1'],
            stuck: [['ST-1', 'design sign-off']],
            quotes: [['Q-1', 'the exact words']]
          }
        ]
      }
    ]
  }
  const d = data(S, L, '2026-01-15'),
    r = d.s[0].r[0]
  const st = r.stuckTickets.find(x => x.k === 'ST-1'),
    q = r.quoteTickets.find(x => x.k === 'Q-1')
  assert.ok(st, 'stuck-only ticket metadata is present')
  assert.equal(st.u, 'https://ex/ST-1')
  assert.deepEqual(st.history, [['2026-01-12', 'todo']])
  assert.ok(q, 'quote-only ticket metadata is present')
  assert.equal(q.u, 'https://ex/Q-1')
  assert.deepEqual(q.history, [['2026-01-12', 'todo']])

  const html = fullPage(S, L, '2026-01-15')
  assert.ok(html.includes('ST-1'))
  assert.ok(html.includes('Waiting on design'))
})

test('frames skip count changes, keep closure counts and restart since after a break', () => {
  const days = Array.from({ length: 6 }, (_, i) => `2026-01-0${i + 1}`)
  const [start, count, closure, broken, fixed, today] = days
  const story = {
    closes: 'C',
    sentences: [{ scene: true }, { because: [{ makes: ['A'], groundwork: ['B'], breaks: ['D'] }] }]
  }
  const tickets = [
    { key: 'A', shipped: start, history: [[start, 'done']] },
    { key: 'B', history: [[count, 'done']] },
    { key: 'C', history: [[closure, 'done']] },
    {
      key: 'D',
      history: [
        [broken, 'todo'],
        [fixed, 'done']
      ]
    }
  ]
  const { frames } = data(story, tickets, today)
  assert.deepEqual(
    frames.map(({ d, s }) => [d, s[1].level, s[1].r[0].since, s[1].r[0].done]),
    [
      [start, 4, start, 1],
      [closure, 4, start, 2],
      [broken, 2, undefined, 2],
      [fixed, 4, fixed, 2],
      [today, 4, fixed, 2]
    ]
  )
})
