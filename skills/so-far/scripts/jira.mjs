#!/usr/bin/env node
// Jira to tickets.json. Read only: it sends GET requests, never changes.
//   jira.mjs list <auto|env|none|token-file> <site-url>
//   jira.mjs get  <auto|env|none|token-file> <epic-url>
//   jira.mjs get  <auto|env|none|token-file> <site-url> <epic-key-or-jql>
// "auto" uses JIRA_API_TOKEN (+ optional JIRA_EMAIL for Cloud), or falls back to public access.
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { apiError, fromJira } from './imports.mjs'
import { uniqueIssues, writeTickets } from './tickets.mjs'

const KEY_RE = /^[A-Z][A-Z0-9_]*-\d+$/
const BASE_FIELDS = [
  'summary',
  'description',
  'comment',
  'status',
  'resolution',
  'created',
  'updated',
  'resolutiondate',
  'fixVersions',
  'assignee',
  'parent'
]

export function parseJiraTarget(arg1, arg2) {
  let u
  try {
    u = new URL(String(arg1 ?? '').trim())
  } catch {
    throw new Error('Invalid Jira site URL. Use https://your-site.atlassian.net or an epic browse URL.')
  }
  if (!/^https?:$/i.test(u.protocol) || u.username || u.password)
    throw new Error('Jira URL must use http(s) without embedded credentials.')
  const browse = /^(.*?)\/browse\/([A-Z][A-Z0-9_]*-\d+)(?:\/.*)?$/i.exec(u.pathname)
  if (browse)
    return {
      site: `${u.origin}${browse[1].replace(/\/$/, '')}`,
      query: arg2 ? String(arg2).trim() : browse[2].toUpperCase()
    }
  return { site: `${u.origin}${u.pathname.replace(/\/$/, '')}`, query: arg2 ? String(arg2).trim() : '' }
}

export function buildAuthHeader(authArg, env = process.env) {
  if (authArg === 'none') return ''
  if (authArg === 'auto' || authArg === 'env') {
    const token = String(env.JIRA_API_TOKEN ?? '').trim(),
      email = String(env.JIRA_EMAIL ?? '').trim()
    if (!token) {
      if (authArg === 'env') throw new Error('JIRA_API_TOKEN is not set.')
      return ''
    }
    return email ? `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}` : `Bearer ${token}`
  }
  const raw = readFileSync(authArg, 'utf8').trim()
  if (!raw) throw new Error(`${authArg} is empty.`)
  if (/^(?:bearer|basic)\s/i.test(raw)) return raw
  return raw.includes(':') ? `Basic ${Buffer.from(raw).toString('base64')}` : `Bearer ${raw}`
}

export function buildEpicJql(query, epicFieldId = null) {
  const q = String(query ?? '').trim()
  if (!KEY_RE.test(q)) return q
  const link =
    epicFieldId && /^customfield_\d+$/.test(epicFieldId) ? `cf[${epicFieldId.slice(12)}] = ${q}` : `"Epic Link" = ${q}`
  return `key = ${q} OR parent = ${q} OR ${link} ORDER BY created ASC`
}

const httpErr = (msg, extra = {}) => Object.assign(new Error(msg), extra)
const isFallbackable = e => e?.status === 404 || e?.status === 405 || e?.status === 410 || e?.nonJson === true

async function fetchJson(url, headers, expectedOrigin, depth = 0) {
  if (depth > 5) throw new Error('Too many redirects from Jira.')
  const u = new URL(url)
  if (u.origin !== expectedOrigin) throw new Error(`Refusing cross-origin Jira request to ${u.origin}.`)
  const r = await fetch(u.href, { headers, redirect: 'manual', signal: AbortSignal.timeout(30000) })
  if (r.status >= 300 && r.status < 400) {
    const loc = r.headers.get('location')
    if (!loc) throw httpErr(`Jira redirected (${r.status}) without Location header.`, { status: r.status })
    const next = new URL(loc, u.href)
    if (next.origin !== expectedOrigin || next.username || next.password)
      throw new Error(`Refusing cross-origin redirect to ${next.origin}.`)
    if (/\/login\.jsp\b/i.test(next.pathname) || !/\/rest\/api\//i.test(next.pathname))
      throw httpErr(`Jira redirected REST call to ${next.pathname}.`, { status: r.status, nonJson: true })
    return fetchJson(next.href, headers, expectedOrigin, depth + 1)
  }
  const text = await r.text().catch(() => '')
  let parsed = null
  try {
    parsed = text.trim() ? JSON.parse(text) : null
  } catch {}
  const okObj = parsed !== null && typeof parsed === 'object'
  if (!r.ok) {
    const detail =
      (okObj && (apiError(parsed) || (typeof parsed.message === 'string' && parsed.message))) || r.statusText
    const hint =
      (r.status === 401 || r.status === 403) && !headers.authorization
        ? ' (private Jira? set JIRA_API_TOKEN [+ JIRA_EMAIL for Cloud] or pass a token file)'
        : ''
    throw httpErr(`Jira answered ${r.status}: ${detail}${hint}`, { status: r.status })
  }
  if (!okObj) throw httpErr('Jira returned a non-JSON response.', { status: r.status, nonJson: true })
  return parsed
}

async function findEpicField(site, headers, origin) {
  for (const ver of ['3', '2']) {
    try {
      const fields = await fetchJson(`${site}/rest/api/${ver}/field`, headers, origin)
      if (Array.isArray(fields))
        return (
          fields.find(f => /^customfield_\d+$/.test(f?.id ?? '') && /^epic link$/i.test(String(f?.name ?? '').trim()))
            ?.id ?? null
        )
    } catch (e) {
      if (!isFallbackable(e)) break
    }
  }
  return null
}

async function fillTruncated(issues, ver, site, headers, origin) {
  const warned = new Set()
  for (const issue of issues) {
    if (!issue?.key) continue
    const fill = async (section, field, endpoint, responseField) => {
      const inline = Array.isArray(section?.[field]) ? section[field] : []
      if (!(section?.total > inline.length)) return
      const warn = () => {
        if (warned.has(endpoint)) return
        warned.add(endpoint)
        console.error(`Warning: Jira ${endpoint} entries were truncated for ${issue.key}.`)
      }
      if (ver === '2' && endpoint === 'changelog') return warn()
      // Expanded histories may be the newest entries. Rebuild from the first page
      // and retain any inline entries missing from an interrupted download.
      const rebuild = endpoint === 'changelog' || section.startAt > 0
      const rows = rebuild ? [] : [...inline]
      const url = `${site}/rest/api/${ver}/issue/${encodeURIComponent(issue.key)}/${endpoint}`
      for (let page = 0; page < 20 && rows.length < section.total; page++) {
        try {
          const data = await fetchJson(`${url}?startAt=${rows.length}&maxResults=100`, headers, origin)
          const values = data?.[responseField]
          if (!Array.isArray(values) || !values.length) break
          rows.push(...values)
        } catch {
          break
        }
      }
      const unique = new Map()
      for (const row of rows) unique.set(row.id ?? JSON.stringify(row), row)
      if (unique.size < section.total) {
        for (const row of inline) unique.set(row.id ?? JSON.stringify(row), row)
        if (unique.size < section.total) warn()
      }
      section[field] = [...unique.values()]
    }
    await fill(issue.changelog, 'histories', 'changelog', 'values')
    await fill(issue.fields?.comment, 'comments', 'comment', 'comments')
  }
}

async function searchJira(site, jql, fields, headers, origin) {
  const fParam = fields.join(',')
  let v3Err = null
  try {
    const out = [],
      seen = new Set()
    let nextToken = null,
      done = false,
      lastData = null
    for (let p = 0; p < 50; p++) {
      const q = new URLSearchParams({
        jql,
        fields: fParam,
        expand: 'changelog',
        maxResults: '100',
        ...(nextToken && { nextPageToken: nextToken })
      })
      const data = await fetchJson(`${site}/rest/api/3/search/jql?${q}`, headers, origin)
      if (!Array.isArray(data.issues)) throw httpErr('Jira v3 search returned no issues array.', { nonJson: true })
      lastData = data
      for (const x of data.issues) out.push(x)
      if (data.isLast === true || !data.nextPageToken || seen.has(data.nextPageToken)) {
        done = true
        break
      }
      seen.add(data.nextPageToken)
      nextToken = data.nextPageToken
    }
    if (!done && lastData && lastData.isLast !== true && lastData.nextPageToken)
      console.error('Warning: Jira search results were truncated at 50 pages; narrow the JQL query.')
    await fillTruncated(out, '3', site, headers, origin)
    return out
  } catch (err) {
    v3Err = err
    if (!isFallbackable(err) && err.status !== 400) throw err
  }
  try {
    const out = []
    let startAt = 0,
      done = false,
      lastTotal = undefined
    for (let p = 0; p < 50; p++) {
      const q = new URLSearchParams({
        jql,
        fields: fParam,
        expand: 'changelog',
        startAt: String(startAt),
        maxResults: '100'
      })
      const data = await fetchJson(`${site}/rest/api/2/search?${q}`, headers, origin)
      if (!Array.isArray(data.issues)) throw httpErr('Jira v2 search returned no issues array.', { nonJson: true })
      lastTotal = data.total
      for (const x of data.issues) out.push(x)
      if (!data.issues.length) {
        done = true
        break
      }
      startAt += data.issues.length
      if (typeof data.total === 'number' && startAt >= data.total) {
        done = true
        break
      }
    }
    if (!done && typeof lastTotal === 'number' && startAt < lastTotal)
      console.error('Warning: Jira search results were truncated at 50 pages; narrow the JQL query.')
    await fillTruncated(out, '2', site, headers, origin)
    return out
  } catch (v2Err) {
    if (v3Err?.status === 400 && isFallbackable(v2Err)) throw v3Err
    throw v2Err
  }
}

export async function runJira(argv) {
  const [cmd, authArg, targetArg, queryArg] = argv
  if (!['list', 'get'].includes(cmd) || !authArg || !targetArg) {
    console.error(
      'jira.mjs list <auto|env|none|token-file> <site-url>\njira.mjs get  <auto|env|none|token-file> <epic-url>\njira.mjs get  <auto|env|none|token-file> <site-url> <epic-key-or-jql>'
    )
    process.exitCode = 1
    return
  }
  const { site, query } = parseJiraTarget(targetArg, queryArg),
    parsedSite = new URL(site),
    origin = parsedSite.origin
  const auth = buildAuthHeader(authArg)
  if (
    auth &&
    parsedSite.protocol === 'http:' &&
    !['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsedSite.hostname)
  )
    throw new Error('Refusing to send Jira credentials over plaintext http://. Use https://.')
  const headers = { accept: 'application/json', 'user-agent': 'so-far', ...(auth && { authorization: auth }) }
  if (cmd === 'list') {
    let projects
    try {
      projects = await fetchJson(`${site}/rest/api/3/project`, headers, origin)
    } catch (e) {
      if (!isFallbackable(e)) throw e
      projects = await fetchJson(`${site}/rest/api/2/project`, headers, origin)
    }
    const arr = Array.isArray(projects) ? projects : Array.isArray(projects?.values) ? projects.values : []
    console.log(
      'Projects\n' +
        (arr
          .slice(0, 50)
          .map(p => `  ${p.key}  ${p.name}`)
          .join('\n') || '  (none)')
    )
    return
  }
  if (!query) throw new Error('jira.mjs get needs an epic URL, an epic key (e.g. PROJ-1), or a JQL query.')
  const epicField = KEY_RE.test(query) ? await findEpicField(site, headers, origin) : null
  const fields = [...BASE_FIELDS, ...(epicField ? [epicField] : [])]
  let issues
  try {
    issues = await searchJira(site, buildEpicJql(query, epicField), fields, headers, origin)
  } catch (e) {
    if (KEY_RE.test(query) && e.status === 400)
      issues = await searchJira(
        site,
        `key = ${query} OR parent = ${query} ORDER BY created ASC`,
        fields,
        headers,
        origin
      )
    else throw e
  }
  const unique = uniqueIssues(issues, 'key')
  const tickets = fromJira({ issues: unique }, site)
  writeTickets(tickets)
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  runJira(process.argv.slice(2)).catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
