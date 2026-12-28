import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Script } from 'node:vm'
import { audit, checkClaims, claimQuestions, formatAudit, headingsOf } from '../skills/so-far/scripts/lens.mjs'
import { paragraphs } from '../skills/so-far/scripts/claims.mjs'
import { updatePage } from '../skills/so-far/scripts/claims-page.mjs'

const at = f => readFileSync(join(import.meta.dirname, '../examples/update', f), 'utf8'),
  { collected: day, tickets } = JSON.parse(at('tickets.json')),
  md = at('update.md'),
  file = () => JSON.parse(at('claims.json')),
  headings = headingsOf(at('design.md'))
const ticket = (key, shipped, extra = {}) => ({
  key,
  title: key,
  text: '',
  history: [['2026-01-01', 'todo'], ...(shipped === null ? [] : [['2026-01-05', 'done']])],
  ...(shipped && { shipped }),
  ...extra
})
const one = (words, claim, list, written) =>
  audit({ written, claims: [{ quote: words, text: 'it', ...claim }] }, list, words, '2026-02-01').claims[0]

test('each claim is compared with the tickets, and the agent has no say in the answer', () => {
  assert.deepEqual(checkClaims(file(), tickets, md, headings), [])
  const a = audit(file(), tickets, md, day)
  assert.deepEqual(
    a.claims.map(c => c.is),
    ['holds', 'wrong', 'old', 'wrong', 'none']
  )
  assert.match(a.claims[2].fact, /every express wallet payment fails/)
  assert.match(a.claims[2].then, /since 20 February 2026/)
  const f = file()
  f.claims[0].verdict = 'right'
  assert.match(checkClaims(f, tickets, md, headings).join(), /not something the agent may decide/)
})

test('the same words hold or not by what they claim', () => {
  const out = [ticket('A', '2026-01-10')],
    later = [ticket('A', '2026-03-01')],
    open = [ticket('A', null)],
    is = (says, list, more) => one('It is so', { says, makes: ['A'], ...more }, list).is
  assert.deepEqual(
    ['usable', 'not usable', 'built', 'started', 'not started', 'dropped'].map(s => is(s, out)),
    ['holds', 'wrong', 'holds', 'holds', 'wrong', 'wrong']
  )
  assert.deepEqual(
    ['usable', 'not usable', 'built', 'not started'].map(s => is(s, later)),
    ['wrong', 'holds', 'holds', 'wrong']
  )
  assert.deepEqual(
    ['usable', 'started', 'not started'].map(s => is(s, open)),
    ['wrong', 'wrong', 'holds']
  )
  assert.equal(is('planned', later, { on: '2026-03-01' }), 'holds')
  assert.equal(is('planned', later, { on: '2026-03-02' }), 'wrong')
  assert.equal(is('planned', open, { on: '2026-03-02' }), 'none')
  assert.equal(is('planned', out, { on: '2026-03-02' }), 'wrong')
  assert.equal(is('usable', out, { on: '2026-01-10' }), 'holds')
  assert.equal(is('usable', out, { on: '2026-01-11' }), 'wrong')
})

test('a claim that no ticket carries is said to have none, never to be wrong', () => {
  assert.equal(one('It is out', { says: 'usable' }, [ticket('A', '')]).is, 'none')
  assert.equal(one('It is not out', { says: 'not usable' }, [ticket('A', '')]).is, 'holds')
})

test('a problem that stops everyone, and the day its fix is planned for', () => {
  const list = [ticket('A', '2026-01-10'), ticket('B', '2026-03-12', { text: 'nobody can pay' })],
    c = { makes: ['A'], breaks: ['B'], quotes: [['B', 'nobody can pay']] }
  assert.equal(one('People pay', { says: 'usable', ...c }, list).is, 'wrong')
  assert.equal(one('The fix is due', { says: 'planned', on: '2026-03-12', ...c }, list).is, 'holds')
  assert.equal(one('The fix is due', { says: 'planned', on: '2026-03-20', ...c }, list).is, 'wrong')
})

test('counts are counted, from what the update says and what it leaves out', () => {
  const list = [ticket('A', '2026-01-10'), ticket('B', null)],
    f = n => ({
      claims: [
        { quote: 'Two of three', says: 'count', number: n, of: ['a', 'b'] },
        { quote: 'pay', says: 'usable', text: 'a', makes: ['A'] }
      ],
      silent: [{ text: 'b', makes: ['B'] }]
    }),
    text = 'Two of three work: people can pay.'
  assert.deepEqual(checkClaims(f(1), list, text), [])
  assert.deepEqual(
    [1, 2].map(n => audit(f(n), list, text, '2026-02-01').claims[0].is),
    ['holds', 'wrong']
  )
})

test('no sentence and no promise is passed over in silence, and no words are made up', () => {
  const change = f => {
    const x = file()
    f(x)
    return checkClaims(x, tickets, md, headings).join('\n')
  }
  assert.match(
    change(x => x.claims.pop()),
    /No claim and no "aside" covers: "Splitting a refund/
  )
  assert.match(
    change(x => (x.silent = [])),
    /"Download a PDF receipt for a past order" is not in "promises"/
  )
  assert.match(
    change(x => (x.claims[0].quote = 'pay with gold')),
    /the update does not say this/
  )
  assert.match(
    change(x => (x.claims[1].against[0][1] = 'all cards')),
    /SHOP-10 does not say "all cards"/
  )
  assert.match(
    change(x => (x.claims[0].makes = ['SHOP-99'])),
    /there is no ticket SHOP-99/
  )
})

test('questions name loose tickets, and tickets whose text says that they are not for everyone', () => {
  const f = file()
  f.silent = []
  assert.match(claimQuestions(f, tickets, md, day).join(), /under no claim[\s\S]*SHOP-19/)
  const list = [ticket('A', '2026-01-10', { text: 'Out as a trial. Only city staff can see it.' })]
  assert.match(
    claimQuestions(
      { claims: [{ quote: 'Chat works', says: 'usable', text: 'chat', makes: ['A'] }] },
      list,
      'Chat works',
      '2026-02-01'
    ).join(),
    /words that may say otherwise[\s\S]*“trial”/
  )
})

test('Markdown in an update does not get in the way, and cannot break out of the page', () => {
  assert.deepEqual(paragraphs('# A *b* title\n\n- one **two**\n- [three](http://x)\n\n2 * 3 and snake_case'), [
    'A b title',
    'one two',
    'three',
    '2 * 3 and snake_case'
  ])
  const words = 'People can pay </script><img src=x>',
    a = audit(
      { claims: [{ quote: words, says: 'usable', text: 'x', makes: ['A'] }] },
      [ticket('A', '2026-01-10')],
      words,
      '2026-02-01'
    ),
    html = updatePage(a)
  assert.ok(!html.includes('</script><img'))
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Script(m[1]))
  assert.match(formatAudit(a), /The tickets support the one claim\./)
})

test('a release is remembered after it broke, a month is enough, and what cannot be used is counted too', () => {
  const list = [ticket('A', '2026-01-10'), ticket('B', null, { text: 'nobody can pay.' })],
    c = { makes: ['A'], breaks: ['B'], quotes: [['B', 'nobody can pay.']] }
  assert.equal(one('It came out in January', { says: 'released', on: '2026-01', ...c }, list).is, 'holds')
  assert.equal(one('It came out in February', { says: 'released', on: '2026-02', ...c }, list).is, 'wrong')
  assert.equal(one('It came out', { says: 'released', makes: ['B'] }, list).is, 'wrong')
  const a = audit(
    {
      claims: [
        { quote: 'One is not open', says: 'count', counts: 'not usable', number: 1, of: ['a', 'b'] },
        { quote: 'pay', says: 'usable', text: 'a', makes: ['A'] },
        { quote: 'soon', says: 'detail', text: 'Refunds', against: [['B', 'nobody can pay.']] }
      ],
      silent: [{ text: 'b', makes: ['B'] }]
    },
    list,
    'One is not open. People pay, soon.',
    '2026-02-01'
  )
  assert.deepEqual(
    a.claims.map(c => c.is),
    ['holds', 'holds', 'wrong']
  )
  assert.match(formatAudit(a), /“soon” \(Refunds\)\. A ticket says: “nobody can pay”\.\n/)
})
