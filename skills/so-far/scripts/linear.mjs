#!/usr/bin/env node
// Linear to tickets.json. Read only: it sends queries, never changes.
//   linear.mjs list <key-file>                     teams and projects you can choose
//   linear.mjs get <key-file> <team key or project name>   writes tickets.json
// The key is read from a file, or from LINEAR_API_KEY when <key-file> is "env". It is never printed or saved.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const STATE = { triage: 'todo', backlog: 'todo', unstarted: 'todo', started: 'doing', completed: 'done', canceled: 'dropped', duplicate: 'dropped' }
const day = d => d.slice(0, 10), state = s => s.type === 'started' && /review|qa|test/i.test(s.name) ? 'review' : STATE[s.type] ?? 'todo'
export function fromLinear(issues) {
  return issues.map(i => {
    const moves = [...i.history.nodes].sort((a, b) => a.createdAt < b.createdAt ? -1 : 1).filter(h => h.toState), history = [[day(i.createdAt), moves[0]?.fromState ? state(moves[0].fromState) : 'todo']]
    for (const h of moves) history.push([day(h.createdAt), state(h.toState)])
    // The state today is a fact, so it wins over the history.
    const now = state(i.state); if (history.at(-1)[1] !== now) history.push([day(i.completedAt ?? i.canceledAt ?? i.updatedAt), now])
    const notes = (i.comments?.nodes ?? []).map(c => c.body), labels = i.labels.nodes.map(l => l.name)
    return { key: i.identifier, url: i.url, title: i.title.trim(), text: [i.description, ...notes].filter(Boolean).join('\n\n'), status: i.state.name, assigned: !!i.assignee, ...(labels.length && { labels }), history }
  })
}

async function main([cmd, file, name]) {
  if (!['list', 'get'].includes(cmd) || !file || (cmd === 'get' && !name)) { console.error('linear.mjs list <key-file|env>\nlinear.mjs get <key-file|env> <team key or project name>'); process.exitCode = 1; return }
  const key = (file === 'env' ? process.env.LINEAR_API_KEY ?? '' : readFileSync(file, 'utf8')).trim()
  const ask = async (query, variables = {}) => {
    const r = await fetch('https://api.linear.app/graphql', { method: 'POST', headers: { 'content-type': 'application/json', authorization: key }, body: JSON.stringify({ query, variables }) }), j = await r.json().catch(() => ({}))
    if (!r.ok || j.errors) throw new Error(`Linear answered ${r.status}: ${(j.errors ?? []).map(e => e.message).join('; ')}`); return j.data
  }
  const pages = async (field, fields, size, args = '', vars = '', values = {}) => { const out = []; let after = null; do { const c = (await ask(`query($after:String${vars}){ ${field}(first:${size}, after:$after${args}){ nodes{ ${fields} } pageInfo{ hasNextPage endCursor } } }`, { ...values, after }))[field]; out.push(...c.nodes); after = c.pageInfo.hasNextPage ? c.pageInfo.endCursor : null } while (after); return out }
  const teams = await pages('teams', 'key name', 50), projects = await pages('projects', 'id name description content', 50)
  if (cmd === 'list') { console.log('Teams\n' + teams.map(t => `  ${t.key}  ${t.name}`).join('\n') + '\nProjects\n' + projects.map(p => `  ${p.name}`).join('\n')); return }
  const team = teams.find(t => t.key === name), found = projects.filter(p => p.name === name)
  if (!team && found.length !== 1) throw new Error(found.length ? `${found.length} projects are called "${name}".` : `No team key or project called "${name}". Run list.`)
  const H = 'nodes{ createdAt fromState{ name type } toState{ name type } } pageInfo{ hasNextPage endCursor }'
  const issues = await pages('issues', `id identifier url title description createdAt updatedAt completedAt canceledAt state{ name type } assignee{ id } labels(first:10){ nodes{ name } } comments(first:20){ nodes{ body } } history(first:30){ ${H} }`, 20, ', includeArchived:true, filter:$filter', ', $filter:IssueFilter', { filter: team ? { team: { key: { eq: name } } } : { project: { id: { eq: found[0].id } } } })
  for (const i of issues) for (let p = i.history.pageInfo; p.hasNextPage;) { const h = (await ask(`query($id:String!,$after:String){ issue(id:$id){ history(first:50, after:$after){ ${H} } } }`, { id: i.id, after: p.endCursor })).issue.history; i.history.nodes.push(...h.nodes); p = h.pageInfo }
  writeFileSync('tickets.json', JSON.stringify({ collected: new Date().toLocaleDateString('sv'), tickets: fromLinear(issues) }, null, 1)); console.log(`${issues.length} tickets.`)
  if (!team && (found[0].description || found[0].content)) console.log('The project says:\n' + [found[0].description, found[0].content].filter(Boolean).join('\n\n'))
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1 })
