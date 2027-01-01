import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fromGitHub, parseGitHubTarget, safeNextLink } from '../skills/so-far/scripts/github.mjs'

const root = join(import.meta.dirname, '..')

test('GitHub: filters PRs, maps labels/timeline/reopened/not_planned, and links releases', () => {
  const issues = [
    {
      number: 1,
      html_url: 'https://github.com/org/repo/issues/1',
      title: 'Save cards at checkout',
      body: 'Customers can save a card.',
      state: 'closed',
      state_reason: 'completed',
      created_at: '2026-01-01T10:00:00Z',
      updated_at: '2026-01-12T10:00:00Z',
      closed_at: '2026-01-10T10:00:00Z',
      assignee: { login: 'alice' },
      milestone: { title: 'v1.2', state: 'closed' },
      labels: [{ name: 'feature' }],
      _events: [
        { event: 'labeled', created_at: '2026-01-04T00:00:00Z', label: { name: 'in progress' } },
        { event: 'labeled', created_at: '2026-01-08T00:00:00Z', label: { name: 'in review' } },
        { event: 'closed', created_at: '2026-01-10T10:00:00Z', state_reason: 'completed' }
      ],
      _comments: [{ body: 'Verified in staging.' }]
    },
    {
      number: 2,
      html_url: 'https://github.com/org/repo/issues/2',
      title: 'Planned next release',
      body: 'Done on main.',
      state: 'closed',
      state_reason: 'completed',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-11T00:00:00Z',
      closed_at: '2026-01-11T00:00:00Z',
      milestone: { title: 'v1.3', state: 'open' },
      labels: []
    },
    {
      number: 3,
      html_url: 'https://github.com/org/repo/issues/3',
      title: 'Drop store credit',
      body: '',
      state: 'closed',
      state_reason: 'not_planned',
      created_at: '2026-01-03T00:00:00Z',
      updated_at: '2026-01-09T00:00:00Z',
      closed_at: '2026-01-09T00:00:00Z',
      labels: [{ name: 'wontfix' }]
    },
    {
      number: 4,
      html_url: 'https://github.com/org/repo/issues/4',
      title: 'Fix mentioned in release notes',
      body: 'Fixes crash.',
      state: 'closed',
      state_reason: 'completed',
      created_at: '2026-01-05T00:00:00Z',
      updated_at: '2026-01-14T00:00:00Z',
      closed_at: '2026-01-14T00:00:00Z',
      labels: []
    },
    {
      number: 99,
      html_url: 'https://github.com/org/repo/pull/99',
      title: 'A pull request should be skipped',
      pull_request: { url: 'https://api.github.com/repos/org/repo/pulls/99' },
      state: 'open',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      labels: []
    }
  ]
  const releases = [
    {
      tag_name: 'v1.2',
      name: 'Release 1.2',
      draft: false,
      prerelease: false,
      published_at: '2026-01-15T12:00:00Z',
      body: 'Includes #4.'
    },
    {
      tag_name: 'v1.3-rc1',
      name: 'v1.3',
      draft: false,
      prerelease: true,
      published_at: '2026-01-16T12:00:00Z',
      body: ''
    }
  ]
  const out = fromGitHub(issues, releases)
  assert.equal(out.length, 4)
  assert.deepEqual(out[0].history, [
    ['2026-01-01', 'todo'],
    ['2026-01-04', 'doing'],
    ['2026-01-08', 'review'],
    ['2026-01-10', 'done']
  ])
  assert.equal(out[0].shipped, '2026-01-15')
  assert.ok(out[0].text.includes('Verified in staging.'))
  assert.equal(out[1].unreleased, true)
  assert.equal(out[1].shipped, undefined)
  assert.equal(out[2].history.at(-1)[1], 'dropped')
  assert.equal(out[2].status, 'Closed, not planned')
  assert.equal(out[3].shipped, '2026-01-15')
})

test('GitHub CLI from-json writes tickets.json offline', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'gh-test-')))
  t.after(() => rmSync(dir, { recursive: true }))
  const sample = join(dir, 'issues.json')
  writeFileSync(
    sample,
    JSON.stringify([
      {
        number: 7,
        html_url: 'https://github.com/a/b/issues/7',
        title: 'Hello',
        body: 'World',
        state: 'open',
        created_at: '2026-02-01T00:00:00Z',
        updated_at: '2026-02-02T00:00:00Z',
        labels: []
      }
    ])
  )
  const out = execFileSync(process.execPath, [join(root, 'skills/so-far/scripts/github.mjs'), 'from-json', sample], {
    cwd: dir,
    encoding: 'utf8'
  })
  assert.ok(out.includes('1 ticket -> tickets.json.'))
  const saved = JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))
  assert.equal(saved.tickets[0].key, '#7')
  assert.equal(saved.tickets[0].history[0][1], 'todo')
})

test('GitHub hardening: duplicate/WAI, safeNextLink, URL target parsing, and mocked fetch pagination/rate-limit', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'gh-r3-')))
  t.after(() => rmSync(dir, { recursive: true }))

  const out = fromGitHub(
    [
      {
        number: 20,
        html_url: 'https://github.com/a/b/issues/20',
        title: 'Dup',
        state: 'closed',
        state_reason: 'duplicate',
        created_at: '2026-01-01T00:00:00Z',
        closed_at: '2026-01-03T00:00:00Z',
        labels: ['bug']
      },
      {
        number: 12,
        html_url: 'javascript:alert(1)',
        title: 'Done despite stale wontfix',
        state: 'closed',
        state_reason: 'completed',
        created_at: '2026-01-10T00:00:00Z',
        closed_at: '2026-01-25T00:00:00Z',
        labels: ['wontfix']
      },
      {
        number: 13,
        html_url: 'https://github.com/a/b/issues/13',
        title: 'WAI closed',
        state: 'closed',
        state_reason: 'completed',
        created_at: '2026-01-01T00:00:00Z',
        closed_at: '2026-01-02T00:00:00Z',
        labels: [{ name: 'Working as Intended' }]
      },
      {
        number: 14,
        html_url: 'https://github.com/a/b/issues/14',
        title: 'Not in review',
        state: 'open',
        created_at: '2026-01-01T00:00:00Z',
        labels: ['not in review']
      }
    ],
    [{ tag_name: 'v1.0', published_at: '2026-01-05T00:00:00Z', body: '' }]
  )
  assert.equal(out[0].history.at(-1)[1], 'dropped')
  assert.equal(out[1].url, '')
  assert.equal(out[1].history.at(-1)[1], 'done')
  assert.equal(out[2].history.at(-1)[1], 'dropped')
  assert.equal(out[3].history[0][1], 'todo')

  assert.ok(safeNextLink('<https://api.github.com/repos/a/b/issues?page=2>; rel="next"', 'a/b'))
  assert.ok(safeNextLink('<https://api.github.com/repositories/12345/issues?page=2>; rel="next"', 'a/b'))
  assert.equal(safeNextLink('<https://evil.example/repos/a/b/issues?page=2>; rel="next"', 'a/b'), null)
  assert.equal(safeNextLink('<https://api.github.com/user>; rel="next"', 'a/b'), null)
  assert.deepEqual(parseGitHubTarget('https://github.com/org/repo/milestone/12'), {
    repo: 'org/repo',
    milestone: '12',
    hasQuery: false
  })
  assert.deepEqual(parseGitHubTarget('javascript://github.com/org/repo'), {
    repo: '',
    milestone: null,
    hasQuery: false
  })
  assert.deepEqual(parseGitHubTarget('https://github.com/org/repo/milestone/%2e%2e/%2e%2e/x'), {
    repo: '',
    milestone: null,
    hasQuery: false
  })

  const ghCli = join(root, 'skills/so-far/scripts/github.mjs')
  const errFile = join(dir, 'err.json')
  writeFileSync(errFile, JSON.stringify({ message: 'Not Found' }))
  assert.equal(spawnSync(process.execPath, [ghCli, 'from-json', errFile], { cwd: dir, encoding: 'utf8' }).status, 1)
  const relFile = join(dir, 'rel.json'),
    issFile = join(dir, 'iss.json')
  writeFileSync(
    relFile,
    JSON.stringify({ releases: [{ tag_name: 'v2.0', published_at: '2026-01-20T00:00:00Z', body: 'Fixes #5' }] })
  )
  writeFileSync(
    issFile,
    JSON.stringify([
      {
        number: 5,
        title: 'Ship',
        state: 'closed',
        state_reason: 'completed',
        created_at: '2026-01-01T00:00:00Z',
        closed_at: '2026-01-10T00:00:00Z'
      },
      {
        number: ' 5 ',
        title: 'Ship',
        state: 'closed',
        state_reason: 'completed',
        created_at: '2026-01-01T00:00:00Z',
        closed_at: '2026-01-10T00:00:00Z'
      }
    ])
  )
  assert.ok(
    execFileSync(process.execPath, [ghCli, 'from-json', issFile, '--releases', relFile], {
      cwd: dir,
      encoding: 'utf8'
    }).includes('1 ticket -> tickets.json.')
  )
  assert.equal(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8')).tickets[0].shipped, '2026-01-20')

  const mockPreload = join(dir, 'mock-fetch.mjs')
  writeFileSync(
    mockPreload,
    `
    globalThis.fetch = async url => {
      if (url.includes('/issues?') && !url.includes('page=2')) return new Response(JSON.stringify([{ number: 1, title: 'One', state: 'open', created_at: '2026-01-01T00:00:00Z', comments: 1 }]), { status: 200, headers: { link: '<https://api.github.com/repositories/99/issues?page=2>; rel="next"' } })
      if (url.includes('page=2')) return new Response(JSON.stringify([{ number: 2, title: 'Two', state: 'open', created_at: '2026-01-02T00:00:00Z', comments: 0 }]), { status: 200, headers: { link: '<https://api.github.com/repositories/99/issues?page=2>; rel="next"' } })
      if (url.includes('/releases')) return new Response(JSON.stringify({ message: 'rate limit' }), { status: 403 })
      throw new Error('unexpected fetch after rate limit: ' + url)
    }
  `
  )
  const live = spawnSync(process.execPath, ['--import', mockPreload, ghCli, 'get', 'none', 'a/b'], {
    cwd: dir,
    encoding: 'utf8'
  })
  assert.equal(live.status, 0, live.stderr)
  assert.ok(live.stdout.includes('2 tickets -> tickets.json.'))
})

test('GitHub: safeNextLink allows issue events and comments pages, rejects pulls', () => {
  assert.ok(safeNextLink('<https://api.github.com/repositories/12345/issues/42/comments?page=2>; rel="next"', 'a/b'))
  assert.ok(safeNextLink('<https://api.github.com/repositories/12345/issues/42/events?page=2>; rel="next"', 'a/b'))
  assert.equal(
    safeNextLink('<https://api.github.com/repositories/12345/pulls/42/comments?page=2>; rel="next"', 'a/b'),
    null
  )
})

test('GitHub: unlabeled in review falls back to doing or todo', () => {
  const issue = (number, labels, events) => ({
    number,
    title: 'Work',
    state: 'open',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-05T00:00:00Z',
    labels,
    _events: events
  })
  const doingEvents = [
    { event: 'labeled', created_at: '2026-01-02T00:00:00Z', label: { name: 'in progress' } },
    { event: 'labeled', created_at: '2026-01-03T00:00:00Z', label: { name: 'in review' } },
    { event: 'unlabeled', created_at: '2026-01-04T00:00:00Z', label: { name: 'in review' } }
  ]
  const todoEvents = [
    { event: 'labeled', created_at: '2026-01-03T00:00:00Z', label: { name: 'in review' } },
    { event: 'unlabeled', created_at: '2026-01-04T00:00:00Z', label: { name: 'in review' } }
  ]
  const [doing, todo] = fromGitHub([issue(1, [{ name: 'in progress' }], doingEvents), issue(2, [], todoEvents)])
  assert.deepEqual(doing.history, [
    ['2026-01-01', 'todo'],
    ['2026-01-02', 'doing'],
    ['2026-01-03', 'review'],
    ['2026-01-04', 'doing']
  ])
  assert.deepEqual(todo.history, [
    ['2026-01-01', 'todo'],
    ['2026-01-03', 'review'],
    ['2026-01-04', 'todo']
  ])
})

test('GitHub: release published before manual close still matches by milestone or #number', () => {
  const make = (number, extra) => ({
    number,
    title: 'Shipped',
    state: 'closed',
    state_reason: 'completed',
    created_at: '2026-02-20T00:00:00Z',
    updated_at: '2026-03-02T00:00:00Z',
    closed_at: '2026-03-02T00:00:00Z',
    labels: [],
    ...extra
  })
  const releases = [
    {
      tag_name: 'v2.0',
      name: 'Release 2.0',
      draft: false,
      prerelease: false,
      published_at: '2026-03-01T12:00:00Z',
      body: 'Also fixes #8.'
    }
  ]
  const [byMilestone, byNumber] = fromGitHub(
    [make(7, { milestone: { title: 'v2.0', state: 'closed' } }), make(8, {})],
    releases
  )
  assert.equal(byMilestone.shipped, '2026-03-01')
  assert.equal(byNumber.shipped, '2026-03-01')
})

test('lens: paragraph subcommand and finish <folder> write paragraph.html', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'lens-paragraph-')))
  t.after(() => rmSync(dir, { recursive: true }))
  const lens = join(root, 'skills/so-far/scripts/lens.mjs')
  const out = join(dir, 'built.html')
  const args = [join(root, 'examples/finished/tickets.json'), join(root, 'examples/finished/story.json'), out]
  const run = command => spawnSync(process.execPath, [...command, ...args], { cwd: dir, encoding: 'utf8' })
  const p = run([lens, 'paragraph'])
  assert.equal(p.status, 0, p.stderr)
  assert.equal(p.stdout.trim(), out)
  assert.ok(existsSync(out))
  const html = readFileSync(out, 'utf8')
  rmSync(out)
  const standalone = run([join(root, 'skills/so-far/scripts/paragraph.mjs')])
  assert.equal(standalone.status, 0, standalone.stderr)
  assert.equal(standalone.stdout, p.stdout)
  assert.equal(readFileSync(out, 'utf8'), html)
  const folder = join(dir, 'story')
  cpSync(join(root, 'examples/finished'), folder, { recursive: true })
  const f = spawnSync(process.execPath, [lens, 'finish', folder], { cwd: dir, encoding: 'utf8' })
  assert.equal(f.status, 0, f.stderr)
  assert.ok(existsSync(join(folder, 'paragraph.html')))
  assert.ok(f.stdout.trim().length > 0)
  cpSync(join(folder, 'story.json'), join(folder, 'story-before.json'))
  cpSync(join(folder, 'tickets.json'), join(folder, 'tickets-before.json'))
  const r = spawnSync(process.execPath, [lens, 'finish', 'refresh', folder], { cwd: dir, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.ok(existsSync(join(folder, 'paragraph.html')))
  assert.ok(!existsSync(join(dir, 'paragraph.html')))
})

test('GitHub: closed issues stay closed when labels change and releases cannot predate creation', () => {
  const issue = {
    number: 12,
    title: 'Search',
    state: 'closed',
    created_at: '2026-04-03',
    events: [
      { event: 'closed', created_at: '2026-04-05' },
      { event: 'labeled', created_at: '2026-04-06', label: { name: 'in review' } }
    ]
  }
  const [ticket] = fromGitHub([issue], [{ published_at: '2026-04-01', body: 'Fixes #12' }])
  assert.equal(ticket.shipped, undefined)
  assert.deepEqual(ticket.history, [
    ['2026-04-03', 'todo'],
    ['2026-04-05', 'done']
  ])
})

test('GitHub: a 429 stops queued issues and further pages across the four workers', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'github-limit-')))
  t.after(() => rmSync(dir, { recursive: true }))
  const mock = join(dir, 'limit.mjs')
  writeFileSync(
    mock,
    `
    const issues = Array.from({length:9}, (_,i) => ({
      number:i+1,title:'Work',state:'open',created_at:'2026-01-01',comments:1
    }))
    globalThis.fetch = async url => {
      if (url.includes('/issues?')) return Response.json(issues)
      if (url.includes('/releases?')) return Response.json([])
      console.log('detail request', url)
      if (url.includes('/1/events')) return Response.json({}, {status:429})
      await new Promise(resolve=>setTimeout(resolve,20))
      return Response.json([], {headers:{link:'<'+url+'&page=2>; rel="next"'}})
    }
  `
  )
  const result = spawnSync(
    process.execPath,
    ['--import', mock, join(root, 'skills/so-far/scripts/github.mjs'), 'get', 'none', 'org/repo'],
    { cwd: dir, encoding: 'utf8' }
  )
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.match(/detail request/g)?.length, 4)
  assert.match(result.stderr, /429/)
  assert.match(result.stderr, /skipped comments on 9 issues/)
})
