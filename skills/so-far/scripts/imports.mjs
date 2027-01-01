// Offline exports. Network access belongs in the optional tracker adapters.
import {
  STATES,
  HARD_DROPPED,
  NON_FIX_LABEL_RE,
  NON_FIX_RE,
  PENDING_RELEASE_RE,
  classifyState,
  isValidIsoDay,
  safeUrl,
  stripScope,
  ticketDates
} from './tickets.mjs'

const WRAPPERS = [
  'tickets',
  'issues',
  'items',
  'cards',
  'records',
  'results',
  'data',
  'rows',
  'value',
  'stories',
  'tasks',
  'nodes',
  'edges'
]
const MAP_FIELD_KEYS = new Set([
  'key',
  'title',
  'text',
  'comments',
  'status',
  'resolution',
  'assigned',
  'labels',
  'created',
  'closed',
  'updated',
  'shipped',
  'unreleased',
  'url',
  'parent'
])
export const apiError = x => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return ''
  if (typeof x.error === 'string' && x.error) return x.error
  if (x.error?.message) return x.error.message
  if (Array.isArray(x.errorMessages) && x.errorMessages.length) return x.errorMessages.join('; ')
  if (Array.isArray(x.errors) && x.errors.length)
    return x.errors.map(e => (typeof e === 'string' ? e : (e?.message ?? JSON.stringify(e)))).join('; ')
  if (
    typeof x.message === 'string' &&
    !WRAPPERS.some(k => Array.isArray(x[k])) &&
    !['key', 'title', 'summary', 'name', 'id', 'iid', 'number'].some(k => Object.hasOwn(x, k))
  )
    return x.message
  return ''
}

// Flatten Atlassian Document Format (ADF) JSON objects from Jira Cloud into plain text.
function adfToText(node, depth = 0) {
  if (!node || depth > 64) return ''
  if (typeof node === 'string') return node
  if (typeof node !== 'object') return ''
  if (node.type === 'text') return node.text ?? ''
  if (node.type === 'hardBreak') return '\n'
  if (node.type === 'mention') return node.attrs?.text ?? ''
  if (node.type === 'emoji') return node.attrs?.text ?? node.attrs?.shortName ?? ''
  if (node.type === 'status') return node.attrs?.text ?? ''
  if (node.type === 'date') {
    const raw = node.attrs?.timestamp
    if ((typeof raw !== 'string' && typeof raw !== 'number') || (typeof raw === 'string' && !raw.trim())) return ''
    const ts = Number(raw)
    if (!Number.isFinite(ts)) return ''
    const dt = new Date(ts)
    return Number.isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10)
  }
  if (node.type === 'inlineCard') return node.attrs?.url ?? ''
  const parts = Array.isArray(node.content) ? node.content.map(c => adfToText(c, depth + 1)) : []
  if (['paragraph', 'heading', 'blockquote', 'codeBlock'].includes(node.type)) return parts.join('') + '\n\n'
  if (node.type === 'listItem') return '- ' + parts.join('').trim() + '\n'
  if (node.type === 'bulletList' || node.type === 'orderedList' || node.type === 'table') return parts.join('') + '\n'
  if (node.type === 'tableRow')
    return (
      parts
        .map(p => p.trim())
        .filter(Boolean)
        .join(' | ') + '\n'
    )
  if (node.type === 'tableCell' || node.type === 'tableHeader') return parts.join(' ').replace(/\s+/g, ' ').trim()
  return parts.join('')
}
const toPlain = v =>
  typeof v === 'string'
    ? v
    : typeof v === 'number' && Number.isFinite(v)
      ? String(v)
      : v && typeof v === 'object'
        ? adfToText(v)
            .replace(/\n{3,}/g, '\n\n')
            .trim()
        : ''
const byCreated = (a, b) => {
  const x = a?.created ?? '',
    y = b?.created ?? ''
  return x < y ? -1 : x > y ? 1 : 0
}

// Any Jira works: statusCategory separates the three stages whatever a team calls its statuses.
export function fromJira(raw, site, words = {}) {
  const err = apiError(raw)
  if (err) throw new Error(`Jira export is an API error, not tickets: ${err}`)
  const ownWord = n => (Object.hasOwn(words, n) ? words[n] : undefined)
  const guess = n => ownWord(n) ?? (/^(resolved|closed|done)$/i.test(n) ? 'done' : classifyState(n, words).state)
  const base = safeUrl(site).replace(/\/$/, '')
  const valid = (raw?.issues ?? []).filter(i => i && typeof i === 'object')
  const knownKeys = new Set(valid.map(i => i.key).filter(Boolean))
  const out = valid.map(i => {
    const f = i.fields ?? {},
      st = f.status ?? { name: 'Open' },
      cat = st.statusCategory?.key,
      created = normalizeDay(f.created ?? f.updated) ?? new Date().toLocaleDateString('sv'),
      history = [[created, 'todo']]
    const sorted = [...(i.changelog?.histories ?? [])].filter(h => h && typeof h === 'object').sort(byCreated)
    let lastStatus
    for (const h of sorted)
      for (const x of h.items ?? []) {
        if (x?.field !== 'status') continue
        const date = normalizeDay(h.created)
        if (!date) continue
        lastStatus = x.toString ?? ''
        history.push([date < history.at(-1)[0] ? history.at(-1)[0] : date, guess(lastStatus)])
      }
    const pending = PENDING_RELEASE_RE.test(st.name)
    const stage = guess(st.name)
    const isDropped =
      NON_FIX_RE.test(st.name ?? '') ||
      ((cat === 'done' || (!cat && stage === 'done')) && NON_FIX_RE.test(f.resolution?.name ?? ''))
    const category = cat === 'done' ? 'done' : cat === 'new' ? 'todo' : stage === 'todo' ? 'doing' : stage
    const now = ownWord(st.name) ?? (isDropped ? 'dropped' : stage === 'review' ? stage : category)
    const closed = normalizeDay(f.resolutiondate),
      updated = normalizeDay(f.updated)
    const hasUnreleased = f.fixVersions?.some(v => v && v.released === false && !/^n\/?a$/i.test(v.name ?? ''))
    const releases = (f.fixVersions ?? [])
      .filter(v => v && v.released && v.releaseDate)
      .map(v => normalizeDay(v.releaseDate))
      .filter(Boolean)
      .sort()
    const doneDays = history.filter(([, s]) => s === 'done').map(([d]) => d)
    const latestDone = now === 'done' ? (closed ?? doneDays.at(-1)) : doneDays.at(-1)
    const shipped = hasUnreleased && latestDone ? releases.find(date => date >= latestDone) : releases[0]
    const left = {}
    let into
    // A ticket can leave an epic so that the epic can close. The epic does not show that. The ticket does.
    for (const h of sorted)
      for (const x of h.items ?? [])
        if (x && /^(parent|parent issue|epic link|IssueParentAssociation)$/i.test(x.field)) {
          const d = normalizeDay(h.created)
          if (x.fromString && d) left[x.fromString] = d
          if (x.toString) delete left[x.toString]
          into = /^[A-Z][A-Z0-9_]*-\d+$/.test(x.toString ?? '') ? x.toString : undefined
        }
    const unreleased = pending || (!shipped && hasUnreleased)
    // The epic it is in: a parent, an epic link field, or the last epic it was moved to.
    const cfVals = Object.entries(f)
      .filter(([n, v]) => n.startsWith('customfield_') && typeof v === 'string' && /^[A-Z][A-Z0-9_]*-\d+$/.test(v))
      .map(([, v]) => v)
    const link = f.parent?.key ?? into ?? cfVals.find(v => knownKeys.has(v))
    const desc = toPlain(f.description),
      comments = (f.comment?.comments ?? [])
        .filter(c => c && typeof c === 'object')
        .map(c => toPlain(c.body))
        .filter(Boolean)
    // Only correct a guessed category for the same status. A different status is a transition.
    const at = (now === 'done' || now === 'dropped' ? closed : null) ?? updated ?? created
    if (lastStatus && lastStatus === st.name && at <= history.at(-1)[0]) history.at(-1)[1] = now
    const dates = ticketDates(history, now, { closed, updated, shipped, unreleased })
    return {
      key: i.key,
      url: base ? `${base}/browse/${i.key}` : '',
      title: (f.summary ?? '').trim(),
      text: [desc, ...comments].filter(Boolean).join('\n\n'),
      status: st.name + (f.resolution?.name ? `, ${f.resolution.name}` : ''),
      assigned: !!f.assignee,
      ...dates,
      ...(link && { parent: link }),
      ...(Object.keys(left).length && { left })
    }
  })
  // Work inside an epic often has no version of its own and goes out with the epic.
  const T = Object.create(null)
  for (const t of out) if (t.key) T[t.key] = t
  for (const t of out) {
    const up = Object.hasOwn(T, t.parent) ? T[t.parent] : null
    if (
      t.history.at(-1)[1] === 'done' &&
      !t.shipped &&
      !t.unreleased &&
      up?.shipped &&
      !up.with &&
      t.history.at(-1)[0] <= up.shipped
    ) {
      t.shipped = up.shipped
      t.with = up.key
    }
  }
  return out
}

// Any tracker can feed tickets.json via CSV, JSON, or direct mapping.
export function parseCsv(text) {
  const src = text.replace(/^\uFEFF/, '')
  const firstLine = src.split(/\r?\n/, 1)[0] ?? ''
  const count = sep => {
    let n = 0,
      q = false
    for (const c of firstLine) {
      if (c === '"') q = !q
      else if (!q && c === sep) n++
    }
    return n
  }
  const delim = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0]
  const rows = []
  let row = [],
    cell = '',
    inQ = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQ) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') inQ = false
      else cell += ch
    } else if (ch === '"' && cell === '') inQ = true
    else if (ch === delim) {
      row.push(cell)
      cell = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      cell = ''
      if (row.some(x => x.trim() !== '')) rows.push(row)
      row = []
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    if (row.some(x => x.trim() !== '')) rows.push(row)
  }
  if (rows.length < 2) return []
  const head = rows[0].map(h => h.trim()),
    times = new Map()
  for (const h of head) times.set(h, (times.get(h) ?? 0) + 1)
  // A header that repeats, like Jira's Comment, Labels or Fix Version/s, keeps every value, not only the last.
  return rows.slice(1).map(r => {
    const row = new Map()
    head.forEach((h, i) => {
      const v = (r[i] ?? '').trim()
      if (times.get(h) === 1) row.set(h, v)
      else row.set(h, [...(row.get(h) ?? []), v])
    })
    return Object.fromEntries(
      [...row].map(([h, v]) => {
        if (!Array.isArray(v)) return [h, v]
        const l = v.filter(Boolean)
        return [h, l.length ? l : '']
      })
    )
  })
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
// dmy: the export writes 05/03/2026 for the fifth of March. Without it, a first number above 12 still means a day.
export function normalizeDay(v, { dmy = false } = {}) {
  if (v == null || v === '') return null
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 1e8) return null
    const dt = new Date(v < 1e12 ? v * 1000 : v)
    if (Number.isNaN(dt.getTime())) return null
    const d = dt.toISOString().slice(0, 10)
    return isValidIsoDay(d) ? d : null
  }
  const s = String(v)
    .trim()
    .split(/\s*(?:→|->)\s*/)[0]
    .trim()
  if (!s || /^[+-]?\d{1,8}$/.test(s)) return null
  if (/^\d{9,13}$/.test(s)) return normalizeDay(Number(s))
  const pad = n => String(n).padStart(2, '0'),
    ok = (y, m, d) => {
      const x = `${y}-${pad(m)}-${pad(d)}`
      return isValidIsoDay(x) ? x : null
    }
  let m
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[\sT])/.exec(s))) return ok(m[1], m[2], m[3])
  if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:$|[\sT,])/.exec(s))) return ok(m[3], m[2], m[1])
  if ((m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:$|[\sT,])/.exec(s)))
    return +m[1] > 12 || (dmy && +m[2] <= 12) ? ok(m[3], m[2], m[1]) : ok(m[3], m[1], m[2])
  if ((m = /^(\d{1,2})[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s,-]+(\d{4})(?:$|\s)/i.exec(s)))
    return ok(m[3], MONTHS[m[2].toLowerCase()], m[1])
  if (
    (m =
      /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})(?:$|\s)/i.exec(
        s
      ))
  )
    return ok(m[3], MONTHS[m[1].toLowerCase()], m[2])
  const parsed = Date.parse(/(?:Z|(?<=[\sT])[+-]\d{2}:?\d{2}|GMT|UTC)\s*$/i.test(s) ? s : `${s} UTC`)
  if (Number.isNaN(parsed)) return null
  const d = new Date(parsed).toISOString().slice(0, 10)
  return isValidIsoDay(d) ? d : null
}

function unwrapRecords(input, depth = 0) {
  if (Array.isArray(input))
    return input.map(x =>
      x &&
      typeof x === 'object' &&
      x.node &&
      typeof x.node === 'object' &&
      Object.keys(x).every(k => k === 'node' || k === 'cursor')
        ? x.node
        : x
    )
  if (!input || typeof input !== 'object' || depth > 4) return null
  for (const k of WRAPPERS) if (Array.isArray(input[k])) return unwrapRecords(input[k], depth + 1)
  for (const k of Object.keys(input))
    if (
      input[k] &&
      typeof input[k] === 'object' &&
      !Array.isArray(input[k]) &&
      (WRAPPERS.includes(k) || Object.keys(input).length <= 2)
    ) {
      const inner = unwrapRecords(input[k], depth + 1)
      if (inner) return inner
    }
  if (input.data && (input.data.gid != null || input.data.id != null) && input.id == null && input.key == null)
    return [input.data]
  return null
}

const byPath = (obj, path) => {
  if (typeof path !== 'string' || !path) return undefined
  let cur = obj
  const segs = path.split('.')
  for (let i = 0; i < segs.length;) {
    if (!cur || typeof cur !== 'object') return undefined
    let next = -1
    for (let j = segs.length; j > i; j--) {
      const k = segs.slice(i, j).join('.')
      if (Object.hasOwn(cur, k)) {
        cur = cur[k]
        next = j
        break
      }
    }
    if (next < 0) return undefined
    i = next
  }
  return cur
}
const normKey = k => k.toLowerCase().replace(/[^a-z0-9]+/g, '')
const unwrap = v =>
  v == null
    ? ''
    : typeof v === 'object'
      ? String(v.name ?? v.title ?? v.label ?? v.status ?? v.key ?? v.id ?? '')
      : String(v)
const isAssigned = v =>
  typeof v === 'boolean'
    ? v
    : Array.isArray(v)
      ? v.some(isAssigned)
      : v && typeof v === 'object'
        ? Object.values(v).some(isAssigned)
        : !['', 'false', 'no', '0', 'none', 'unassigned', 'null', '-', 'n/a', 'tbd'].includes(
            String(v ?? '')
              .trim()
              .toLowerCase()
          )

// Explicit paths win, then exact headers, then a single normalized index per row.
function fieldReader(row, fields) {
  const index = Object.create(null)
  for (const [key, value] of Object.entries(row)) index[normKey(key)] = value
  return (field, aliases) => {
    if (Object.hasOwn(fields, field)) return byPath(row, fields[field])
    for (const key of aliases) if (Object.hasOwn(row, key) && row[key] != null && row[key] !== '') return row[key]
    for (const key of aliases) {
      const value = index[normKey(key)]
      if (value != null && value !== '') return value
    }
  }
}

const CREATED = ['created', 'created_at', 'createdAt', 'date_created', 'opened_at'],
  UPDATED = ['updated', 'updated_at', 'updatedAt', 'last_edited', 'date_updated', 'dateLastActivity'],
  CLOSED = ['closed', 'completed'],
  CLOSED_AT = ['closed_at', 'closedAt', 'completed_at', 'completedAt', 'resolved_at', 'date_closed'],
  SHIPPED = ['shipped', 'released_at', 'release_date', 'releaseDate']

export function fromRecords(input, map = {}, meta = null) {
  const cfg = map && typeof map === 'object' && !Array.isArray(map) ? map : {}
  const err = apiError(input)
  if (err) throw new Error(`Input is an API error, not tickets: ${err}`)
  const listsById = Object.create(null)
  if (Array.isArray(input?.lists)) for (const l of input.lists) if (l?.id != null) listsById[l.id] = l.name
  const raw = unwrapRecords(input) ?? (input && typeof input === 'object' && Object.keys(input).length ? [input] : [])
  const fields = cfg.fields && typeof cfg.fields === 'object' ? cfg.fields : {},
    words = cfg.states ?? cfg.words ?? {},
    today = isValidIsoDay(cfg.collected) ? cfg.collected : new Date().toLocaleDateString('sv')
  if (
    typeof fields.key === 'string' &&
    (fields.key === fields.title ||
      ['title', 'summary', 'name', 'subject', 'taskname'].includes(normKey(fields.key.split('.').at(-1))))
  ) {
    throw new Error('A title is not a stable ticket ID. Stop and request an export with IDs.')
  }
  const unknownFields = Object.keys(fields).filter(k => !MAP_FIELD_KEYS.has(k))
  const unknownStatuses = new Set()
  // Tickets that say in their text that they are not out yet. Only a reader can see that, so the map can name them.
  const held = new Set(Array.isArray(cfg.unreleased) ? cfg.unreleased.map(String) : [])
  const rows = raw.filter(r => r && typeof r === 'object' && Object.keys(r).length > 0 && !r.pull_request)
  // One export writes every date the same way. A first number above 12 somewhere, and a second one above 12 nowhere,
  // means day/month/year throughout, so that 05/03/2026 is March like 15/03/2026 beside it.
  const slashed = rows
    .flatMap(r => {
      const pick = fieldReader(r, fields)
      return [
        pick('created', CREATED),
        pick('updated', UPDATED),
        pick('closed', CLOSED),
        pick('closed', CLOSED_AT),
        pick('shipped', SHIPPED),
        ...(Array.isArray(r.history) ? r.history.map(e => (Array.isArray(e) ? e[0] : undefined)) : [])
      ].flat()
    })
    .map(v => (typeof v === 'string' ? /^\s*(\d{1,2})[/-](\d{1,2})[/-]\d{4}(?:$|[\sT,])/.exec(v) : null))
    .filter(Boolean)
  const dmy = slashed.some(m => +m[1] > 12) && !slashed.some(m => +m[2] > 12)
  // A repeated CSV column gives a list of strings. One value is read from its first, a day from its earliest.
  const strings = v => Array.isArray(v) && v.every(x => typeof x === 'string'),
    one = v => (strings(v) ? v.find(Boolean) : v),
    dayOf = v =>
      strings(v)
        ? (v
            .map(x => normalizeDay(x, { dmy }))
            .filter(Boolean)
            .sort()[0] ?? null)
        : normalizeDay(v, { dmy })
  const out = rows.map(r => {
    const pick = fieldReader(r, fields)
    const id = one(
      pick('key', ['key', 'issue_key', 'ticket_id', 'identifier', 'iid', 'number', 'idShort', 'code', 'gid', 'id'])
    )
    const key = String(id && typeof id === 'object' ? (id.key ?? id.id ?? '') : (id ?? '')).trim()
    const title = toPlain(one(pick('title', ['title', 'summary', 'name', 'task_name', 'subject', 'task'])) ?? '').trim()
    const rawText = pick('text', ['text', 'description', 'body', 'notes', 'content', 'desc', 'task_content'])
    const desc = Array.isArray(rawText)
      ? rawText
          .map(toPlain)
          .map(x => x.trim())
          .filter(Boolean)
          .join('\n\n')
      : toPlain(rawText ?? '')
    const rawComments = pick('comments', ['comments', 'comment'])
    const comments = Array.isArray(rawComments)
      ? rawComments.map(c => (typeof c === 'string' ? c : toPlain(c?.body ?? c?.text ?? ''))).filter(Boolean)
      : typeof rawComments === 'string' && rawComments.trim()
        ? [rawComments.trim()]
        : []
    const rawLabels = pick('labels', ['labels', 'tags'])
    const labels = Array.isArray(rawLabels)
      ? rawLabels
          .flatMap(v => (typeof v === 'string' ? v.split(/[;,]/) : [unwrap(v)]))
          .map(x => x.trim())
          .filter(Boolean)
      : typeof rawLabels === 'string' && rawLabels.trim()
        ? rawLabels
            .split(/[;,]/)
            .map(x => x.trim())
            .filter(Boolean)
        : []
    const listName = r.idList != null && Object.hasOwn(listsById, r.idList) ? listsById[r.idList] : undefined
    const closed = one(pick('closed', CLOSED))
    const flag = String(closed ?? '')
      .trim()
      .toLowerCase()
    const current = unwrap(one(pick('status', ['status', 'state', 'stage', 'column', 'list'])) ?? listName).trim()
    const closedAt = dayOf(closed) ?? dayOf(pick('closed', CLOSED_AT))
    const statusRaw =
      current || (/^(true|yes|1)$/.test(flag) || (!/^(false|no|0)$/.test(flag) && closedAt) ? 'done' : 'todo')
    const resRaw = unwrap(one(pick('resolution', ['resolution', 'state_reason', 'outcome'])) ?? '').trim()
    let { state: now, matched } = classifyState(statusRaw, words, resRaw)
    if (!matched && statusRaw) unknownStatuses.add(statusRaw)
    if (listName && r.closed === true && !['done', 'dropped'].includes(now)) now = 'dropped'
    if (
      now === 'done' &&
      labels.some(l => {
        const s = stripScope(l)
        return resRaw.toLowerCase() === 'completed' ? HARD_DROPPED.test(s) : NON_FIX_LABEL_RE.test(s)
      })
    )
      now = 'dropped'
    if (now === 'todo' && labels.length) {
      const stages = labels.map(l => classifyState(stripScope(l), words).state)
      if (stages.includes('review')) now = 'review'
      else if (stages.includes('doing')) now = 'doing'
    }
    const created = dayOf(pick('created', CREATED))
    const updated = dayOf(pick('updated', UPDATED))
    const startDay = created ?? updated ?? closedAt ?? today
    let history
    if (
      Array.isArray(r.history) &&
      r.history.length &&
      r.history.every(e => Array.isArray(e) && dayOf(e[0]) && STATES.includes(e[1]))
    ) {
      history = r.history.map(([d, st]) => [dayOf(d), st]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      if (!current && !flag) now = history.at(-1)[1]
    } else {
      const changed = (now === 'done' || now === 'dropped' ? closedAt : null) ?? updated
      history = [[startDay, changed && changed > startDay ? 'todo' : now]]
    }
    const url = safeUrl(
      String(one(pick('url', ['url', 'html_url', 'web_url', 'link', 'shortUrl'])) ?? '').trim() ||
        (key && cfg.urlPrefix ? `${cfg.urlPrefix}${key}` : '')
    )
    const parent = unwrap(one(pick('parent', ['parent', 'parent_id', 'parent_key', 'epic', 'epic_key'])) ?? '').trim()
    const pending =
      held.has(key) ||
      String(one(pick('unreleased', ['unreleased'])))
        .trim()
        .toLowerCase() === 'true' ||
      PENDING_RELEASE_RE.test(statusRaw)
    const shipped = dayOf(pick('shipped', SHIPPED))
    const unreleased = pending || (!shipped && ['open', 'active'].includes(r.milestone?.state))
    const dates = ticketDates(history, now, { closed: closedAt, updated, shipped, unreleased, collected: today })
    return {
      key,
      url,
      title,
      text: [desc, ...comments].filter(Boolean).join('\n\n'),
      status: resRaw ? `${statusRaw}, ${resRaw}` : statusRaw,
      assigned: isAssigned(pick('assigned', ['assigned', 'assignee', 'assignees', 'owner', 'idMembers'])),
      ...(labels.length && { labels }),
      ...dates,
      ...(parent && { parent })
    }
  })
  const missing = [...held].filter(k => !out.some(t => t.key === k))
  if (missing.length)
    throw new Error(`map "unreleased" names tickets that are not in the export: ${missing.join(', ')}.`)
  if (meta) {
    meta.unknownStatuses = [...unknownStatuses]
    meta.unknownFields = unknownFields
  }
  return out
}

export function importMessages({ unknownStatuses, unknownFields }) {
  const messages = []
  if (unknownFields.length)
    messages.push(
      `Warning: ignored unknown map.fields keys: ${unknownFields.map(x => `"${x}"`).join(', ')}. Supported keys: ${[...MAP_FIELD_KEYS].join(', ')}.`
    )
  if (unknownStatuses.length)
    messages.push(
      `Warning: unrecognized statuses mapped to "todo": ${unknownStatuses.map(x => `"${x}"`).join(', ')}. Map them in map.json "states" or ask the person.`
    )
  return messages
}
