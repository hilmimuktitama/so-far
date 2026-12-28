import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildAuthHeader, buildEpicJql, parseJiraTarget } from '../skills/so-far/scripts/jira.mjs'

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
