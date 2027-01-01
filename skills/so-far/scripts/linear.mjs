#!/usr/bin/env node
// Linear to tickets.json. Read only: it sends queries, never changes.
//   linear.mjs list <auto|env|key-file>                     teams and projects you can choose
//   linear.mjs get  <auto|env|key-file> <team key or project name, id or slugId>   writes tickets.json
// "auto" and "env" read LINEAR_API_KEY from the environment. It is never printed or saved.
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { writeTickets, ticketDates, classifyState, day, safeUrl } from './tickets.mjs'

const STATE = {
  triage: 'todo',
  backlog: 'todo',
  unstarted: 'todo',
  started: 'doing',
  completed: 'done',
  canceled: 'dropped',
  duplicate: 'dropped'
}
const state = s =>
  s?.type === 'started' && classifyState(s.name ?? '').state === 'review' ? 'review' : (STATE[s?.type] ?? 'todo')
const byCreatedAt = (a, b) => {
  const x = a?.createdAt ?? '',
    y = b?.createdAt ?? ''
  return x < y ? -1 : x > y ? 1 : 0
}
export function fromLinear(issues) {
  const fallbackDay = new Date().toLocaleDateString('sv')
  return (Array.isArray(issues) ? issues : [])
    .filter(i => i && typeof i === 'object')
    .map(i => {
      const created = day(i.createdAt) || day(i.updatedAt) || day(i.completedAt) || fallbackDay
      const moves = [...(i.history?.nodes ?? [])]
          .filter(h => h && typeof h === 'object' && h.toState)
          .sort(byCreatedAt),
        history = [[created, moves[0]?.fromState ? state(moves[0].fromState) : 'todo']]
      for (const h of moves) {
        const d = day(h.createdAt)
        if (d) history.push([d >= history.at(-1)[0] ? d : history.at(-1)[0], state(h.toState)])
      }
      const now = state(i.state)
      const closed = day(now === 'dropped' ? i.canceledAt : i.completedAt)
      const notes = (i.comments?.nodes ?? [])
          .filter(c => c && typeof c === 'object')
          .map(c => c.body)
          .filter(Boolean),
        labels = (i.labels?.nodes ?? [])
          .filter(l => l && typeof l === 'object')
          .map(l => l.name)
          .filter(Boolean)
      const updatedDay = day(i.updatedAt)
      return {
        key: i.identifier?.trim() || '',
        url: safeUrl(i.url),
        title: (i.title ?? '').trim(),
        text: [i.description, ...notes].filter(Boolean).join('\n\n'),
        status: i.state?.name ?? 'Unknown',
        assigned: !!i.assignee,
        ...(labels.length && { labels }),
        ...ticketDates(history, now, { closed, updated: updatedDay })
      }
    })
}

async function main([cmd, file, name]) {
  if (!['list', 'get'].includes(cmd) || !file || (cmd === 'get' && !name)) {
    console.error(
      'linear.mjs list <auto|env|key-file>\nlinear.mjs get <auto|env|key-file> <team key or project name, id or slugId>'
    )
    process.exitCode = 1
    return
  }
  const key = (
    file === 'env' || file === 'auto' ? (process.env.LINEAR_API_KEY ?? '') : readFileSync(file, 'utf8')
  ).trim()
  if (!key) throw new Error(file === 'env' || file === 'auto' ? 'LINEAR_API_KEY is not set.' : `${file} is empty.`)
  const ask = async (query, variables = {}) => {
    const r = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: key },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(30000)
    })
    const raw = await r.json().catch(() => ({})),
      j = raw && typeof raw === 'object' ? raw : {}
    if (!r.ok || j.errors)
      throw new Error(
        `Linear answered ${r.status}: ${(Array.isArray(j.errors) ? j.errors : []).map(e => e?.message ?? String(e)).join('; ')}`
      )
    return j.data
  }
  const pages = async (field, fields, size, args = '', vars = '', values = {}) => {
    const out = [],
      seen = new Set()
    let after = null
    for (let page = 0; page < 50; page++) {
      const c = (
        await ask(
          `query($after:String${vars}){ ${field}(first:${size}, after:$after${args}){ nodes{ ${fields} } pageInfo{ hasNextPage endCursor } } }`,
          { ...values, after }
        )
      )?.[field]
      if (!Array.isArray(c?.nodes)) throw new Error(`Linear returned no ${field} list.`)
      out.push(...c.nodes)
      if (!c.pageInfo?.hasNextPage) return out
      after = c.pageInfo.endCursor
      if (!after || seen.has(after)) throw new Error(`Linear pagination stalled for ${field}.`)
      seen.add(after)
    }
    console.error(`Warning: Linear ${field} results were capped at 50 pages.`)
    return out
  }
  const teams = await pages('teams', 'key name', 50),
    projects = await pages('projects', 'id name slugId', 50)
  if (cmd === 'list') {
    const dupes = new Map()
    for (const p of projects) dupes.set(p.name, (dupes.get(p.name) ?? 0) + 1)
    console.log(
      'Teams\n' +
        teams.map(t => `  ${t.key}  ${t.name}`).join('\n') +
        '\nProjects\n' +
        projects.map(p => `  ${p.name}${dupes.get(p.name) > 1 ? `  ${p.slugId ?? p.id}` : ''}`).join('\n')
    )
    return
  }
  const team = teams.find(t => t.key === name),
    found = projects.filter(p => p.name === name || p.id === name || p.slugId === name)
  if (!team && found.length !== 1)
    throw new Error(
      found.length
        ? `${found.length} projects match "${name}": ${found
            .map(p => `${p.name} (id ${p.id}${p.slugId ? `, slugId ${p.slugId}` : ''})`)
            .join('; ')}. Pass one id or slugId.`
        : `No team key or project called "${name}". Run list.`
    )
  const H = 'nodes{ createdAt fromState{ name type } toState{ name type } } pageInfo{ hasNextPage endCursor }',
    C = 'nodes{ body } pageInfo{ hasNextPage endCursor }'
  const issues = await pages(
    'issues',
    `id identifier url title description createdAt updatedAt completedAt canceledAt state{ name type } assignee{ id } labels(first:25){ nodes{ name } } comments(first:30){ ${C} } history(first:30){ ${H} }`,
    20,
    ', includeArchived:true, filter:$filter',
    ', $filter:IssueFilter',
    { filter: team ? { team: { key: { eq: name } } } : { project: { id: { eq: found[0].id } } } }
  )
  for (const i of issues) {
    const seenH = new Set()
    let hc = 0
    for (let p = i.history?.pageInfo; p?.hasNextPage && p.endCursor && !seenH.has(p.endCursor) && hc < 50; hc++) {
      seenH.add(p.endCursor)
      const h = (
        await ask(`query($id:String!,$after:String){ issue(id:$id){ history(first:50, after:$after){ ${H} } } }`, {
          id: i.id,
          after: p.endCursor
        })
      )?.issue?.history
      if (!h) break
      for (const x of h.nodes ?? []) i.history.nodes.push(x)
      p = h.pageInfo
    }
    const seenC = new Set()
    let cc = 0
    for (let p = i.comments?.pageInfo; p?.hasNextPage && p.endCursor && !seenC.has(p.endCursor) && cc < 50; cc++) {
      seenC.add(p.endCursor)
      const c = (
        await ask(`query($id:String!,$after:String){ issue(id:$id){ comments(first:50, after:$after){ ${C} } } }`, {
          id: i.id,
          after: p.endCursor
        })
      )?.issue?.comments
      if (!c) break
      for (const x of c.nodes ?? []) i.comments.nodes.push(x)
      p = c.pageInfo
    }
  }
  const tickets = fromLinear(issues)
  const p = team
    ? null
    : (await ask(`query($id:String!){ project(id:$id){ description content } }`, { id: found[0].id }))?.project
  writeTickets(tickets)
  if (p?.description || p?.content)
    console.log('The project says:\n' + [p.description, p.content].filter(Boolean).join('\n\n'))
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main(process.argv.slice(2)).catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
