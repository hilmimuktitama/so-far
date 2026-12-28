import { NON_FIX_LABEL_RE, stripScope } from './tickets.mjs'
import { stateOn } from './progress.mjs'

export const lastDayOn = (t, day) => {
  let at = null
  for (const h of Array.isArray(t?.history) ? t.history : []) if (Array.isArray(h) && h[0] && h[0] <= day) at = h[0]
  return at
}

// Compact factual digest of tickets.json so an AI can scan large exports without missing unassigned, blocked, or post-ship tickets.
export function inspectTickets(list, day) {
  if (!Array.isArray(list)) return 'No tickets.'
  const valid = list.filter(t => t && typeof t === 'object'),
    asOf = day ?? new Date().toLocaleDateString('sv')
  const stateOf = t => (Array.isArray(t.history) && t.history.length ? stateOn(t, asOf) : 'todo')
  const open = [],
    done = [],
    dropped = [],
    unassigned = [],
    blocked = [],
    postShip = [],
    waiDone = []
  const dates = valid
    .flatMap(t => (Array.isArray(t.history) ? t.history : []).map(h => h?.[0]))
    .filter(d => d && d <= asOf)
    .sort()
  for (const t of valid) {
    const st = stateOf(t)
    if (st === null) continue
    if (st === 'done') {
      done.push(t)
      const refDay = (t.shipped && t.shipped <= asOf ? t.shipped : null) ?? lastDayOn(t, asOf)
      if (t.updated && refDay && t.updated > refDay && t.updated <= asOf) postShip.push(t)
      if (Array.isArray(t.labels) && t.labels.some(l => NON_FIX_LABEL_RE.test(stripScope(l)))) waiDone.push(t)
    } else if (st === 'dropped') dropped.push(t)
    else {
      open.push(t)
      if (!t.assigned) unassigned.push(t)
      if (
        /\bblocked\b/i.test(t.status ?? '') ||
        (Array.isArray(t.labels) && t.labels.some(l => /\bblocked\b/i.test(String(l))))
      )
        blocked.push(t)
    }
  }
  const shippedCount = done.filter(t => t.shipped && t.shipped <= asOf).length
  const lines = [
    `Tickets: ${open.length + done.length + dropped.length} total (${open.length} open, ${done.length} done [${shippedCount} shipped], ${dropped.length} dropped). Dates: ${dates[0] ?? '?'} .. ${dates.at(-1) ?? '?'}. As of: ${asOf}.`
  ]
  if (unassigned.length) lines.push(`Unassigned open (${unassigned.length}): ${unassigned.map(t => t.key).join(', ')}`)
  if (blocked.length)
    lines.push(`Blocked open (${blocked.length}): ${blocked.map(t => `${t.key} (${t.status})`).join(', ')}`)
  if (postShip.length)
    lines.push(
      `Updated after closed/shipped date (${postShip.length}):\n` +
        postShip
          .map(
            t =>
              `  - ${t.key} (${t.shipped && t.shipped <= asOf ? `shipped ${t.shipped}` : `closed ${lastDayOn(t, asOf)}`}, updated ${t.updated}) ${t.title}`
          )
          .join('\n')
    )
  if (waiDone.length)
    lines.push(
      `Done with non-fix label (${waiDone.length}): ${waiDone.map(t => `${t.key} (${t.labels.join(', ')})`).join('; ')}`
    )
  const fmt = (heading, arr) => {
    if (!arr.length) return
    lines.push('', `## ${heading} (${arr.length})`)
    for (const t of arr) {
      const tags = [
        stateOf(t),
        t.assigned ? 'assigned' : 'unassigned',
        ...(t.shipped && t.shipped <= asOf
          ? [`shipped:${t.shipped}`]
          : t.shipped
            ? [`planned:${t.shipped}`]
            : t.unreleased
              ? ['unreleased']
              : []),
        ...(t.labels?.length ? [t.labels.join(',')] : [])
      ]
      const clean = String(t.text ?? '')
          .replace(/```[\s\S]*?```/g, ' [code] ')
          .replace(/\s+/g, ' ')
          .trim(),
        snip = clean.slice(0, 160)
      lines.push(
        `- ${t.key} [${tags.join(' | ')}] ${t.title}${snip ? ` — ${snip}${clean.length > 160 ? '…' : ''}` : ''}`
      )
    }
  }
  fmt('Open', open)
  fmt('Done', done)
  fmt('Dropped', dropped)
  return lines.join('\n')
}
