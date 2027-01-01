import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  checkTickets,
  classifyState,
  fromRecords,
  normalizeDay,
  normalizeState,
  parseCsv
} from '../skills/so-far/scripts/lens.mjs'

const root = join(import.meta.dirname, '..')
const lensCli = join(root, 'skills/so-far/scripts/lens.mjs')

test('parseCsv handles BOM, quoted commas, newlines, and escaped quotes', () => {
  const csv =
    '\uFEFFKey,Title,Status,Description,Created,Updated,Shipped,Assignee\r\n' +
    'N-1,"Save cards, fast",Done,"Line one\n""Quoted"" line",2026-01-01,2026-01-10,2026-01-15,Alice\r\n' +
    'N-2,Split refunds,Backlog,Not started yet,2026-01-02,2026-01-02,,Unassigned\r\n'
  const rows = parseCsv(csv)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].Title, 'Save cards, fast')
  assert.equal(rows[0].Description, 'Line one\n"Quoted" line')
  const tickets = fromRecords(rows, { urlPrefix: 'https://notion.example/' })
  assert.equal(tickets[0].key, 'N-1')
  assert.equal(tickets[0].url, 'https://notion.example/N-1')
  assert.equal(tickets[0].assigned, true)
  assert.equal(tickets[0].shipped, '2026-01-15')
  assert.deepEqual(tickets[0].history, [
    ['2026-01-01', 'todo'],
    ['2026-01-10', 'done']
  ])
  assert.equal(tickets[1].assigned, false)
  assert.deepEqual(tickets[1].history, [['2026-01-02', 'todo']])
})

test('fromRecords handles GitLab JSON, Trello boards, and custom mapped trackers', () => {
  // GitLab-style JSON
  const gitlab = fromRecords([
    {
      iid: 42,
      web_url: 'https://gitlab.example/p/-/issues/42',
      title: 'Add receipts',
      description: 'PDF link',
      state: 'closed',
      assignees: [{ name: 'Bob' }],
      labels: ['billing'],
      created_at: '2026-01-01T10:00:00Z',
      updated_at: '2026-01-09T00:00:00Z',
      closed_at: '2026-01-08T00:00:00Z',
      milestone: { title: 'v2', state: 'open' }
    }
  ])
  assert.equal(gitlab[0].key, '42')
  assert.equal(gitlab[0].url, 'https://gitlab.example/p/-/issues/42')
  assert.equal(gitlab[0].assigned, true)
  assert.equal(gitlab[0].unreleased, true)
  assert.deepEqual(gitlab[0].history, [
    ['2026-01-01', 'todo'],
    ['2026-01-08', 'done']
  ])

  // Trello board JSON (lists + cards)
  const trello = fromRecords({
    lists: [
      { id: 'L1', name: 'In Progress' },
      { id: 'L2', name: 'Ready for QA' }
    ],
    cards: [
      {
        idShort: 7,
        shortUrl: 'https://trello.com/c/abc',
        name: 'Express wallet',
        desc: 'Guest flow',
        idList: 'L1',
        dateLastActivity: '2026-01-05T00:00:00Z',
        idMembers: ['m1'],
        labels: [{ name: 'checkout' }]
      },
      {
        idShort: 8,
        shortUrl: 'https://trello.com/c/def',
        name: 'Verify refunds',
        desc: '',
        idList: 'L2',
        dateLastActivity: '2026-01-06T00:00:00Z',
        idMembers: [],
        labels: []
      }
    ]
  })
  assert.equal(trello[0].key, '7')
  assert.equal(trello[0].history.at(-1)[1], 'doing')
  assert.equal(trello[0].assigned, true)
  assert.equal(trello[1].history.at(-1)[1], 'review')
  assert.equal(trello[1].assigned, false)

  // Custom nested tracker with map.json
  const custom = fromRecords(
    {
      records: [
        {
          code: 'C-9',
          subject: 'Custom item',
          workflow: { stage: 'Cut from scope' },
          meta: { owner: 'Sam', opened: 1767225600 }
        }
      ]
    },
    {
      fields: {
        key: 'code',
        title: 'subject',
        status: 'workflow.stage',
        assigned: 'meta.owner',
        created: 'meta.opened'
      },
      states: { 'Cut from scope': 'dropped' },
      urlPrefix: 'https://custom.example/'
    }
  )
  assert.equal(custom[0].key, 'C-9')
  assert.equal(custom[0].history[0][0], '2026-01-01')
  assert.equal(custom[0].history[0][1], 'dropped')
  assert.equal(custom[0].assigned, true)
  assert.equal(custom[0].url, 'https://custom.example/C-9')
})

test('normalizeDay and normalizeState handle common date and workflow variants', () => {
  assert.equal(normalizeDay('2026/02/14'), '2026-02-14')
  assert.equal(normalizeDay('Feb 14, 2026'), '2026-02-14')
  assert.equal(normalizeDay('01/05/2026'), '2026-01-05')
  assert.equal(normalizeDay('18/02/2026'), '2026-02-18')
  assert.equal(normalizeDay('Feb 14, 2026 → Feb 20, 2026'), '2026-02-14')
  assert.equal(normalizeDay('Jan 5, 2026 UTC'), '2026-01-05')
  assert.equal(normalizeDay(Date.UTC(2026, 2, 1)), '2026-03-01')
  assert.equal(normalizeDay('2026-02-31'), null)
  assert.equal(normalizeDay('February 29, 2026'), null)
  assert.equal(normalizeDay('0'), null)
  assert.equal(normalizeDay('18-02-2026'), '2026-02-18')
  assert.equal(normalizeDay('1767225600000'), '2026-01-01')
  assert.equal(normalizeDay(1e20), null)
  assert.equal(normalizeDay('not a date'), null)
  // State classification: negations, emoji/suffixes, and prototype safety
  assert.equal(normalizeState('Not Started'), 'todo')
  assert.equal(normalizeState('Not Ready for QA'), 'todo')
  assert.equal(normalizeState('Not in progress'), 'todo')
  assert.equal(normalizeState('Unstarted'), 'todo')
  assert.equal(normalizeState('Selected for Development'), 'todo')
  assert.equal(normalizeState('Ready for Build'), 'todo')
  assert.equal(normalizeState('Unverified'), 'todo')
  assert.equal(normalizeState('opened'), 'todo')
  assert.equal(normalizeState('toString'), 'todo')
  assert.equal(normalizeState('constructor'), 'todo')
  assert.equal(normalizeState('__proto__'), 'todo')
  assert.equal(normalizeState('✅ Done'), 'done')
  assert.equal(normalizeState('COMPLETE'), 'done')
  assert.equal(normalizeState('Done (blocked)'), 'doing')
  assert.equal(normalizeState('Removed'), 'dropped')
  assert.equal(normalizeState('Done (v1.2)'), 'done')
  assert.equal(normalizeState('Closed - Fixed'), 'done')
  assert.equal(normalizeState('🚀 Shipped'), 'done')
  assert.equal(normalizeState('Ready for QA'), 'review')
  assert.equal(normalizeState('In Development'), 'doing')
  assert.equal(normalizeState('Closed', {}, "Won't Do"), 'dropped')
  assert.equal(normalizeState('Parked', { parked: 'dropped' }), 'dropped')
})

test('parseCsv and fromRecords handle semicolon CSV, Trello archived, GitLab labels/active milestone, ADO dotted fields, and empty objects', () => {
  const semi = parseCsv('key;title;status;created\r\nS-1;Foo "bar" baz;✅ Done;2026-01-01\r\n')
  assert.equal(semi[0].title, 'Foo "bar" baz')
  assert.equal(fromRecords(semi)[0].history[0][1], 'done')

  // Trello archived card on non-done list becomes dropped; orphan closed card becomes done
  const trello = fromRecords({
    lists: [{ id: 'l1', name: 'To Do' }],
    cards: [
      { idShort: 1, name: 'Archived', idList: 'l1', closed: true },
      { idShort: 2, name: 'Orphan', closed: true }
    ]
  })
  assert.equal(trello[0].history.at(-1)[1], 'dropped')
  assert.equal(trello[1].history.at(-1)[1], 'done')

  // GitLab active milestone, duplicate label, and workflow label
  const gl = fromRecords([
    {
      iid: 1,
      title: 'A',
      state: 'closed',
      labels: ['duplicate'],
      created_at: '2026-01-01T00:00:00Z',
      closed_at: '2026-01-02T00:00:00Z'
    },
    {
      iid: 2,
      title: 'B',
      state: 'closed',
      labels: [],
      milestone: { state: 'active' },
      created_at: '2026-01-01T00:00:00Z',
      closed_at: '2026-01-02T00:00:00Z'
    },
    {
      iid: 3,
      title: 'C',
      state: 'opened',
      labels: ['workflow::in review'],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z'
    }
  ])
  assert.equal(gl[0].history.at(-1)[1], 'dropped')
  assert.equal(gl[1].unreleased, true)
  assert.equal(gl[2].history.at(-1)[1], 'review')

  // Azure DevOps { value: [...] } with literal dots in field names + empty assignee object
  const ado = fromRecords(
    {
      value: [{ id: 9, fields: { 'System.Title': 'ADO work', 'System.State': 'Active', 'System.AssignedTo': {} } }, {}]
    },
    {
      fields: {
        key: 'id',
        title: 'fields.System.Title',
        status: 'fields.System.State',
        assigned: 'fields.System.AssignedTo'
      }
    }
  )
  assert.equal(ado.length, 1)
  assert.equal(ado[0].title, 'ADO work')
  assert.equal(ado[0].history.at(-1)[1], 'doing')
  assert.equal(ado[0].assigned, false)
  assert.deepEqual(fromRecords({}), [])
  assert.deepEqual(fromRecords({ data: { id: 1, title: 'single' } }).length, 1)
})

test('checkTickets validates tickets.json and CLI from-csv / from-json / check-tickets work end to end', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ingest-test-')))
  t.after(() => rmSync(dir, { recursive: true }))

  const csvPath = join(dir, 'board.csv')
  writeFileSync(
    csvPath,
    'ID,Name,Stage,Created,Updated,Notes\nT-1,Pay with card,Done,2026-01-01,2026-01-10,Works end to end\nT-2,Refunds,MysteryStage,2026-01-03,2026-01-09,\n'
  )
  const fromCsvOut = execFileSync(process.execPath, [lensCli, 'from-csv', csvPath], { cwd: dir, encoding: 'utf8' })
  assert.ok(fromCsvOut.includes('2 tickets -> tickets.json.'))
  assert.ok(fromCsvOut.includes('unrecognized statuses mapped to "todo": "MysteryStage"'))
  assert.ok(fromCsvOut.includes('No ticket has a "shipped" date'))

  const ticketsPath = join(dir, 'tickets.json')
  const checkOut = execFileSync(process.execPath, [lensCli, 'check-tickets', ticketsPath], {
    cwd: dir,
    encoding: 'utf8'
  })
  assert.ok(checkOut.includes('2 tickets. Fine.'))

  const saved = JSON.parse(readFileSync(ticketsPath, 'utf8'))
  assert.equal(saved.tickets.length, 2)

  // Invalid tickets.json fails check-tickets with clear errors (including impossible calendar date)
  const badPath = join(dir, 'bad.json')
  writeFileSync(
    badPath,
    JSON.stringify([
      { key: 'X-1', title: 'a', history: [['2026-02-31', 'todo']] },
      { key: 'X-1', title: '', history: [] }
    ])
  )
  const badRes = spawnSync(process.execPath, [lensCli, 'check-tickets', badPath], { encoding: 'utf8' })
  assert.equal(badRes.status, 1)
  assert.ok(badRes.stderr.includes('invalid date "2026-02-31"'))
  assert.ok(badRes.stderr.includes('duplicate ticket key'))
  assert.ok(badRes.stderr.includes('missing "title"'))
  assert.ok(badRes.stderr.includes('history needs at least one'))

  const { errors } = checkTickets([
    { key: 'OK-1', title: 'ok', text: 'desc', history: [['2026-01-01', 'done']], shipped: 'bad-date' }
  ])
  assert.ok(errors.some(e => e.includes('invalid shipped date')))
  const { notes } = checkTickets([
    { key: 'W-1', title: 'wai', text: 'desc', labels: ['Working as Intended'], history: [['2026-01-01', 'done']] }
  ])
  assert.ok(notes.some(n => n.includes('non-fix label')))
})

test('tracker ingestion edge cases: TZ-safe dates, API errors, GraphQL, ClickUp/ADO, scoped labels, empty checkTickets', () => {
  const tokyoDay = execFileSync(
    process.execPath,
    [
      '-e',
      `import { normalizeDay } from ${JSON.stringify('file://' + lensCli)}; console.log(normalizeDay('14-Feb-2026'))`
    ],
    { env: { ...process.env, TZ: 'Asia/Tokyo' }, encoding: 'utf8' }
  ).trim()
  assert.equal(tokyoDay, '2026-02-14')
  assert.equal(normalizeDay('29 February 2026'), null)
  assert.equal(normalizeDay('14.02.2026'), '2026-02-14')
  assert.equal(normalizeDay(-1), null)
  assert.equal(normalizeDay(2026), null)

  assert.equal(normalizeState('in-progress'), 'doing')
  assert.equal(normalizeState('Not-in-QA'), 'todo')
  assert.equal(normalizeState('In Progress (Not-in-QA)'), 'doing')
  assert.equal(normalizeState('Closed (reopened)'), 'todo')
  assert.equal(normalizeState('Done - Pending Deploy'), 'done')
  assert.equal(normalizeState('Shipped v1.2'), 'done')
  assert.equal(normalizeState('Reopened', {}, "Won't Fix"), 'todo')

  assert.throws(() => fromRecords({ error: 'unauthorized', items: [] }), /API error/)
  assert.throws(() => fromRecords({ message: 'Not Found' }), /API error/)

  const gql = fromRecords({
    data: {
      issues: {
        nodes: [
          {
            id: 'G-1',
            title: 'GraphQL item',
            state: 'Done',
            createdAt: '2026-01-01T00:00:00Z',
            closedAt: '2026-01-05T00:00:00Z'
          }
        ]
      }
    }
  })
  assert.equal(gql[0].key, 'G-1')
  assert.equal(gql[0].history.at(-1)[1], 'done')

  const meta = {}
  const items = fromRecords(
    [
      {
        id: { key: 'CU-1' },
        task_name: 'Deploy API',
        task_content: 'Body',
        Comments: 'Verified',
        status: { status: 'in progress' },
        date_created: '2026-01-01',
        parent_id: 'EPIC-1',
        assignee: 'N/A'
      },
      {
        key: 'L-1',
        title: 'Scoped dup',
        status: 'Closed',
        labels: ['status:duplicate'],
        created: '2026-01-01',
        closed: '2026-01-02'
      },
      {
        key: 'L-2',
        title: 'Completed with soft stale',
        status: 'Closed',
        state_reason: 'completed',
        labels: ['stale'],
        created: '2026-01-01',
        closed: '2026-01-02'
      },
      {
        key: 'L-3',
        title: 'Furthest workflow label',
        status: 'Open',
        labels: ['in-progress', 'in-review'],
        created: '2026-01-01',
        updated: '2026-01-03'
      }
    ],
    { fields: { bogusField: 'x' } },
    meta
  )
  assert.deepEqual(meta.unknownFields, ['bogusField'])
  assert.equal(items[0].key, 'CU-1')
  assert.equal(items[0].history[0][1], 'doing')
  assert.ok(items[0].text.includes('Verified'))
  assert.equal(items[0].assigned, false)
  assert.equal(items[1].history.at(-1)[1], 'dropped')
  assert.equal(items[2].history.at(-1)[1], 'done')
  assert.equal(items[3].history.at(-1)[1], 'review')
  assert.equal(
    fromRecords(
      {
        value: [
          {
            id: 10,
            fields: { 'System.Title': 'ADO', 'System.State': 'Active', 'System.AssignedTo': { displayName: 'Alice' } }
          }
        ]
      },
      {
        fields: {
          key: 'id',
          title: 'fields.System.Title',
          status: 'fields.System.State',
          assigned: 'fields.System.AssignedTo.displayName'
        }
      }
    )[0].assigned,
    true
  )
  assert.ok(checkTickets([]).notes.some(n => n.includes('0 tickets')))
})

test('boolean closure fields, Asana identity and pending releases survive import', () => {
  const last = t => t.history.at(-1)[1]
  for (const header of ['closed', 'Closed']) {
    const rows = parseCsv('id,' + header + '\n1,false\n2,true')
    assert.deepEqual(fromRecords(rows).map(last), ['todo', 'done'])
  }
  assert.equal(last(fromRecords([{ is_closed: true }], { fields: { closed: 'is_closed' } })[0]), 'done')
  const [task, pending] = fromRecords([
    { gid: '12001', completed: true },
    { status: 'Done - Pending Deploy', release_date: '2026-01-01' }
  ])
  assert.deepEqual([task.key, last(task)], ['12001', 'done'])
  assert.ok(pending.unreleased && !pending.shipped)
  assert.equal(normalizeState('Closed - not fixed'), 'dropped')
  assert.equal(normalizeState('Dropped'), 'dropped')
})

test('current status supersedes stale history without erasing previous days', async () => {
  const { fromLinear } = await import('../skills/so-far/scripts/linear.mjs')
  const { fromGitHub } = await import('../skills/so-far/scripts/github.mjs')
  const history = [['2026-01-15', 'done']],
    updated = '2026-02-01'
  const [open, unchanged] = fromRecords([{ status: 'Reopened', history, updated }, { history }])
  assert.deepEqual(open.history, [...history, [updated, 'todo']])
  assert.deepEqual(unchanged.history, history)
  const [linear] = fromLinear([
    { createdAt: '2026-01-01', completedAt: '2026-01-15', updatedAt: updated, state: { type: 'started' } }
  ])
  assert.deepEqual(linear.history.at(-1), [updated, 'doing'])
  for (const ticket of [open, linear, ...fromGitHub([{ title: 'No number' }])]) {
    assert.ok(checkTickets([ticket]).errors.some(e => e.includes('missing "key"')))
  }
})

test('single wrapped tasks and spreadsheet closure flags preserve tracker facts', () => {
  const [task] = fromRecords({ data: { gid: '12004', name: 'Save', completed: true } })
  assert.deepEqual([task.key, task.history.at(-1)[1]], ['12004', 'done'])
  const rows = parseCsv('id,closed,closed_at\n1,yes,\n2,1,\n3,no,2026-01-01\n4,0,2026-01-01')
  assert.deepEqual(
    fromRecords(rows).map(t => t.history.at(-1)[1]),
    ['done', 'done', 'todo', 'todo']
  )
})

test('shared ticket dates ignore old closure and release facts on reopened work', async () => {
  const { ticketDates, uniqueIssues } = await import('../skills/so-far/scripts/tickets.mjs')
  const closed = '2026-01-10',
    updated = '2026-02-01'
  const dates = ticketDates([[closed, 'done']], 'doing', { closed, updated, shipped: closed })
  assert.deepEqual(dates, {
    history: [
      [closed, 'done'],
      [updated, 'doing']
    ]
  })
  const rows = [{ key: 'A' }, {}, { key: ' A ', title: 'New' }, {}, { key: 'idx:1' }]
  assert.deepEqual(uniqueIssues(rows, 'key'), [rows[2], rows[1], rows[3], rows[4]])
})

test('a rejected import neither creates nor overwrites tickets.json', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'sofar-invalid-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const output = join(cwd, 'tickets.json')
  writeFileSync(join(cwd, 'bad.json'), '[{"title":"No identifier"}]')
  const reject = () => {
    const result = spawnSync(process.execPath, [lensCli, 'from-json', 'bad.json'], { cwd, encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /missing "key"/)
    assert.doesNotMatch(result.stdout, /-> tickets.json/)
  }
  reject()
  assert.throws(() => readFileSync(output), { code: 'ENOENT' })
  writeFileSync(join(cwd, 'good.json'), '[{"id":"A","title":"Keep me"}]')
  execFileSync(process.execPath, [lensCli, 'from-json', 'good.json'], { cwd })
  const before = readFileSync(output)
  reject()
  assert.deepEqual(readFileSync(output), before)
})

test('a stale close before the latest transition falls back to updated, then collection', () => {
  const row = { id: 'A', status: 'Done', closed: '2026-01-05', history: [['2026-01-10', 'doing']] }
  const end = updated => fromRecords([{ ...row, updated }], { collected: '2026-02-01' })[0].history.at(-1)
  assert.deepEqual(end('2026-01-20'), ['2026-01-20', 'done'])
  assert.deepEqual(end('2026-01-08'), ['2026-02-01', 'done'])
})

test('blank refresh IDs cannot be replaced with titles, including exact matches', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'sofar-refresh-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const previous = '{"tickets":[{"key":"A","title":"Same title"}]}'
  writeFileSync(join(cwd, 'tickets.json'), previous)
  writeFileSync(join(cwd, 'refresh.csv'), 'ID,Title,Status\n ,Same title,Done')
  writeFileSync(join(cwd, 'map.json'), '{"fields":{"key":"Title"}}')
  for (const extra of [[], ['map.json']]) {
    const result = spawnSync(process.execPath, [lensCli, 'from-csv', 'refresh.csv', ...extra], {
      cwd,
      encoding: 'utf8'
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /stop.*IDs/i)
    assert.equal(readFileSync(join(cwd, 'tickets.json'), 'utf8'), previous)
  }
  assert.equal(fromRecords([{ id: { name: 'Same title' } }])[0].key, '')
})

test('finish only prints a brief once it has built the checked page', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'sofar-finish-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const run = (...args) => spawnSync(process.execPath, [lensCli, 'finish', ...args], { cwd, encoding: 'utf8' })
  for (const f of ['tickets.json', 'story.json'])
    writeFileSync(join(cwd, f), readFileSync(join(root, 'examples/checkout', f)))
  const page = join(cwd, 'paragraph.html')
  const first = run()
  assert.equal(first.status, 0, first.stderr)
  assert.match(first.stdout, /^AI can make mistakes/)
  const blocks = first.stdout.trim().split('\n\n')
  assert.equal(blocks.length, 3)
  assert.match(blocks[1], /^\*Returning customers.*Guests cannot check out.*across cards\.$/)
  assert.match(blocks[2], /^\*As of 15 March 2026\. Bold shows what’s in place\.\*$/)
  const saved = readFileSync(page, 'utf8')
  assert.match(saved, /AI can make mistakes/)
  const missing = run('refresh')
  assert.equal(missing.status, 1)
  assert.equal(missing.stdout, '')
  assert.equal(readFileSync(page, 'utf8'), saved)
  for (const name of ['story', 'tickets'])
    writeFileSync(join(cwd, name + '-before.json'), readFileSync(join(cwd, name + '.json')))
  assert.match(run('refresh').stdout, /No change/)
  writeFileSync(join(cwd, 'story.json'), '{}')
  assert.equal(run().status, 1)
  assert.equal(readFileSync(page, 'utf8'), saved)
})

test('a map can hold back finished tickets whose text says they are not out', () => {
  const rows = [
    {
      id: 'A',
      title: 'Fix',
      status: 'Done',
      created: '2026-01-01',
      closed_at: '2026-01-05',
      description: 'Merged. Waits for the next version.'
    }
  ]
  assert.equal(fromRecords(rows, {})[0].unreleased, undefined)
  assert.equal(fromRecords(rows, { unreleased: ['A'] })[0].unreleased, true)
  assert.throws(() => fromRecords(rows, { unreleased: ['B'] }), /not in the export: B/)
})

test('P0: classifyState maps not-planned, open progress and review variants', () => {
  for (const raw of ['Not Planned', 'Closed - Not Planned', 'Closed, not planned', 'Done (not planned)'])
    assert.equal(classifyState(raw).state, 'dropped', raw)
  for (const raw of ['Open - In Progress', 'Open - Blocked']) assert.equal(classifyState(raw).state, 'doing', raw)
  for (const raw of ['Open for Review', 'New Review']) assert.equal(classifyState(raw).state, 'review', raw)
})

test('P0: duplicate CSV headers keep every non-empty comment and label', () => {
  const rows = parseCsv(
    'Key,Summary,Status,Comment,Comment,Labels,Labels\n' +
      'K-1,First,Done,one,,red,\n' +
      'K-2,Second,Done,,two,,blue\n' +
      'K-3,Third,Done,three,four,"bug, wontfix",blue\n'
  )
  const tickets = fromRecords(rows)
  assert.equal(tickets[0].text, 'one')
  assert.deepEqual(tickets[0].labels, ['red'])
  assert.equal(tickets[1].text, 'two')
  assert.deepEqual(tickets[1].labels, ['blue'])
  assert.equal(tickets[2].text, 'three\n\nfour')
  assert.deepEqual(tickets[2].labels, ['bug', 'wontfix', 'blue'])
  assert.equal(tickets[2].history.at(-1)[1], 'dropped')
})

test('P0: day-first timestamps and European CSV exports infer DMY across the file', () => {
  assert.equal(normalizeDay('15/02/2026 14:30:00'), '2026-02-15')
  const csv = 'Key,Title,Status,Created\nE-1,First,Done,15/03/2026\nE-2,Second,Done,05/03/2026\n'
  const tickets = fromRecords(parseCsv(csv))
  assert.deepEqual(tickets[0].history, [['2026-03-15', 'done']])
  assert.deepEqual(tickets[1].history, [['2026-03-05', 'done']])
})
