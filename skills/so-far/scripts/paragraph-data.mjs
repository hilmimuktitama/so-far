// What the paragraph page needs to know on each day, worked out before the page is built.
import { safeUrl } from './tickets.mjs'
import { attention, closed, over, progress } from './progress.mjs'
import { groupBy } from './util.mjs'

export function data(S, L, today) {
  const T = Object.create(null)
  for (const t of L) if (t?.key) T[t.key] = t
  const every = [...new Set(L.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))]
    .filter(d => d && (!today || d <= today))
    .sort()
  const asOf = today || every.at(-1) || new Date().toLocaleDateString('sv')
  const shut = closed(S, T, asOf),
    since = new Map(),
    uniq = l => [...new Set(l)]
  // gap: the agent found that nobody is on it, or no ticket existed yet on that day.
  // tone: "stop" when something blocks it or breaks it, "care" when something could go wrong. Worked out here from open tickets, never stated by the agent.
  const reason = (r, d) => {
    const { level, word, trouble, broken, done, of } = progress(r, T, S.release ?? [], d),
      { stuck, broke, risk, gap } = attention(r, T, d, word)
    if (level < 4) since.delete(r)
    else if (!since.has(r)) since.set(r, d)
    const live = k => Object.hasOwn(T, k) && !over(T[k], d)
    const named = new Set([...(r.breaks ?? []), ...(r.risk ?? []).map(([k]) => k)])
    const other = (r.trouble ?? []).filter(k => live(k) && !named.has(k)).length
    return {
      level,
      word,
      stuck,
      broke,
      risk,
      other,
      tone: stuck.length || broke.length ? 'stop' : risk.length ? 'care' : '',
      ...(level === 4 && { since: since.get(r) }),
      gap,
      known: !!(trouble || broken || (r.limit && level === 4)),
      done,
      of
    }
  }
  const frames = []
  let previous
  // The closure date is already in the ticket history.
  if (every.at(-1) !== asOf) every.push(asOf)
  for (const d of every) {
    const s = S.sentences.map(sentence => {
      if (sentence.scene) return { scene: true }
      const r = sentence.because.map(r => reason(r, d))
      return { level: Math.min(...r.map(reason => reason.level)), r }
    })
    // Counts belong on retained days, but a count change alone does not create a frame.
    const look = JSON.stringify(s, (key, value) => (key === 'done' || key === 'of' ? undefined : value))
    if (look !== previous || d === shut || d === asOf) frames.push({ d, s })
    previous = look
  }
  const link = k => ({
    k,
    t: T[k].title,
    u: safeUrl(T[k].url),
    history: T[k].history,
    shipped: T[k].shipped,
    unreleased: T[k].unreleased
  })
  return {
    title: S.title,
    shut,
    frames,
    s: S.sentences.map(s => ({
      t: s.text,
      yet: s.yet,
      was: s.was ?? [],
      r: (s.because ?? []).map(r => {
        const shown = new Set([...(r.makes ?? []), ...(r.groundwork ?? []), ...(r.breaks ?? []), ...(r.trouble ?? [])]),
          // What it waits on, when no other list names that ticket.
          stuckTickets = uniq((r.stuck ?? []).map(([k]) => k)).filter(k => Object.hasOwn(T, k) && !shown.has(k)),
          // A quote can come from any ticket. Its day and link come with it, and nothing more.
          quoteTickets = uniq((r.quotes ?? []).map(([k]) => k))
            .filter(k => Object.hasOwn(T, k) && !shown.has(k) && !stuckTickets.includes(k))
            .map(k => ({ k, u: safeUrl(T[k].url), history: T[k].history }))
        return {
          t: r.text,
          more: r.more,
          counts: r.counts,
          limit: r.limit,
          quotes: r.quotes ?? [],
          makes: (r.makes ?? []).map(link),
          ground: (r.groundwork ?? []).map(link),
          problems: [...(r.breaks ?? []), ...(r.trouble ?? [])].map(k => ({
            ...link(k),
            risk: r.risk?.find(([x]) => x === k)?.[1]
          })),
          stuckTickets: stuckTickets.map(link),
          quoteTickets
        }
      })
    })),
    gone: S.gone ?? [],
    aside: Object.entries(groupBy(Object.entries(S.aside ?? {}), ([, why]) => why)).map(([why, l]) => ({
      why,
      l: l.map(([k]) => link(k))
    }))
  }
}
