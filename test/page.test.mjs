import test from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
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
  assert.match(said, /Built, not out yet — an invoice \(planned for 1 March 2026\)\./)
  assert.match(said, /Given up — Sign a trip form \(The city wants paper\)\./)
  const later = formatBrief(brief(story, list, '2026-02-02', { story, list, day: '2026-02-01' }))
  assert.ok(!later.includes('Given up') && later.includes('No change in availability'))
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
