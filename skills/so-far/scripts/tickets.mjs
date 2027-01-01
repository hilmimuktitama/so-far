// Shared ticket rules. Adapters supply tracker facts, never story progress.
import { writeFileSync } from 'node:fs'

export const STATES = ['todo', 'doing', 'review', 'done', 'dropped']
export const safeUrl = u => {
  const s = String(u ?? '').trim()
  return /^https?:\/\//i.test(s) ? s : ''
}
export const stripScope = s =>
  String(s ?? '')
    .trim()
    .replace(/^[^:]+::?\s*/, '')
    .trim()
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
export const isValidIsoDay = d => {
  if (typeof d !== 'string' || !ISO_DAY.test(d)) return false
  const [y, m, day] = d.split('-').map(Number),
    dt = new Date(Date.UTC(y, m - 1, day))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day
}

export const day = d => {
  const s = String(d ?? '').slice(0, 10)
  return isValidIsoDay(s) ? s : ''
}

// Pages can overlap. Keep rows without identifiers separate so validation reports each one.
export function uniqueIssues(rows, field) {
  const issues = new Map()
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    issues.set(String(row[field] ?? '').trim() || Symbol(), row)
  }
  return [...issues.values()]
}

export const NON_FIX_RE =
  /\b(won.?t(?:[\s-]?fix|[\s-]?do)?|wontfix|duplicate|invalid|incomplete|cannot(?:[\s-]?repro(?:duce)?)?|no[\s-]?repro|unreproducible|not.?planned|not[\s-]?a(?:[\s-]?bug)?|working[\s-]?as[\s-]?intended|by[\s-]?design|as[\s-]?designed|dropped|not[\s-]+fixed|abandoned|obsolete|cancel+ed|declined|rejected|archived|removed|superseded|stale)\b/i
export const HARD_DROPPED =
  /^(duplicate|not[\s-]?a[\s-]?bug|working[\s-]?as[\s-]?intended|by[\s-]?design|as[\s-]?designed|cannot[\s-]?repro(?:duce)?|no[\s-]?repro|unreproducible|invalid|declined|superseded)$/i
export const NON_FIX_LABEL_RE =
  /^(won.?t(?:[\s-]?fix|[\s-]?do)?|wontfix|duplicate|invalid|not[\s-]?planned|not[\s-]?a[\s-]?bug|working[\s-]?as[\s-]?intended|by[\s-]?design|as[\s-]?designed|cannot[\s-]?repro(?:duce)?|no[\s-]?repro|unreproducible|dropped|not[\s-]+fixed|abandoned|obsolete|declined|superseded|stale)$/i
export const PENDING_RELEASE_RE =
  /\b(?:pending|awaiting)\s+(?:deploy(?:ment)?|release|rollout)|not\s+(?:yet\s+)?(?:deployed|released|shipped)\b/i
const DONE_HEAD_RE =
  /^(done|closed|complete(?:d)?|resolved|fixed|merged|shipped|released|live|deployed|finished)(?:\b|$)/i

export function classifyState(raw, words = {}, resolution = '') {
  const s = String(raw ?? '').trim(),
    res = String(resolution ?? '').trim()
  if (s && Object.hasOwn(words, s)) return { state: words[s], matched: true }
  const low = s.toLowerCase()
  for (const k of Object.keys(words)) if (k.toLowerCase() === low) return { state: words[k], matched: true }
  const clean = s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim()
  if (clean && Object.hasOwn(words, clean)) return { state: words[clean], matched: true }
  if (!clean) return { state: 'todo', matched: true }
  // Given up wins over any open word: "Closed - Not Planned" is not planned work. A reopened ticket keeps its old resolution.
  if (NON_FIX_RE.test(clean) || (NON_FIX_RE.test(res) && !/\breopen/i.test(clean)))
    return { state: 'dropped', matched: true }
  if (
    /\b(reopened|not[\s_-]?started|unstarted|not[\s_-]+(?:in[\s_-]+)?(?:progress|dev|ready|done)|to[\s_-]?do|backlog|triage|unassigned|selected for|ready for (?:dev|build|work)|unverified|icebox|upcoming)\b/i.test(
      clean
    )
  )
    return { state: 'todo', matched: true }
  const notReview = /\b(?:not[\s_-]+(?:in[\s_-]+)?|no[\s_-]+)(?:review|qa|testing)\b/i
  if (
    DONE_HEAD_RE.test(clean) &&
    !/\b(?:blocked|(?:pending|awaiting|needs?)\s+(?:qa|review|testing|approval))\b/i.test(clean)
  )
    return { state: 'done', matched: true }
  if (
    !notReview.test(clean) &&
    /\b(in[\s_-]?review|code[\s_-]?review|peer[\s_-]?review|review|qa|testing|verify|verifying|staging|uat|approval|sign.?off)\b/i.test(
      clean
    )
  )
    return { state: 'review', matched: true }
  if (
    /\b(in[\s_-]?progress|doing|wip|started|active|blocked|in[\s_-]?dev(?:elopment)?|developing|building|implementing|under[\s_-]?way)\b/i.test(
      clean
    )
  )
    return { state: 'doing', matched: true }
  // Open, new or planned only say "not started" when nothing more exact does.
  if (/\b(planned|new|open(?:ed)?)\b/i.test(clean)) return { state: 'todo', matched: true }
  if (notReview.test(clean)) return { state: 'todo', matched: true }
  if (DONE_HEAD_RE.test(clean.split(/\s*[-(/:|]/)[0].trim())) return { state: 'done', matched: true }
  return { state: 'todo', matched: false }
}
export const normalizeState = (raw, words = {}, resolution = '') => classifyState(raw, words, resolution).state

// Preserve earlier transitions. A stale close date cannot date a reopening.
export function ticketDates(history, now, { closed, updated, shipped, unreleased, collected } = {}) {
  const [lastDay, lastState] = history.at(-1)
  if (now !== lastState) {
    const terminal = now === 'done' || now === 'dropped'
    const at = [terminal && closed, updated, collected].find(date => date && date >= lastDay)
    history.push([at || lastDay, now])
  }
  const facts = { history }
  if (now !== 'done') return facts
  if (unreleased) facts.unreleased = true
  else if (shipped) facts.shipped = shipped
  if (updated && updated > (facts.shipped || history.at(-1)[0])) facts.updated = updated
  return facts
}

// tickets.json may say on which day it was collected. Pages read every day from that, so it must be a real day.
export const collectedError = raw =>
  raw && typeof raw === 'object' && !Array.isArray(raw) && raw.collected !== undefined && !isValidIsoDay(raw.collected)
    ? `"collected" is the day the tickets were collected, YYYY-MM-DD. It says ${JSON.stringify(raw.collected)}.`
    : ''

export function checkTickets(input) {
  // The whole file, { collected, tickets }, is checked too. A plain list is checked as it always was.
  if (input && typeof input === 'object' && !Array.isArray(input) && Array.isArray(input.tickets)) {
    const bad = collectedError(input),
      inner = checkTickets(input.tickets)
    return { errors: [...(bad ? [bad] : []), ...inner.errors], notes: inner.notes }
  }
  const list = input,
    errors = [],
    notes = []
  if (!Array.isArray(list))
    return {
      errors: ['tickets.json must hold a list of tickets, or { "collected": "YYYY-MM-DD", "tickets": [...] }.'],
      notes
    }
  const seen = new Set()
  let singleHistory = 0,
    noText = 0
  for (const [i, t] of list.entries()) {
    if (!t || typeof t !== 'object') {
      errors.push(`Ticket #${i + 1}: must be an object.`)
      continue
    }
    const label = t.key || `Ticket #${i + 1}`
    if (typeof t.key !== 'string' || !t.key.trim())
      errors.push(
        `${label}: missing "key". Map an existing stable ID field or stop and request IDs. Never infer IDs from titles, row order or earlier tickets.`
      )
    else if (seen.has(t.key)) errors.push(`${t.key}: duplicate ticket key.`)
    else seen.add(t.key)
    if (!t.title || typeof t.title !== 'string') errors.push(`${label}: missing "title".`)
    if (!Array.isArray(t.history) || !t.history.length) {
      errors.push(`${label}: history needs at least one [date, state] entry.`)
      continue
    }
    if (t.history.length === 1) singleHistory++
    if (!t.text || !String(t.text).trim()) noText++
    let prev = ''
    for (const entry of t.history) {
      if (!Array.isArray(entry) || entry.length < 2) {
        errors.push(`${label}: each history entry needs [date, state].`)
        continue
      }
      const [d, s] = entry
      if (!isValidIsoDay(d)) errors.push(`${label}: invalid date "${d}" (use YYYY-MM-DD).`)
      else if (prev && d < prev) errors.push(`${label}: history is out of order (${d} after ${prev}).`)
      else prev = d
      if (!STATES.includes(s)) errors.push(`${label}: unknown state "${s}".`)
    }
    if (t.shipped !== undefined && !isValidIsoDay(t.shipped))
      errors.push(`${label}: invalid shipped date "${t.shipped}" (use YYYY-MM-DD).`)
    if (
      t.history.at(-1)?.[1] === 'done' &&
      Array.isArray(t.labels) &&
      t.labels.some(l => NON_FIX_LABEL_RE.test(stripScope(l)))
    ) {
      notes.push(
        `${label} is marked "done" but carries a non-fix label (${t.labels.filter(l => NON_FIX_LABEL_RE.test(stripScope(l))).join(', ')}). Should its final state be "dropped"?`
      )
    }
  }
  if (!list.length) notes.push('tickets.json has 0 tickets. Check your query, milestone, label, or permissions.')
  if (list.length && !list.some(t => t?.shipped))
    notes.push(
      'No ticket has a "shipped" date. Name the launch ticket(s) in story.json "release", or ask the person what "out" means here.'
    )
  if (list.length && singleHistory === list.length)
    notes.push('Every ticket has only one history entry, so past days in History will be less exact. Tell the person.')
  if (noText)
    notes.push(
      `${noText} of ${list.length} tickets have empty "text". If proof or blocker quotes live in comments, include comments in "text".`
    )
  return { errors, notes }
}

export function writeTickets(tickets, { collected, messages = [] } = {}) {
  if (!isValidIsoDay(collected)) collected = new Date().toLocaleDateString('sv')
  const { errors, notes } = checkTickets(tickets)
  if (errors.length)
    throw new Error(['Import rejected. tickets.json was not changed.', ...messages, ...errors].join('\n'))
  writeFileSync('tickets.json', JSON.stringify({ collected, tickets }, null, 1))
  console.log(
    [`${tickets.length} ${tickets.length === 1 ? 'ticket' : 'tickets'} -> tickets.json.`, ...messages, ...notes].join(
      '\n'
    )
  )
}
