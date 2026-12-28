import test from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
import { join } from 'node:path'
import { open, page as fullPage } from '../skills/so-far/scripts/lens.mjs'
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
