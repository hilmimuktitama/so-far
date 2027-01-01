#!/usr/bin/env node
// GitHub Issues to tickets.json. Read only: it sends GET requests, never changes.
//   github.mjs list <auto|env|none|token-file> <owner/repo|github-url>
//   github.mjs get  <auto|env|none|token-file> <owner/repo|github-url> [--milestone <title>] [--label <name>]
//   github.mjs from-json <issues.json>... [--releases <releases.json>]
// "auto" uses GITHUB_TOKEN / GH_TOKEN, or an already-logged-in `gh` CLI token, or falls back to public access.
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { apiError } from './imports.mjs'
import {
  writeTickets,
  uniqueIssues,
  ticketDates,
  classifyState,
  HARD_DROPPED,
  day,
  NON_FIX_LABEL_RE,
  safeUrl,
  stripScope
} from './tickets.mjs'

const byTime = (a, b) => {
  const x = a?.created_at ?? '',
    y = b?.created_at ?? ''
  return x < y ? -1 : x > y ? 1 : 0
}
const norm = s =>
  (s ?? '')
    .trim()
    .replace(/^v(?=\d)/i, '')
    .toLowerCase()
const labelStage = l => {
  const st = classifyState(stripScope(l)).state
  return st === 'review' || st === 'doing' ? st : null
}

function activeStage(labels) {
  const stages = [...labels].map(labelStage)
  return stages.includes('review') ? 'review' : stages.includes('doing') ? 'doing' : 'todo'
}

function releaseDay(issue, releases) {
  const created = day(issue.created_at) ?? ''
  const pub = (Array.isArray(releases) ? releases : [])
    .filter(r => r && !r.draft && !r.prerelease && day(r.published_at) >= created && day(r.published_at))
    .sort((a, b) => (a.published_at < b.published_at ? -1 : a.published_at > b.published_at ? 1 : 0))
  const closedDay = day(issue.closed_at)
  const ms = norm(issue.milestone?.title)
  const num = Number(issue.number)
  const ref = Number.isInteger(num) && num > 0 ? new RegExp(`(?<![\\w-])#${num}\\b`) : null
  const pick = list =>
    (ms && list.find(r => norm(r.tag_name) === ms || norm(r.name) === ms)) || list.find(r => ref?.test(r.body ?? ''))
  const hit = (closedDay && pick(pub.filter(r => day(r.published_at) >= closedDay))) || pick(pub)
  return hit ? day(hit.published_at) : undefined
}

export function fromGitHub(issues, releases = []) {
  const fallbackDay = new Date().toLocaleDateString('sv')
  return (Array.isArray(issues) ? issues : [])
    .filter(i => i && typeof i === 'object' && !i.pull_request)
    .map(i => {
      const num = i.number != null && String(i.number).trim() !== '' ? String(i.number).trim() : null
      const key = num ? `#${num}` : ''
      const labels = (Array.isArray(i.labels) ? i.labels : [])
        .map(l => (typeof l === 'string' ? l : l?.name))
        .filter(Boolean)
      const created = day(i.created_at) || day(i.updated_at) || day(i.closed_at) || fallbackDay
      const history = [[created, 'todo']],
        push = (d, s) => {
          const at = d && d >= history.at(-1)[0] ? d : history.at(-1)[0]
          history.push([at, s])
        }
      const active = new Set(),
        rawEvents = Array.isArray(i._events) ? i._events : Array.isArray(i.events) ? i.events : []
      let isClosed = false
      for (const e of [...rawEvents].filter(e => e && typeof e === 'object').sort(byTime)) {
        const d = day(e.created_at)
        if (!d) continue
        if ((e.event === 'labeled' || e.event === 'unlabeled') && e.label?.name) {
          if (e.event === 'labeled') active.add(e.label.name)
          else active.delete(e.label.name)
          if (!isClosed && labelStage(e.label.name)) {
            const stage = activeStage(active)
            if (stage !== history.at(-1)[1]) push(d, stage)
          }
        } else if (e.event === 'closed') {
          isClosed = true
          const drop =
            e.state_reason === 'not_planned' ||
            e.state_reason === 'duplicate' ||
            [...active].some(l =>
              (e.state_reason === 'completed' ? HARD_DROPPED : NON_FIX_LABEL_RE).test(stripScope(l))
            )
          push(d, drop ? 'dropped' : 'done')
        } else if (e.event === 'reopened') {
          isClosed = false
          push(d, activeStage(active))
        }
      }
      const hasHardDrop = labels.some(l => HARD_DROPPED.test(stripScope(l)))
      const isDropped =
        i.state === 'closed' &&
        (i.state_reason === 'not_planned' ||
          i.state_reason === 'duplicate' ||
          hasHardDrop ||
          (i.state_reason !== 'completed' && labels.some(l => NON_FIX_LABEL_RE.test(stripScope(l)))))
      const now = i.state === 'closed' ? (isDropped ? 'dropped' : 'done') : activeStage(labels)
      const shipped = now === 'done' ? releaseDay(i, releases) : undefined,
        updatedDay = day(i.updated_at)
      const unreleased = now === 'done' && !shipped && i.milestone?.state === 'open'
      const comments = (Array.isArray(i._comments) ? i._comments : Array.isArray(i.comments) ? i.comments : [])
        .map(c => (typeof c === 'string' ? c : c?.body))
        .filter(Boolean)
      const dropLabel = hasHardDrop ? labels.find(l => HARD_DROPPED.test(stripScope(l))) : null
      const status =
        i.state === 'closed'
          ? dropLabel
            ? `Closed, ${dropLabel}`
            : i.state_reason === 'duplicate'
              ? 'Closed, duplicate'
              : isDropped
                ? 'Closed, not planned'
                : 'Closed'
          : 'Open'
      return {
        key,
        url: safeUrl(i.html_url),
        title: (i.title ?? '').trim(),
        text: [i.body, ...comments].filter(Boolean).join('\n\n'),
        status,
        assigned: Boolean(i.assignee || i.assignees?.length),
        ...(labels.length && { labels }),
        ...ticketDates(history, now, { closed: day(i.closed_at), updated: updatedDay, shipped, unreleased })
      }
    })
}

const isValidRepo = repo => /^[\w.-]+\/[\w.-]+$/.test(repo ?? '') && repo.split('/').every(s => s !== '.' && s !== '..')
export function parseGitHubTarget(input) {
  const s = String(input ?? '').trim()
  if (isValidRepo(s)) return { repo: s, milestone: null, hasQuery: false }
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)|%2e|%2f|%5c|\\/i.test(s)) return { repo: '', milestone: null, hasQuery: false }
  try {
    const u = new URL(s)
    if (!/^https?:$/i.test(u.protocol) || !/^(?:www\.)?github\.com$/i.test(u.hostname))
      return { repo: '', milestone: null, hasQuery: false }
    const segs = u.pathname.replace(/^\/+|\/+$/g, '').split('/'),
      repo = segs.length >= 2 ? `${segs[0]}/${segs[1].replace(/\.git$/i, '')}` : ''
    if (!isValidRepo(repo)) return { repo: '', milestone: null, hasQuery: false }
    return {
      repo,
      milestone: segs[2] === 'milestone' && /^\d+$/.test(segs[3] ?? '') ? segs[3] : null,
      hasQuery: u.search.length > 0
    }
  } catch {
    return { repo: '', milestone: null, hasQuery: false }
  }
}

function resolveGitHubToken(tokenArg) {
  if (tokenArg === 'none') return ''
  if (tokenArg === 'env') {
    const t = String(process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? '').trim()
    if (!t) throw new Error('GITHUB_TOKEN is not set.')
    return t
  }
  if (tokenArg === 'auto') {
    const t = String(process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? '').trim()
    if (t) return t
    try {
      return execFileSync('gh', ['auth', 'token'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 3000
      }).trim()
    } catch {
      return ''
    }
  }
  const t = readFileSync(tokenArg, 'utf8').trim()
  if (!t) throw new Error(`${tokenArg} is empty.`)
  return t
}

export const safeNextLink = (linkHeader, repo) => {
  const raw = /<([^>]+)>;\s*rel="next"/.exec(linkHeader ?? '')?.[1]
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.origin !== 'https://api.github.com' || u.username || u.password) return null
    return u.pathname.startsWith(`/repos/${repo}/`) ||
      /^\/repositories\/\d+\/(?:issues(?:\/\d+\/(?:events|comments))?|milestones|labels|releases)$/.test(u.pathname)
      ? u.href
      : null
  } catch {
    return null
  }
}

async function main([cmd, ...args]) {
  if (cmd === 'from-json' && args.length) {
    const files = []
    let releasesFile = null
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--releases') {
        if (i + 1 >= args.length) throw new Error('--releases needs a file.')
        releasesFile = args[++i]
      } else files.push(args[i])
    }
    if (!files.length) throw new Error('from-json needs at least one issues JSON file.')
    const raw = files.flatMap(f => {
      const x = JSON.parse(readFileSync(f, 'utf8')),
        err = apiError(x)
      if (err) throw new Error(`${f}: GitHub export is an API error: ${err}`)
      return Array.isArray(x) ? x : (x.items ?? x.issues ?? [x])
    })
    const releases = releasesFile
      ? (() => {
          const r = JSON.parse(readFileSync(releasesFile, 'utf8')),
            err = apiError(r)
          if (err) throw new Error(`${releasesFile}: releases file is an API error: ${err}`)
          return Array.isArray(r) ? r : (r.releases ?? r.items ?? [r])
        })()
      : []
    const only = raw.filter(i => i && typeof i === 'object' && !i.pull_request)
    const unique = uniqueIssues(only, 'number')
    const tickets = fromGitHub(unique, releases),
      shipped = tickets.filter(t => t.shipped).length,
      done = tickets.filter(t => t.history.at(-1)?.[1] === 'done').length
    const stable = releases
      .filter(r => r && !r.draft && !r.prerelease && day(r.published_at))
      .sort((a, b) => (a.published_at > b.published_at ? -1 : a.published_at < b.published_at ? 1 : 0))
      .slice(0, 5)
      .map(r => `${r.tag_name} (${day(r.published_at)})`)
    const note =
      releases.length && done && !shipped
        ? `Note: none of the ${done} closed tickets matched a release by milestone title or #number in release notes. Recent stable releases: ${stable.join(', ') || '(none)'}.`
        : ''
    return writeTickets(tickets, { messages: note ? [note] : [] })
  }
  const [tokenArg, repoArg, ...rest] = args,
    parsed = parseGitHubTarget(repoArg),
    repo = parsed.repo
  if (!['list', 'get'].includes(cmd) || !tokenArg || !isValidRepo(repo)) {
    console.error(
      'github.mjs list <auto|env|none|token-file> <owner/repo|github-url>\ngithub.mjs get  <auto|env|none|token-file> <owner/repo|github-url> [--milestone <title>] [--label <name>]\ngithub.mjs from-json <issues.json>... [--releases <releases.json>]'
    )
    process.exitCode = 1
    return
  }
  const token = resolveGitHubToken(tokenArg),
    api = `https://api.github.com/repos/${repo}`
  const headers = {
    accept: 'application/vnd.github+json',
    'user-agent': 'so-far',
    ...(token && { authorization: `Bearer ${token}` })
  }
  const ask = async url => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) }),
      raw = await r.json().catch(() => ({})),
      j = raw && typeof raw === 'object' ? raw : {}
    if (!r.ok)
      throw new Error(
        `GitHub answered ${r.status}: ${j.message ?? r.statusText}${(r.status === 401 || r.status === 403 || r.status === 404) && !token ? ' (private repo or rate limit? sign in with `gh auth login`, set GITHUB_TOKEN, or pass a token file)' : ''}`
      )
    return { data: j, next: safeNextLink(r.headers.get('link'), repo) }
  }
  let rateLimited = false
  const pages = async url => {
    const out = [],
      seen = new Set()
    let u = url,
      n = 0
    for (; u && !seen.has(u) && n < 50; n++) {
      if (rateLimited) throw new Error('GitHub rate limit reached.')
      seen.add(u)
      const { data, next } = await ask(u)
      if (Array.isArray(data)) for (const x of data) out.push(x)
      u = next
    }
    if (u && n >= 50 && !seen.has(u))
      console.error('Warning: GitHub results were capped at 50 pages; some results may be missing.')
    return out
  }
  if (cmd === 'list') {
    const [ms, lb] = await Promise.all([
      pages(`${api}/milestones?state=all&per_page=100`),
      pages(`${api}/labels?per_page=100`)
    ])
    console.log(
      'Milestones\n' +
        (ms.map(m => `  #${m.number}  ${m.title} (${m.state})`).join('\n') || '  (none)') +
        '\nLabels\n' +
        (lb.map(l => `  ${l.name}`).join('\n') || '  (none)')
    )
    return
  }
  if (parsed.hasQuery)
    console.error(
      'Note: query parameters in the GitHub URL are not applied automatically; pass --milestone or --label to filter.'
    )
  let milestone = parsed.milestone,
    label
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--milestone') {
      if (i + 1 >= rest.length) throw new Error('--milestone needs a value.')
      milestone = rest[++i]
    } else if (rest[i] === '--label') {
      if (i + 1 >= rest.length) throw new Error('--label needs a value.')
      label = rest[++i]
    }
  }
  const q = new URLSearchParams({ state: 'all', per_page: '100' })
  if (milestone) {
    const hit = (await pages(`${api}/milestones?state=all&per_page=100`)).find(
      m => m.title === milestone || String(m.number) === milestone
    )
    if (!hit) throw new Error(`No milestone "${milestone}" in ${repo}. Run list.`)
    q.set('milestone', String(hit.number))
  }
  if (label) q.set('labels', label)
  const issues = await pages(`${api}/issues?${q}`)
  let releases = []
  try {
    releases = await pages(`${api}/releases?per_page=100`)
  } catch (e) {
    console.error(`Warning: could not fetch releases (${e.message}); shipped dates will be omitted.`)
    if (/\b(403|429)\b/.test(e.message)) rateLimited = true
  }
  const only = issues.filter(i => i && typeof i === 'object' && !i.pull_request)
  let missedEvents = 0,
    missedComments = 0,
    nextIssue = 0
  const handle = async i => {
    const num = Number(i.number)
    if (rateLimited || !Number.isInteger(num) || num <= 0) {
      i._events = []
      i._comments = []
      if (rateLimited) {
        missedEvents++
        if (i.comments > 0) missedComments++
      }
      return
    }
    try {
      i._events = await pages(`${api}/issues/${num}/events?per_page=100`)
    } catch (e) {
      i._events = []
      if (++missedEvents === 1)
        console.error(`Warning: could not fetch issue timeline events (${e.message}); past days may be less exact.`)
      if (/\b(403|429)\b/.test(e.message)) rateLimited = true
    }
    if (i.comments > 0 && !rateLimited) {
      try {
        i._comments = await pages(`${api}/issues/${num}/comments?per_page=100`)
      } catch (e) {
        i._comments = []
        if (++missedComments === 1)
          console.error(`Warning: could not fetch issue comments (${e.message}); comment quotes may be missing.`)
        if (/\b(403|429)\b/.test(e.message)) rateLimited = true
      }
    } else {
      if (i.comments > 0) missedComments++
      i._comments = []
    }
  }
  const worker = async () => {
    while (nextIssue < only.length) await handle(only[nextIssue++])
  }
  await Promise.all(Array.from({ length: Math.min(4, only.length) }, worker))
  if (missedEvents > 1) console.error(`Warning: skipped timeline events on ${missedEvents} issues.`)
  if (missedComments > 1) console.error(`Warning: skipped comments on ${missedComments} issues.`)
  writeTickets(fromGitHub(only, releases))
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main(process.argv.slice(2)).catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
