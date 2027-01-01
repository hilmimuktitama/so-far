// What the paragraph page needs to know on each day, worked out before the page is built.
import { safeUrl } from './tickets.mjs'
import { closed, over, progress, sentence, stateOn } from './progress.mjs'
import { groupBy } from './util.mjs'

export function data(S, L, today) {
  const T = Object.create(null)
  for (const t of L) if (t?.key) T[t.key] = t
  const every = [...new Set(L.flatMap(t => [...t.history.map(h => h[0]), t.shipped]))]
    .filter(d => d && (!today || d <= today))
    .sort()
  const asOf = today || every.at(-1) || new Date().toLocaleDateString('sv')
  const shut = closed(S, T, asOf),
    P = (r, d) => progress(r, T, S.release ?? [], d),
    uniq = l => [...new Set(l)]
  const since = (r, d) => {
    let at = null
    for (const x of every)
      if (x <= d) {
        if (P(r, x).level < 4) at = null
        else at ??= x
      }
    return at
  }
  // gap: the agent found that nobody is on it, or no ticket existed yet on that day.
  // tone: "stop" when something blocks it or breaks it, "care" when something could go wrong. Worked out here from open tickets, never stated by the agent.
  const reason = (r, d) => {
    const { level, word, trouble, broken } = P(r, d),
      live = k => Object.hasOwn(T, k) && stateOn(T[k], d) && !over(T[k], d),
      riskMap = new Map(r.risk ?? [])
    const stuck = uniq((r.stuck ?? []).filter(([k]) => live(k)).map(([, name]) => name)),
      broke = uniq((r.breaks ?? []).filter(live).map(k => riskMap.get(k) ?? (T[k].title || k))),
      risk = uniq(
        (r.risk ?? [])
          .filter(([k]) => r.trouble?.includes(k) && !r.breaks?.includes(k) && live(k))
          .map(([, name]) => name)
      )
    const named = new Set([...(r.breaks ?? []), ...(r.risk ?? []).map(([k]) => k)].filter(live))
    const other = (r.trouble ?? []).filter(k => live(k) && !named.has(k)).length
    return {
      level,
      word,
      stuck,
      broke,
      risk,
      other,
      tone: stuck.length || broke.length ? 'stop' : risk.length ? 'care' : '',
      ...(level === 4 && { since: since(r, d) }),
      gap: r.missing || word === 'no ticket yet' ? (r.gap ?? r.text) : null,
      known: !!(trouble || broken || (r.limit && level === 4))
    }
  }
  const look = d =>
    S.sentences.map(s =>
      s.scene ? { scene: true } : { level: sentence(s, T, S.release ?? [], d), r: s.because.map(r => reason(r, d)) }
    )
  const days = [
    ...new Set([
      every[0],
      ...every.filter((d, i) => i && JSON.stringify(look(d)) !== JSON.stringify(look(every[i - 1]))),
      shut,
      asOf
    ])
  ]
    .filter(Boolean)
    .sort()
  const link = k => ({
    k,
    t: T[k].title,
    u: safeUrl(T[k].url),
    history: T[k].history,
    shipped: T[k].shipped,
    unreleased: T[k].unreleased
  })
  // How much is finished underneath. Not part of what decides the days, or every closed ticket would become one.
  const count = d =>
    S.sentences.map(s =>
      (s.because ?? []).map(r => {
        const { done, of } = P(r, d)
        return { done, of }
      })
    )
  return {
    title: S.title,
    shut,
    frames: days.map(d => {
      const n = count(d)
      return { d, s: look(d).map((s, i) => (s.scene ? s : { ...s, r: s.r.map((r, j) => ({ ...r, ...n[i][j] })) })) }
    }),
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
