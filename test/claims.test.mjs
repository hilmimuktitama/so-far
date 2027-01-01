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

test('P0: usable with an on date cannot hold without a ticket date, including release-based projects', () => {
  const done = { history: [['2026-01-01', 'todo'], ['2026-01-05', 'done']] },
    list = [ticket('A', null, done), ticket('R', '2026-01-10')],
    file = {
      release: ['R'],
      claims: [{ quote: 'It is out', says: 'usable', text: 'it', makes: ['A'], on: '1999-01-01' }]
    }
  const got = audit(file, list, 'It is out', '2026-02-01').claims[0]
  assert.notEqual(got.is, 'holds')
  assert.equal(got.is, 'wrong')
  const noDate = audit(
    { claims: [{ quote: 'It is out', says: 'usable', text: 'it', makes: ['A'], on: '1999-01-01' }] },
    [ticket('A', null, done)],
    'It is out',
    '2026-02-01'
  ).claims[0]
  assert.notEqual(noDate.is, 'holds')
})

test('P0: released holds for a release-based project and for work shipped in January then reopened', () => {
  const done = { history: [['2026-01-01', 'todo'], ['2026-01-05', 'done']] },
    releaseProject = [ticket('A', null, done), ticket('R', '2026-01-10')],
    relClaim = audit(
      {
        release: ['R'],
        claims: [{ quote: 'It came out', says: 'released', text: 'it', makes: ['A'], on: '2026-01' }]
      },
      releaseProject,
      'It came out',
      '2026-02-01'
    ).claims[0]
  assert.equal(relClaim.is, 'holds')

  const reopenedTicket = ticket('A', '2026-01-10', {
    history: [
      ['2026-01-01', 'todo'],
      ['2026-01-10', 'done'],
      ['2026-02-01', 'doing']
    ]
  })
  const reopenedClaim = one(
    'It came out',
    { says: 'released', on: '2026-01', makes: ['A'] },
    [reopenedTicket]
  )
  assert.equal(reopenedClaim.is, 'holds')
})

test('P0: a problem stopping in-progress work is not described as built', () => {
  const doing = key =>
    ticket(key, null, {
      text: key === 'B' ? 'stuck on payment' : '',
      history: [
        ['2026-01-01', 'todo'],
        ['2026-01-05', 'doing']
      ]
    })
  const got = one(
    'It is out',
    { says: 'usable', makes: ['A'], breaks: ['B'], quotes: [['B', 'stuck on payment']] },
    [doing('A'), doing('B')]
  )
  assert.doesNotMatch(got.fact, /It was built|The work is finished/)
  assert.match(got.fact, /being worked on/i)
})

test('P0: count rejects duplicate of entries and detail claims cannot shadow real feature claims', () => {
  const list = [ticket('A', '2026-01-10'), ticket('B', '2026-01-10', { text: 'nobody can pay' })],
    text = 'Soon this. People pay. One works.',
    file = {
      claims: [
        { quote: 'Soon this', says: 'detail', text: 'a', against: [['B', 'nobody can pay']] },
        { quote: 'People pay', says: 'usable', text: 'a', makes: ['A'] },
        { quote: 'One works', says: 'count', counts: 'usable', number: 1, of: ['a'] }
      ]
    }
  const errors = checkClaims(
    {
      claims: [
        { quote: 'Soon this', says: 'detail', text: 'a', against: [['B', 'nobody can pay']] },
        { quote: 'People pay', says: 'usable', text: 'a', makes: ['A'] },
        { quote: 'One works', says: 'count', counts: 'usable', number: 1, of: ['a', 'a'] }
      ]
    },
    list,
    text
  )
  assert.ok(errors.some(x => /"of" names "a" more than once/.test(x)))
  const detailOnlyErrors = checkClaims(
    {
      claims: [
        { quote: 'Soon this', says: 'detail', text: 'only-detail', against: [['B', 'nobody can pay']] },
        { quote: 'One works', says: 'count', counts: 'usable', number: 1, of: ['only-detail'] }
      ]
    },
    list,
    'Soon this. One works.'
  )
  assert.ok(detailOnlyErrors.some(x => /which is no claim's "text"/.test(x)))
  const result = audit(file, list, text, '2026-02-01')
  assert.equal(result.claims[2].is, 'holds')
})

test('P0: release gate dates usable claims even when makes has an earlier shipped date', () => {
  const list = [
      ticket('A', '2026-01-05', { history: [['2026-01-01', 'done']] }),
      ticket('R', null, { history: [['2026-01-01', 'todo'], ['2026-01-10', 'done']] })
    ],
    got = audit(
      {
        release: ['R'],
        claims: [
          { quote: 'Out on 10 Jan', says: 'usable', on: '2026-01-10', text: 'a', makes: ['A'] },
          { quote: 'Out on 5 Jan', says: 'usable', on: '2026-01-05', text: 'b', makes: ['A'] }
        ]
      },
      list,
      'Out on 10 Jan. Out on 5 Jan.',
      '2026-02-01'
    )
  assert.equal(got.claims[0].is, 'holds')
  assert.equal(got.claims[1].is, 'wrong')
})

test('P0: updatePage handles an invalid day and keeps valid inline script syntax', () => {
  const list = [ticket('A', '2026-01-10')],
    a = audit(
      { claims: [{ quote: 'People pay', says: 'usable', text: 'a', makes: ['A'] }] },
      list,
      'People pay',
      'not-a-day'
    )
  a.day = '2026-02-31'
  const html = updatePage(a)
  assert.ok(!html.includes('Invalid Date'))
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Script(m[1]))
})
