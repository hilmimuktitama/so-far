import test from 'node:test'
import assert from 'node:assert/strict'
import { page as paragraph } from '../skills/already/scripts/paragraph.mjs'
import { progress, check as strict, fromJira, reopened, page, moments, closed, questions, toDesign, headingsOf } from '../skills/already/scripts/lens.mjs'
const check = (s, l, b) => strict({ promises: [['p', 'r']], ...s }, l, b)
const T = { G: { key: 'G', title: 'g', text: 'plumbing only', url: 'u', history: [['2026-01-01', 'todo'], ['2026-01-05', 'done']] }, M: { key: 'M', title: 'm', text: '', url: 'u', history: [['2026-01-01', 'todo'], ['2026-01-06', 'doing'], ['2026-01-08', 'done'], ['2026-01-10', 'todo']] }, R: { key: 'R', title: 'r', text: '', url: 'u', history: [['2026-01-01', 'todo'], ['2026-01-09', 'done']] }, X: { key: 'X', title: 'x', text: '', url: 'u', history: [['2026-01-01', 'dropped']] } }
const at = (r, d, rel = ['R']) => progress(r, T, rel, d).level
test('groundwork never makes a sentence true', () => assert.equal(at({ groundwork: ['G'] }, '2026-02-01'), 1))
test('progress follows the day, including a reopened ticket', () => { const r = { makes: ['M'], groundwork: ['G'] }; assert.deepEqual(['01-02', '01-05', '01-06', '01-08', '01-09'].map(d => at(r, '2026-' + d)), [0, 1, 2, 3, 4]); assert.equal(at(r, '2026-01-10'), 1); assert.ok(reopened(T.M, '2026-01-10')); assert.ok(!reopened(T.M, '2026-01-08')) })
test('a missing piece caps it, a dropped ticket does not count', () => { assert.equal(at({ makes: ['M'], missing: 'x' }, '2026-01-09'), 2); assert.equal(at({ makes: ['X'] }, '2026-02-01'), 0) })
test('the agent cannot invent tickets, quotes or a status, or leave tickets out', () => {
  const s = { title: 't', sentences: [{ text: 's', because: [{ text: 'r', counts: 'c', makes: ['M', 'NOPE'], quotes: [['G', 'it works']], status: 'done' }] }] }, e = check(s, Object.values(T)).join('\n')
  for (const x of ['no ticket NOPE', 'does not say "it works"', '"status" is not', 'R is not in the story']) assert.ok(e.includes(x), x) })
test('Jira: unknown status names fall back to the category, and won’t do is not done', () => {
  const j = (n, c, res) => ({ key: n, fields: { summary: n, status: { name: n, statusCategory: { key: c } }, resolution: res && { name: res }, created: '2026-01-01T0', updated: '2026-01-02T0' } })
  assert.deepEqual(fromJira({ issues: [j('Bereit', 'new'), j('Läuft', 'indeterminate'), j('Fertig', 'done', 'Done'), j('Zu', 'done', "Won't Do")] }, 's').map(t => t.history.at(-1)[1]), ['todo', 'doing', 'done', 'dropped']) })
test('ticket text cannot break out of the page', () => { const h = page({ title: '</script><b>', sentences: [], aside: {} }, [{ ...T.G, title: '</script><img>' }], '2026-01-01'); assert.equal(h.split('</script>').length, 2); assert.ok(!h.includes('<img>') && !h.includes('<b>"')) })

const F = { ...T, S: { key: 'S', title: 's', text: '', url: 'u', shipped: '2026-01-20', history: [['2026-01-12', 'todo'], ['2026-01-15', 'done']] }, B: { key: 'B', title: 'b', text: '', url: 'u', history: [['2026-01-22', 'todo'], ['2026-01-25', 'done']] }, E: { key: 'E', title: 'e', text: '', url: 'u', history: [['2026-01-01', 'todo'], ['2026-01-14', 'done']] } }
test('finished: usable only once the version is out, and never for a ticket in no version', () => { const w = d => progress({ makes: ['S'] }, F, [], d).word; assert.deepEqual(['01-05', '01-12', '01-15', '01-20'].map(d => w('2026-' + d)), ['no ticket yet', 'not started', 'built', 'usable']); assert.equal(progress({ makes: ['R'] }, F, [], '2026-02-01').word, 'built') })
test('finished: work that was dropped says so', () => assert.equal(progress({ makes: ['X'] }, F, [], '2026-02-01').word, 'dropped'))
test('finished: a reported problem is counted while open and does not undo a release', () => { const p = d => { const { level, trouble } = progress({ makes: ['S'], trouble: ['B'] }, F, [], '2026-01-' + d); return [level, trouble] }; assert.deepEqual([p('21'), p('23'), p('26')], [[4, 0], [4, 1], [4, 0]]) })
test('finished: the day the epic closed and the days sentences came true are separate', () => { const s = { closes: 'E', sentences: [{ text: 's', because: [{ makes: ['S'] }] }] }; assert.equal(closed(s, F, '2026-01-13'), null); assert.equal(closed(s, F, '2026-02-01'), '2026-01-14'); assert.deepEqual(moments(s, F, '2026-02-01'), [['2026-01-15', 0, 0, 3], ['2026-01-20', 0, 3, 4]]) })
test('Jira: release dates and tickets that left the epic are read', () => {
  const j = (key, moves, v) => ({ key, fields: { summary: key, status: { name: 'Done', statusCategory: { key: 'done' } }, resolution: { name: 'Fixed' }, created: '2026-01-01T0', updated: '2026-01-02T0', resolutiondate: '2026-01-02T0', fixVersions: v }, changelog: { histories: moves.map(([d, a, b]) => ({ created: d, items: [{ field: 'Parent', fromString: a, toString: b }] })) } })
  const [a, b] = fromJira({ issues: [j('A', [['2026-01-03T0', 'E', null], ['2026-01-03T1', null, 'F']], [{ released: true, releaseDate: '2026-03-01' }, { released: true, releaseDate: '2026-02-01' }, { released: false, releaseDate: '2025-01-01' }]), j('B', [['2026-01-03T0', 'E', null], ['2026-01-04T0', null, 'E']], [])] }, 's')
  assert.deepEqual([a.shipped, a.left, b.shipped, b.left], ['2026-02-01', { E: '2026-01-03' }, undefined, undefined]) })
test('a problem that stops the promise removes the bold until it is fixed, and needs a quote', () => {
  const p = d => { const { level, word } = progress({ makes: ['S'], breaks: ['B'] }, F, [], '2026-01-' + d); return [level, word] }
  assert.deepEqual([p('21'), p('23'), p('26')], [[4, 'usable'], [2, 'broken'], [4, 'usable']])
  const s = { title: 't', sentences: [{ text: 's', because: [{ text: 'r', counts: 'c', makes: ['S'], breaks: ['B'] }] }] }; assert.ok(check(s, [F.S, F.B]).join().includes('quote the part of B')) })
test('it stays one paragraph', () => { const s = n => ({ title: 't', sentences: Array(n).fill({ text: 'one two', because: [{ text: 'r', counts: 'c', makes: ['S'] }] }) }); assert.deepEqual(check(s(7), [F.S]), []); assert.ok(check(s(8), [F.S])[0].includes('at most 7')) })
test('earlier promises cannot be reworded or dropped quietly', () => {
  const s = (text, more = {}, top = {}) => ({ title: 't', sentences: [{ text, ...more, because: [{ text: 'r', counts: 'c', makes: ['S'] }] }], ...top }), old = s('big promise'), e = { text: 'big promise', until: '2026-02-01', why: 'w' }
  assert.ok(check(s('small promise'), [F.S], old)[0].includes('was promised before')); assert.deepEqual(check(s('small promise', { was: [e] }), [F.S], old), []); assert.deepEqual(check(s('other', {}, { gone: [e] }), [F.S], old), []); assert.ok(check(s('other'), [F.S], s('other', {}, { gone: [e] })).length) })
test('the paragraph marks what nobody is on and what has a known problem', async () => {
  const { data } = await import('../skills/already/scripts/paragraph.mjs'), s = { title: 't', sentences: [{ text: 'a', because: [{ text: 'r', counts: 'c', makes: ['S'], trouble: ['B'] }] }, { text: 'b', because: [{ text: 'r', counts: 'c', missing: 'x', gap: 'g' }] }] }
  const at = d => data(s, [F.S, F.B], d).frames.at(-1).s.map(x => [x.level, x.r[0].gap, x.r[0].known, x.r[0].since]); assert.deepEqual(at('2026-01-23'), [[4, null, true, '2026-01-20'], [0, 'g', false, undefined]]); assert.equal(at('2026-01-26')[0][2], false) })
test('a sentence can set the scene without promising anything, but not hide a promise', () => {
  const real = { text: 'now it works', because: [{ text: 'r', counts: 'c', makes: ['S'] }] }, sc = { text: 'once it did not', scene: true }, c = (...s) => check({ title: 't', sentences: s }, [F.S]).join()
  assert.equal(c(sc, real), ''); assert.ok(c({ ...real, scene: true }, real).includes('no reasons')); assert.ok(c(sc, sc, sc, real).includes('At most 2')); assert.ok(c(sc).includes('promises nothing'))
  assert.deepEqual(moments({ sentences: [sc, real] }, F, '2026-02-01').map(m => m[1]), [1, 1]) })
test('a gap has a short name', () => { const c = gap => check({ title: 't', sentences: [{ text: 's', because: [{ text: 'r', counts: 'c', missing: 'x', gap }] }] }, []).join(); assert.equal(c('refunds'), ''); assert.ok(c().includes('name the gap')); assert.ok(c('a b c d e f g h i j k').includes('name the gap')) })
test('a fixed problem still counts until the fix is out', () => {
  const at = (b, d) => progress({ makes: ['S'], breaks: ['Z'] }, { ...F, Z: { ...F.B, ...b } }, [], '2026-02-' + d).word
  assert.equal(at({ unreleased: true }, '01'), 'broken'); assert.equal(at({ shipped: '2026-02-10' }, '01'), 'broken'); assert.equal(at({ shipped: '2026-02-10' }, '10'), 'usable'); assert.equal(at({}, '01'), 'usable') })
test('Linear: states, reviews, cancelled work and today winning over history', async () => {
  const { fromLinear } = await import('../skills/already/scripts/linear.mjs'), st = (name, type) => ({ name, type }), i = (state, history = [], more = {}) => ({ identifier: 'L-1', url: 'u', title: 't', description: 'd', createdAt: '2026-01-01T0', updatedAt: '2026-01-09T0', state, history: { nodes: history }, labels: { nodes: [] }, comments: { nodes: [{ body: 'note' }] }, ...more })
  const h = (d, a, b) => ({ createdAt: `2026-01-0${d}T0`, fromState: a, toState: b }), todo = st('Todo', 'unstarted'), rev = st('In Review', 'started'), done = st('Done', 'completed')
  assert.deepEqual(fromLinear([i(done, [h(5, rev, done), { createdAt: '2026-01-04T0' }, h(3, todo, rev)])])[0].history, [['2026-01-01', 'todo'], ['2026-01-03', 'review'], ['2026-01-05', 'done']])
  assert.deepEqual(fromLinear([i(st('Canceled', 'canceled'), [], { canceledAt: '2026-01-07T0' })])[0].history.at(-1), ['2026-01-07', 'dropped']); assert.equal(fromLinear([i(todo)])[0].text, 'd\n\nnote') })
test('stuck work is named while its ticket is open', async () => {
  const { data } = await import('../skills/already/scripts/paragraph.mjs'), s = { title: 't', sentences: [{ text: 'a', because: [{ text: 'r', counts: 'c', makes: ['S'], stuck: [['B', 'the contract']] }] }] }
  const at = d => data(s, [F.S, F.B], d).frames.at(-1).s[0].r[0].stuck; assert.deepEqual(at('2026-01-23'), ['the contract']); assert.deepEqual(at('2026-01-26'), []) })
test('every promise is carried by a reason, and stays', () => {
  const s = promises => ({ title: 't', promises, sentences: [{ text: 's', because: [{ text: 'r', counts: 'c', makes: ['S'] }] }] }), c = (p, b) => strict(s(p), [F.S], b).join()
  assert.equal(c([['pay', 'r'], ['refund', 'r']]), ''); assert.ok(c().includes('List every promise')); assert.ok(c([['pay', 'nope']]).includes('"pay" is not in the story'))
  assert.ok(c([['pay', 'r']], s([['pay', 'r'], ['refund', 'r']])).includes('"refund" was promised before')); assert.deepEqual(strict({ ...s([['pay', 'r']]), gone: [{ text: 'refund', until: '2026-01-01', why: 'w' }] }, [F.S], s([['refund', 'r']])), []) })
test('no part of the design is skipped in silence', () => {
  const h = headingsOf('# Goals\n## Pay\n# Inside\n## Tables\n```\n# a comment\n```\n'), s = design => strict({ title: 't', promises: [['pay', 'r', 'S']], design, sentences: [{ text: 's', because: [{ text: 'r', counts: 'c', makes: ['S'] }] }] }, [F.S], undefined, h).join()
  assert.deepEqual(h.map(x => [x.name, x.under]), [['Goals', []], ['Pay', ['Goals']], ['Inside', []], ['Tables', ['Inside']]])
  assert.equal(s({ Goals: 'pay', Inside: 'not: nobody sees it' }), ''); assert.ok(s({ Pay: 'pay' }).includes('does not mention: "Goals", "Inside", "Tables"')); assert.ok(s({ Goals: 'fly', Inside: 'not: x' }).includes('"fly" is not in "promises"')); assert.ok(s({ Goals: 'pay', Inside: 'not:' }).includes('and why')); assert.ok(s({ Goals: 'pay', Inside: 'not: x', Gone: 'pay' }).includes('no heading "Gone"')) })
test('a design keeps its headings, and code in it does not make new ones', () => {
  const md = toDesign('<h1>Goals &amp; more</h1><p>a&nbsp;b</p><h2><span>Pay</span></h2><ac:plain-text-body><![CDATA[# not a heading\nif a < b]]></ac:plain-text-body><p>end</p><script># no</script>')
  assert.deepEqual(headingsOf(md).map(x => x.name), ['Goals & more', 'Pay']); assert.ok(md.includes('a b') && md.includes('if a < b\n') && !md.includes('# no\n')); assert.equal(toDesign(JSON.stringify({ body: { storage: { value: '<h1>X</h1>' } } })), '# X\n') })
test('code asks about what it cannot judge, and only that', () => {
  const L = [{ ...F.S, text: '' }, { ...F.B, key: 'O', title: 'odd', text: 'after S it fails', history: [['2026-01-22', 'todo']] }, { ...F.B, key: 'C', title: 'closed', text: '' }], r = n => ({ text: 'r' + n, counts: 'c', makes: ['S'] })
  const q = (s, h) => questions({ title: 't', ...s }, L, '2026-02-01', h).join('\n'), one = { sentences: [{ text: 's', because: [r(1)] }], promises: [['p', 'r1']], aside: { O: 'x', C: 'x' } }, a = q(one, headingsOf('# A\n## B'))
  for (const x of ['O odd', 'O odd is open and mentions S', 'C closed', '"p"']) assert.ok(a.includes(x), x)
  assert.ok(!a.includes('reasons. Is it')); assert.ok(q({ sentences: [{ text: 's', because: [1, 2, 3, 4, 5].map(r) }] }).includes('carries 5 reasons')); assert.ok(!q({ ...one, promises: [['p', 'r1', 'S']] }).includes('no ticket is named'))
  assert.ok(q({ ...one, design: { A: 'not: x' } }, headingsOf('# A\n## B')).includes('Left out together')); assert.ok(q(one).includes('no design.md'))
  assert.ok(strict({ title: 't', promises: [['p', 'r1', 'C']], sentences: one.sentences, aside: { O: 'x', C: 'x' } }, L).join().includes('names C')) })
test('colour comes from open tickets: red for what stops it, amber for what could go wrong', async () => {
  const { data } = await import('../skills/already/scripts/paragraph.mjs'), at = (r, d = '2026-01-23') => { const x = data({ title: 't', sentences: [{ text: 'a', because: [{ text: 'r', counts: 'c', makes: ['S'], ...r }] }] }, [F.S, F.B], d).frames.at(-1).s[0].r[0]; return x.tone }
  const risk = [['B', 'it can crash']]; assert.equal(at({ trouble: ['B'] }), ''); assert.equal(at({ trouble: ['B'], risk }), 'care'); assert.equal(at({ breaks: ['B'], risk }), 'stop'); assert.equal(at({ stuck: [['B', 'x']] }), 'stop'); assert.equal(at({ trouble: ['B'], risk }, '2026-01-26'), '')
  const c = r => check({ title: 't', sentences: [{ text: 's', because: [{ text: 'r', counts: 'c', makes: ['S'], ...r }] }] }, [F.S, { ...F.B, text: 'it crashed' }]).join()
  assert.equal(c({ trouble: ['B'], risk, quotes: [['B', 'it crashed']] }), ''); assert.ok(c({ trouble: ['B'], risk }).includes('shows the risk')); assert.ok(c({ groundwork: ['B'], risk, quotes: [['B', 'it crashed']] }).includes('also belongs in')) })
test('Jira: finished work without a version goes out with its epic, and nothing else does', () => {
  const j = (key, day, v, more = {}) => ({ key, fields: { summary: key, status: { name: 'Done', statusCategory: { key: 'done' } }, resolution: { name: 'Fixed' }, created: '2026-01-01T0', updated: day + 'T0', resolutiondate: day + 'T0', fixVersions: v, ...more } }), out = [{ name: '1', released: true, releaseDate: '2026-03-01' }]
  const t = Object.fromEntries(fromJira({ issues: [j('E-1', '2026-02-20', out), j('E-2', '2026-02-10', [], { parent: { key: 'E-1' } }), j('E-3', '2026-02-10', [{ name: 'NA', released: false }], { customfield_1: 'E-1' }), j('E-4', '2026-03-05', [], { parent: { key: 'E-1' } }), j('E-5', '2026-02-10', [{ name: '2', released: false }], { parent: { key: 'E-1' } }), j('E-6', '2026-02-10', [])] }, 's').map(x => [x.key, x]))
  assert.deepEqual(['E-1', 'E-2', 'E-3', 'E-4', 'E-5', 'E-6'].map(k => [t[k].shipped, t[k].with]), [['2026-03-01', undefined], ['2026-03-01', 'E-1'], ['2026-03-01', 'E-1'], [undefined, undefined], [undefined, undefined], [undefined, undefined]]); assert.ok(t['E-5'].unreleased) })
test('a release ticket counts from the day it is out, not the day it is closed', () => { const w = d => progress({ makes: ['R'] }, F, ['S'], '2026-01-' + d).word; assert.deepEqual([w('16'), w('20')], ['built', 'usable']) })
test('code asks when a rare bug or a small detail takes the bold away', () => {
  const O = { ...F.B, key: 'O', title: 'odd', history: [['2026-01-22', 'todo']] }, r = (text, more = {}) => ({ text, counts: 'c', makes: ['S'], ...more }), q = (...because) => questions({ title: 't', sentences: [{ text: 'big', because }] }, [F.S, O], '2026-02-01').join('\n')
  assert.ok(q(r('a', { breaks: ['O'] })).includes('every time?')); assert.ok(!q(r('a', { trouble: ['O'] })).includes('every time?'))
  assert.ok(q(r('a'), r('b', { missing: 'x' })).includes('is light only because of: "b"')); assert.ok(!q(r('a'), r('b')).includes('light only')); assert.ok(!q(r('b', { missing: 'x' })).includes('light only')) })
test('both pages say first that AI can make mistakes', () => { for (const make of [page, paragraph]) { const h = make({ title: 't', sentences: [], aside: {} }, [T.G], '2026-01-01'), body = h.slice(h.search(/<body|<main/)); assert.ok(body.replace(/<[^>]+>/g, '').trim().startsWith('AI can make mistakes.')); assert.ok(!h.includes('*AI can make mistakes')) } })
test('Jira: ADF descriptions and comments are flattened to plain text for quotes', () => {
  const adf = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'First line' }, { type: 'hardBreak' }, { type: 'text', text: 'Second line with ' }, { type: 'mention', attrs: { text: '@team' } }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'item one' }] }] }] }
    ]
  }
  const commentAdf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Comment says every saved card fails' }] }] }
  const issue = {
    key: 'ADF-1',
    fields: {
      summary: 'ADF issue',
      description: adf,
      comment: { comments: [{ body: commentAdf }, { body: 'Plain text note' }] },
      status: { name: 'Open', statusCategory: { key: 'new' } },
      created: '2026-01-01T00:00:00Z',
      updated: '2026-01-02T00:00:00Z'
    }
  }
  const [t] = fromJira({ issues: [issue] }, 'https://example.invalid')
  assert.ok(t.text.includes('First line\nSecond line with @team'))
  assert.ok(t.text.includes('- item one'))
  assert.ok(t.text.includes('Comment says every saved card fails'))
  assert.ok(t.text.includes('Plain text note'))
  const s = { title: 't', promises: [['p', 'r']], sentences: [{ text: 's', because: [{ text: 'r', counts: 'c', makes: ['ADF-1'], quotes: [['ADF-1', 'every saved card fails']] }] }] }
  assert.deepEqual(strict(s, [t]), [])
})
test('paragraph page keeps paragraph centered with coloured text and hidden drawers', async () => {
  const { data } = await import('../skills/already/scripts/paragraph.mjs')
  const h = paragraph({ title: 'My <b>Project</b>', sentences: [], aside: {} }, [T.G], '2026-01-01')
  assert.ok(h.includes('accent-color:currentColor'))
  assert.ok(h.includes('em{font-weight:var(--light)'))
  assert.ok(h.includes('<span id="meta-line">My &lt;b>Project&lt;/b> · <span id="asof"></span></span>'))
  assert.ok(h.includes('id="more"'))
  assert.ok(h.includes("'Red'), ' is stopped.'") && h.includes("'Amber'), ' has a risk.'"))
  assert.ok(h.includes('aria-live="polite"'))
  assert.ok(h.includes("el('span', 'join'"))
  assert.ok(h.includes('and ${rest.length} more.'))
  assert.ok(h.includes('.stop,.ask.stop{color:var(--stop)}'))
  assert.ok(h.includes('.care,.ask.care{color:var(--care)}'))
  assert.ok(h.includes('<div id="bar"></div>') && h.includes('<div id="drawer" hidden>'))
  assert.ok(h.includes('color-mix(in srgb,currentColor 20%,transparent)'))
  // Data check: a bold sentence with risk (care) and a bold sentence with uncoloured trouble (known) both stay distinguishable.
  const B2 = { ...F.B, key: 'B2', text: 'minor issue' }
  const S2 = { ...F.S, key: 'S2' }
  const story = {
    title: 't',
    sentences: [
      { text: 'a', because: [{ text: 'r1', counts: 'c', makes: ['S'], trouble: ['B'], risk: [['B', 'bad']], quotes: [['B', 'b']] }] },
      { text: 'b', because: [{ text: 'r2', counts: 'c', makes: ['S2'], trouble: ['B2'] }] }
    ]
  }
  const f = data(story, [F.S, S2, F.B, B2], '2026-01-23').frames.at(-1).s
  assert.equal(f[0].level, 4); assert.equal(f[0].r[0].tone, 'care'); assert.equal(f[0].r[0].known, true)
  assert.equal(f[1].level, 4); assert.equal(f[1].r[0].tone, ''); assert.equal(f[1].r[0].known, true)
})
test('all examples pass check and match expected states', async () => {
  const { open, sentence } = await import('../skills/already/scripts/lens.mjs')
  const { data } = await import('../skills/already/scripts/paragraph.mjs')
  for (const name of ['finished', 'in-progress', 'checkout']) {
    const { list, story, headings } = open(`examples/${name}/tickets.json`, `examples/${name}/story.json`)
    assert.deepEqual(strict(story, list, undefined, headings), [], `${name} should pass check`)
  }
  // Finished example timeline regression
  const fin = open('examples/finished/tickets.json', 'examples/finished/story.json')
  const finT = Object.fromEntries(fin.list.map(t => [t.key, t]))
  assert.equal(fin.day, '2026-11-04')
  assert.equal(closed(fin.story, finT, fin.day), '2024-08-15')
  const finReal = fin.story.sentences.filter(s => !s.scene)
  assert.equal(finReal.filter(s => sentence(s, finT, fin.story.release ?? [], '2024-08-15') === 4).length, 0)
  const nov = finReal.map(s => sentence(s, finT, fin.story.release ?? [], '2024-11-12'))
  assert.ok(nov.some(l => l === 4) && nov.some(l => l < 4), '2024-11-12 should mix bold and light sentences')
  // In-progress example: nothing usable yet
  const prog = open('examples/in-progress/tickets.json', 'examples/in-progress/story.json')
  const progT = Object.fromEntries(prog.list.map(t => [t.key, t]))
  assert.equal(prog.story.sentences.filter(s => !s.scene && sentence(s, progT, prog.story.release ?? [], prog.day) === 4).length, 0)
  // Checkout example: mixed bold + light with stop, care, uncoloured known problem, and gap
  const co = open('examples/checkout/tickets.json', 'examples/checkout/story.json')
  const coFrame = data(co.story, co.list, co.day).frames.at(-1).s.filter(s => !s.scene)
  assert.equal(coFrame.filter(s => s.level === 4).length, 2)
  assert.equal(coFrame.filter(s => s.level < 4).length, 2)
  assert.ok(coFrame.some(s => s.level === 4 && s.r.some(r => r.tone === 'care')))
  assert.ok(coFrame.some(s => s.level === 4 && s.r.every(r => !r.tone) && s.r.some(r => r.known)))
  assert.ok(coFrame.some(s => s.level < 4 && s.r.some(r => r.tone === 'stop')))
  assert.ok(coFrame.some(s => s.level < 4 && s.r.some(r => r.gap)))
})
