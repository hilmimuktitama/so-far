import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildAuthHeader, buildEpicJql, parseJiraTarget } from '../skills/so-far/scripts/jira.mjs'
import { fromJira } from '../skills/so-far/scripts/imports.mjs'

const root = join(import.meta.dirname, '..')
const jiraCli = join(root, 'skills/so-far/scripts/jira.mjs')

test('Jira target parsing, auth headers, and epic JQL building', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'jira-unit-')))
  t.after(() => rmSync(dir, { recursive: true }))

  assert.deepEqual(parseJiraTarget('https://issues.apache.org/jira/browse/KAFKA-16538'), {
    site: 'https://issues.apache.org/jira',
    query: 'KAFKA-16538'
  })
  assert.deepEqual(parseJiraTarget('https://acme.atlassian.net/browse/SHOP-1/extra'), {
    site: 'https://acme.atlassian.net',
    query: 'SHOP-1'
  })
  assert.deepEqual(parseJiraTarget('https://acme.atlassian.net/', 'SHOP-1'), {
    site: 'https://acme.atlassian.net',
    query: 'SHOP-1'
  })
  assert.throws(() => parseJiraTarget('javascript:alert(1)'), /http\(s\)/)
  assert.throws(() => parseJiraTarget('https://u:p@acme.atlassian.net'), /embedded credentials/)

  assert.equal(buildAuthHeader('none', {}), '')
  assert.equal(buildAuthHeader('auto', {}), '')
  assert.throws(() => buildAuthHeader('env', {}), /JIRA_API_TOKEN/)
  assert.equal(buildAuthHeader('auto', { JIRA_API_TOKEN: 'pat-123' }), 'Bearer pat-123')
  assert.equal(
    buildAuthHeader('env', { JIRA_EMAIL: 'a@b.com', JIRA_API_TOKEN: 'tok' }),
    `Basic ${Buffer.from('a@b.com:tok').toString('base64')}`
  )
  const tokFile = join(dir, 'tok')
  writeFileSync(tokFile, 'user@ex.com:secret\n')
  assert.equal(buildAuthHeader(tokFile, {}), `Basic ${Buffer.from('user@ex.com:secret').toString('base64')}`)

  assert.equal(
    buildEpicJql('SHOP-1', 'customfield_10014'),
    'key = SHOP-1 OR parent = SHOP-1 OR cf[10014] = SHOP-1 ORDER BY created ASC'
  )
  assert.equal(buildEpicJql('SHOP-1'), 'key = SHOP-1 OR parent = SHOP-1 OR "Epic Link" = SHOP-1 ORDER BY created ASC')
  assert.equal(buildEpicJql('project = SHOP'), 'project = SHOP')
})

test('Jira CLI get works against mocked Jira Cloud v3 (nextPageToken + cycle guard) and Server v2 fallback', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'jira-mock-')))
  t.after(() => rmSync(dir, { recursive: true }))

  // 1. Jira Cloud REST v3 with nextPageToken + Epic Link field discovery + token cycle protection
  const cloudMock = join(dir, 'cloud.mjs')
  writeFileSync(
    cloudMock,
    `
    globalThis.fetch = async (url, opts) => {
      if (url.endsWith('/rest/api/3/field')) {
        return new Response(JSON.stringify([{ id: 'customfield_10014', name: 'Epic Link' }]), { status: 200 })
      }
      if (url.includes('/rest/api/3/search/jql') && !url.includes('nextPageToken=p2')) {
        return new Response(JSON.stringify({
          issues: [{ key: 'SHOP-1', fields: { summary: 'Epic', status: { name: 'Done', statusCategory: { key: 'done' } }, created: '2026-01-01T00:00:00Z', resolutiondate: '2026-01-10T00:00:00Z', fixVersions: [{ released: true, releaseDate: '2026-01-15' }] } }],
          nextPageToken: 'p2',
          isLast: false
        }), { status: 200 })
      }
      if (url.includes('nextPageToken=p2')) {
        // Intentional cycle back to p2 to prove seenTokens stops infinite loop
        return new Response(JSON.stringify({
          issues: [{ key: 'SHOP-2', fields: { summary: 'Saved cards', status: { name: 'Done', statusCategory: { key: 'done' } }, created: '2026-01-02T00:00:00Z', resolutiondate: '2026-01-08T00:00:00Z', customfield_10014: 'SHOP-1' } }],
          nextPageToken: 'p2',
          isLast: false
        }), { status: 200 })
      }
      return new Response(JSON.stringify({ errorMessages: ['Unexpected URL: ' + url] }), { status: 404 })
    }
  `
  )
  const cloudRes = spawnSync(
    process.execPath,
    ['--import', cloudMock, jiraCli, 'get', 'auto', 'https://acme.atlassian.net/browse/SHOP-1'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, JIRA_EMAIL: 'dev@acme.com', JIRA_API_TOKEN: 'secret' } }
  )
  assert.equal(cloudRes.status, 0, cloudRes.stderr)
  assert.ok(cloudRes.stdout.includes('2 tickets -> tickets.json.'))
  const cloudSaved = JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))
  assert.equal(cloudSaved.tickets.length, 2)
  assert.equal(cloudSaved.tickets[1].shipped, '2026-01-15')
  assert.equal(cloudSaved.tickets[1].with, 'SHOP-1')

  // 2. Jira Server/DC REST v2 fallback (v3 returns 404; public access with `auto`, cross-origin redirect rejected)
  const serverMock = join(dir, 'server.mjs')
  writeFileSync(
    serverMock,
    `
    globalThis.fetch = async url => {
      if (url.includes('/rest/api/3/')) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 })
      if (url.endsWith('/rest/api/2/field')) return new Response(JSON.stringify([]), { status: 200 })
      if (url.includes('/rest/api/2/search')) {
        return new Response(JSON.stringify({
          total: 1,
          issues: [{ key: 'KAFKA-1', fields: { summary: 'Public Apache issue', status: { name: 'Open', statusCategory: { key: 'new' } }, created: '2026-02-01T00:00:00Z' } }]
        }), { status: 200 })
      }
      return new Response('', { status: 404 })
    }
  `
  )
  const serverRes = spawnSync(
    process.execPath,
    ['--import', serverMock, jiraCli, 'get', 'auto', 'https://issues.apache.org/jira/browse/KAFKA-1'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, JIRA_API_TOKEN: '', JIRA_EMAIL: '' } }
  )
  assert.equal(serverRes.status, 0, serverRes.stderr)
  assert.ok(serverRes.stdout.includes('1 ticket -> tickets.json.'))

  // 3. Cross-origin redirect refused (never leaks Authorization header to foreign host)
  const redirMock = join(dir, 'redir.mjs')
  writeFileSync(
    redirMock,
    `
    globalThis.fetch = async () => new Response('', { status: 302, headers: { location: 'https://evil.example/steal' } })
  `
  )
  const redirRes = spawnSync(
    process.execPath,
    ['--import', redirMock, jiraCli, 'list', 'none', 'https://acme.atlassian.net'],
    { cwd: dir, encoding: 'utf8' }
  )
  assert.equal(redirRes.status, 1)
  assert.ok(redirRes.stderr.includes('cross-origin redirect'))

  // 4. Apache-style 302 -> /jira/login.jsp on v3 cleanly falls back to v2 /search (never returns silent 0 tickets!)
  const loginRedirMock = join(dir, 'login-redir.mjs')
  writeFileSync(
    loginRedirMock,
    `
    globalThis.fetch = async url => {
      if (url.includes('/rest/api/3/')) return new Response('', { status: 302, headers: { location: '/jira/login.jsp?permissionViolation=true' } })
      if (url.endsWith('/rest/api/2/field')) return new Response(JSON.stringify([]), { status: 200 })
      if (url.includes('/rest/api/2/search')) return new Response(JSON.stringify({ total: 1, issues: [{ key: 'KAFKA-17241', fields: { summary: 'Epic', status: { name: 'Open', statusCategory: { key: 'new' } }, created: '2026-01-01T00:00:00Z' } }] }), { status: 200 })
      return new Response('', { status: 404 })
    }
  `
  )
  const apacheRes = spawnSync(
    process.execPath,
    ['--import', loginRedirMock, jiraCli, 'get', 'auto', 'https://issues.apache.org/jira/browse/KAFKA-17241'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, JIRA_API_TOKEN: '', JIRA_EMAIL: '' } }
  )
  assert.equal(apacheRes.status, 0, apacheRes.stderr)
  assert.ok(apacheRes.stdout.includes('1 ticket -> tickets.json.'))

  // 5. Team-managed Jira Cloud: v3 returns 400 (no Epic Link), v2 returns 410 Gone -> preserves v3 400 and retries key/parent!
  const cloud410Mock = join(dir, 'cloud410.mjs')
  writeFileSync(
    cloud410Mock,
    `
    globalThis.fetch = async url => {
      if (url.endsWith('/field')) return new Response(JSON.stringify([]), { status: 200 })
      if (url.includes('/rest/api/2/search')) return new Response(JSON.stringify({ errorMessages: ['Gone'] }), { status: 410 })
      if (url.includes('/rest/api/3/search/jql') && url.includes('Epic+Link')) return new Response(JSON.stringify({ errorMessages: ["Field 'Epic Link' does not exist"] }), { status: 400 })
      if (url.includes('/rest/api/3/search/jql')) return new Response(JSON.stringify({ isLast: true, issues: [{ key: 'TM-1', fields: { summary: 'Team managed', status: { name: 'Open', statusCategory: { key: 'new' } }, created: '2026-01-01T00:00:00Z' } }] }), { status: 200 })
      return new Response('', { status: 404 })
    }
  `
  )
  const tmRes = spawnSync(
    process.execPath,
    ['--import', cloud410Mock, jiraCli, 'get', 'none', 'https://acme.atlassian.net/browse/TM-1'],
    { cwd: dir, encoding: 'utf8' }
  )
  assert.equal(tmRes.status, 0, tmRes.stderr)
  assert.ok(tmRes.stdout.includes('1 ticket -> tickets.json.'))

  // 6. Auth error 401 containing "404" in body does NOT fall back to v2; JSON null 500 does not crash; CRLF/http/creds-in-error blocked
  const auth401Mock = join(dir, 'auth401.mjs')
  writeFileSync(
    auth401Mock,
    `
    globalThis.fetch = async url => {
      if (url.includes('/rest/api/2/')) throw new Error('MUST NOT FALL BACK TO V2 ON 401')
      if (url.includes('/rest/api/3/project')) return new Response('null', { status: 500 })
      return new Response(JSON.stringify({ message: 'Auth error code 404: invalid token' }), { status: 401 })
    }
  `
  )
  const a401 = spawnSync(
    process.execPath,
    ['--import', auth401Mock, jiraCli, 'get', 'none', 'https://acme.atlassian.net/browse/X-1'],
    { cwd: dir, encoding: 'utf8' }
  )
  assert.equal(a401.status, 1)
  assert.ok(a401.stderr.includes('Jira answered 401'))
  assert.ok(!a401.stderr.includes('MUST NOT FALL BACK'))
  const null500 = spawnSync(
    process.execPath,
    ['--import', auth401Mock, jiraCli, 'list', 'none', 'https://acme.atlassian.net'],
    { cwd: dir, encoding: 'utf8' }
  )
  assert.equal(null500.status, 1)
  assert.ok(null500.stderr.includes('Jira answered 500') && !null500.stderr.includes('TypeError'))

  // Security unit checks: no credential echo and plaintext http+auth refusal
  let errMsg = ''
  try {
    parseJiraTarget('https://u:SUPERSECRET@bad host/x')
  } catch (e) {
    errMsg = e.message
  }
  assert.ok(!errMsg.includes('SUPERSECRET'))
  const httpAuth = spawnSync(process.execPath, [jiraCli, 'list', 'env', 'http://jira.example.com'], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, JIRA_API_TOKEN: 'secret' }
  })
  assert.equal(httpAuth.status, 1)
  assert.ok(httpAuth.stderr.includes('plaintext http://'))
})

test('P3: Jira paginates truncated inline changelog/comments and keeps pre-prefixed token files', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'jira-p3-')))
  t.after(() => rmSync(dir, { recursive: true }))

  const tokFile = join(dir, 'tok')
  writeFileSync(tokFile, 'Bearer pat-abc\n')
  assert.equal(buildAuthHeader(tokFile, {}), 'Bearer pat-abc')
  writeFileSync(tokFile, 'basic dXNlcjpwYXNz\n')
  assert.equal(buildAuthHeader(tokFile, {}), 'basic dXNlcjpwYXNz')

  writeFileSync(tokFile, 'Bearer pat-abc\n')
  const mock = join(dir, 'p3.mjs')
  writeFileSync(
    mock,
    `
    globalThis.fetch = async (url, opts) => {
      if (opts.headers.authorization !== 'Bearer pat-abc')
        return new Response(JSON.stringify({ message: 'bad auth ' + opts.headers.authorization }), { status: 401 })
      if (url.endsWith('/rest/api/3/field')) return new Response(JSON.stringify([]), { status: 200 })
      if (url.includes('/rest/api/3/search/jql')) {
        return new Response(JSON.stringify({
          isLast: true,
          issues: [{
            key: 'SHOP-7',
            fields: {
              summary: 'Paginated issue',
              status: { name: 'Done', statusCategory: { key: 'done' } },
              created: '2026-01-01T00:00:00Z',
              resolutiondate: '2026-01-10T00:00:00Z',
              comment: { total: 3, comments: [{ body: 'first comment' }] }
            },
            changelog: {
              total: 2,
              histories: [{ created: '2026-01-08T00:00:00Z', items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] }]
            }
          }]
        }), { status: 200 })
      }
      if (url.includes('/rest/api/3/issue/SHOP-7/changelog')) {
        if (!url.includes('startAt=0')) return new Response('', { status: 400 })
        return new Response(JSON.stringify({
          values: [{ created: '2026-01-03T00:00:00Z', items: [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }] }, { created: '2026-01-08T00:00:00Z', items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] }]
        }), { status: 200 })
      }
      if (url.includes('/rest/api/3/issue/SHOP-7/comment')) {
        if (!url.includes('startAt=1')) return new Response('', { status: 400 })
        return new Response(JSON.stringify({ comments: [{ body: 'second comment' }, { body: 'third comment' }] }), { status: 200 })
      }
      return new Response(JSON.stringify({ message: 'Unexpected URL: ' + url }), { status: 404 })
    }
  `
  )
  const res = spawnSync(
    process.execPath,
    ['--import', mock, jiraCli, 'get', tokFile, 'https://acme.atlassian.net/browse/SHOP-7'],
    {
      cwd: dir,
      encoding: 'utf8'
    }
  )
  assert.equal(res.status, 0, res.stderr)
  const saved = JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))
  const ticket = saved.tickets[0]
  assert.ok(ticket.text.includes('first comment'))
  assert.ok(ticket.text.includes('second comment') && ticket.text.includes('third comment'))
  assert.deepEqual(ticket.history, [
    ['2026-01-01', 'todo'],
    ['2026-01-03', 'doing'],
    ['2026-01-08', 'done']
  ])
})

test('P3: fromJira handles reopened releases, unrelated custom fields, and missing statusCategory', () => {
  const reopened = {
    key: 'SHOP-10',
    fields: {
      summary: 'Reopened after release',
      status: { name: 'Done', statusCategory: { key: 'done' } },
      created: '2026-01-01T00:00:00Z',
      resolutiondate: '2026-01-25T00:00:00Z',
      fixVersions: [
        { name: '1.0', released: true, releaseDate: '2026-01-10' },
        { name: '2.0', released: false, releaseDate: '2026-03-01' }
      ]
    },
    changelog: {
      histories: [
        { created: '2026-01-20T00:00:00Z', items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] },
        { created: '2026-01-25T00:00:00Z', items: [{ field: 'status', fromString: 'Done', toString: 'Reopened' }] }
      ]
    }
  }
  const unrelated = {
    key: 'SHOP-11',
    fields: {
      summary: 'Unrelated link field',
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      created: '2026-01-01T00:00:00Z',
      customfield_99999: 'SHOP-999'
    }
  }
  const dropped = {
    key: 'SHOP-12',
    fields: {
      summary: 'Closed without category',
      status: { name: 'Closed' },
      resolution: { name: "Won't Fix" },
      created: '2026-01-01T00:00:00Z',
      resolutiondate: '2026-01-05T00:00:00Z'
    }
  }
  const out = fromJira({ issues: [reopened, unrelated, dropped] }, 'https://acme.atlassian.net')
  const byKey = Object.fromEntries(out.map(x => [x.key, x]))
  assert.equal(byKey['SHOP-10'].unreleased, true)
  assert.equal(byKey['SHOP-10'].shipped, undefined)
  reopened.fields.fixVersions.push({ name: '1.1', released: true, releaseDate: '2026-01-30' })
  assert.equal(fromJira({ issues: [reopened] }, 'https://example.org')[0].shipped, '2026-01-30')
  assert.equal(byKey['SHOP-11'].parent, undefined)
  assert.equal(byKey['SHOP-12'].history.at(-1)[1], 'dropped')
})

test('P3: Linear CLI avoids fetching project descriptions, disambiguates duplicates, and accepts id/slugId', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'linear-p3-')))
  t.after(() => rmSync(dir, { recursive: true }))
  const logFile = join(dir, 'requests.jsonl')
  const mock = join(dir, 'linear.mjs')
  writeFileSync(
    mock,
    `
    import { appendFileSync } from 'node:fs'
    const log = ${JSON.stringify(logFile)}
    globalThis.fetch = async (url, opts) => {
      const body = JSON.parse(opts.body)
      if (body.query.includes('project(id:') && body.variables.id === 'p3')
        return Response.json({errors: [{message: 'Project unavailable'}]})
      appendFileSync(log, JSON.stringify({ query: body.query, variables: body.variables }) + '\\n')
      const data = body.query.includes('project(id:')
        ? { project: { description: 'Project description here', content: 'Project notes here' } }
        : body.query.includes('projects(')
          ? {
              projects: {
                nodes: [
                  { id: 'p1', name: 'Alpha', slugId: 'alpha-1' },
                  { id: 'p2', name: 'Alpha', slugId: 'alpha-2' }, {id:'p3', name:'Beta',slugId:'beta-1'}
                ],
                pageInfo: { hasNextPage: false, endCursor: null }
              }
            }
          : body.query.includes('teams(')
            ? { teams: { nodes: [{ key: 'ENG', name: 'Engineering' }], pageInfo: { hasNextPage: false, endCursor: null } } }
            : body.query.includes('issues(')
              ? { issues: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } }
              : {}
      return new Response(JSON.stringify({ data }), { status: 200 })
    }
  `
  )
  const linearCli = join(root, 'skills/so-far/scripts/linear.mjs')
  const run = args =>
    spawnSync(process.execPath, ['--import', mock, linearCli, ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, LINEAR_API_KEY: 'test-key' }
    })

  const listRes = run(['list', 'auto'])
  assert.equal(listRes.status, 0, listRes.stderr)
  assert.ok(listRes.stdout.includes('Engineering') && listRes.stdout.includes('Alpha'))
  const listLog = readFileSync(logFile, 'utf8')
    .trim()
    .split('\n')
    .map(l => JSON.parse(l))
  const projectsQuery = listLog.find(x => x.query.includes('projects('))
  assert.ok(projectsQuery && !projectsQuery.query.includes('description') && !projectsQuery.query.includes('content'))
  assert.ok(projectsQuery.query.includes('slugId'))

  writeFileSync(logFile, '')
  const dupRes = run(['get', 'auto', 'Alpha'])
  assert.equal(dupRes.status, 1)
  assert.ok(dupRes.stderr.includes('p1') && dupRes.stderr.includes('p2'))
  assert.ok(dupRes.stderr.includes('alpha-1') && dupRes.stderr.includes('alpha-2'))

  writeFileSync(logFile, '')
  const slugRes = run(['get', 'auto', 'alpha-2'])
  assert.equal(slugRes.status, 0, slugRes.stderr)
  assert.ok(slugRes.stdout.includes('The project says:'))
  assert.ok(slugRes.stdout.includes('Project description here'))
  const slugLog = readFileSync(logFile, 'utf8')
    .trim()
    .split('\n')
    .map(l => JSON.parse(l))
  const projectQuery = slugLog.find(x => x.query.includes('project(id:'))
  assert.deepEqual(projectQuery.variables, { id: 'p2' })

  const idRes = run(['get', 'auto', 'p1'])
  assert.equal(idRes.status, 0, idRes.stderr)
  assert.ok(idRes.stdout.includes('Project notes here'))
  const file = join(dir, 'tickets.json')
  writeFileSync(file, 'previous export')
  const failed = run(['get', 'auto', 'p3'])
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /Project unavailable/)
  assert.equal(readFileSync(file, 'utf8'), 'previous export')
})

test('Linear follows independent nested cursors and warns when history repeats a cursor', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'linear-pages-')))
  t.after(() => rmSync(dir, { recursive: true }))
  const mock = join(dir, 'fetch.mjs')
  writeFileSync(
    mock,
    `
    const page = (nodes, endCursor = null) => ({ nodes, pageInfo: { hasNextPage: !!endCursor, endCursor } })
    const issue = {
      id: 'i', identifier: 'ENG-1', title: 'Search', createdAt: '2026-01-01',
      state: { name: 'Started', type: 'started' }, history: page([], 'same'), comments: page([], 'same')
    }
    globalThis.fetch = async (_, opts) => {
      const { query, variables } = JSON.parse(opts.body)
      if (query.includes('issue(id:')) {
        const history = query.includes('history(')
        console.log(history ? 'history' : 'comments', variables.after)
        return Response.json({ data: { issue: history
          ? { history: page([{ createdAt: '2026-01-02', toState: issue.state }], 'same') }
          : { comments: page([{ body: 'Second page' }]) }
        } })
      }
      return Response.json({ data: { teams: page([{ key: 'ENG' }]), projects: page([]), issues: page([issue]) } })
    }
  `
  )
  const result = spawnSync(
    process.execPath,
    ['--import', mock, join(root, 'skills/so-far/scripts/linear.mjs'), 'get', 'auto', 'ENG'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, LINEAR_API_KEY: 'test-key' } }
  )
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(result.stdout.match(/(?:history|comments) same/g), ['history same', 'comments same'])
  assert.match(result.stderr, /ENG-1 history.*incomplete/)
  assert.doesNotMatch(result.stderr, /comments/)
  const [ticket] = JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8')).tickets
  assert.equal(ticket.text, 'Second page')
  assert.ok(ticket.history.some(([day]) => day === '2026-01-02'))
})
