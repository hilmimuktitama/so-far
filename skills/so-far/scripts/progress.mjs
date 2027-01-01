// How true each sentence is, on any day. Worked out from tickets.json and story.json, with no AI involved.
// These functions are also copied into the page as text, so they may use only each other and LEVELS.
export const LEVELS = ['not started', 'groundwork', 'being built', 'built', 'usable']

export function stateOn(t, day) {
  let s = null
  for (const [d, to] of t.history) if (d <= day) s = to
  return s
}
// A problem is over when its fix is out, not when its ticket is closed.
export function over(t, day) {
  const s = stateOn(t, day)
  return s === null || s === 'dropped' || (s === 'done' && !t.unreleased && !(t.shipped > day))
}
export function attention(r, T, day, word) {
  const uniq = l => [...new Set(l)],
    live = k => Object.hasOwn(T, k) && !over(T[k], day),
    riskMap = new Map(r.risk ?? [])
  const stuck = uniq((r.stuck ?? []).filter(([k]) => live(k)).map(([, name]) => name)),
    broke = uniq((r.breaks ?? []).filter(live).map(k => riskMap.get(k) ?? (T[k].title || k))),
    risk = uniq(
      (r.risk ?? [])
        .filter(([k]) => r.trouble?.includes(k) && !r.breaks?.includes(k) && live(k))
        .map(([, name]) => name)
    )
  const gap = r.missing || word === 'no ticket yet' ? (r.gap ?? r.text) : null
  return { stuck, broke, risk, gap }
}
export function progress(r, tickets, release, day) {
  const st = k => stateOn(tickets[k], day),
    known = l => (l || []).filter(k => st(k) !== null)
  const makes = known(r.makes).filter(k => st(k) !== 'dropped'),
    ground = known(r.groundwork).filter(k => st(k) !== 'dropped')
  const moved = k => st(k) !== 'todo',
    done = k => st(k) === 'done'
  // The day a ticket last became done, on or before this day.
  const doneOn = k => {
    let at = '',
      was = null
    for (const [d, to] of tickets[k].history) {
      if (d > day) break
      if (to === 'done' && was !== 'done') at = d
      was = to
    }
    return at
  }
  // A ticket that does not exist yet, or was given up, leaves part of the promise unbuilt.
  const whole = makes.length === (r.makes || []).length
  let level = ground.some(moved) ? 1 : 0
  if (makes.some(moved)) level = 2
  // Something the agent found missing keeps a sentence from ever counting as built.
  if (makes.length && makes.every(done) && !r.missing) level = whole ? 3 : 2
  // A designated launch can supply a missing date, but never override a known release constraint.
  // Work finished after the launch did not go out with it.
  if (level === 3 && release.every(k => done(k) && over(tickets[k], day))) {
    let launch = ''
    for (const k of release) {
      const d = tickets[k].shipped || doneOn(k)
      if (d > launch) launch = d
    }
    if (
      makes.every(
        k => over(tickets[k], day) && (tickets[k].shipped || (release.length && doneOn(k) && doneOn(k) <= launch))
      )
    )
      level = 4
  }
  // A problem that stops the promise from holding takes the bold away. Any other problem is only shown.
  const open = l => known(l).filter(k => !over(tickets[k], day)).length,
    broken = open(r.breaks)
  let word = LEVELS[level]
  if (broken && level > 2) {
    level = 2
    word = 'broken'
  }
  if (!level && r.makes?.length) {
    if (!known(r.makes).length) word = 'no ticket yet'
    else if (!makes.length) word = 'dropped'
  }
  return {
    level,
    word,
    done: [...makes, ...ground].filter(done).length,
    of: makes.length + ground.length,
    broken,
    trouble: open(r.trouble)
  }
}
// A sentence that only sets the scene promises nothing, so it has no progress.
export const sentence = (s, tickets, release, day) =>
  s.scene ? 0 : Math.min(...s.because.map(r => progress(r, tickets, release, day).level))
// Every day on which a sentence became true, or stopped being true.
export function moments(story, tickets, until) {
  const days = [...new Set(Object.values(tickets).flatMap(t => [...t.history.map(h => h[0]), t.shipped]))]
      .filter(d => d && d <= until)
      .sort(),
    out = [],
    was = story.sentences.map(() => 0)
  for (const d of days)
    story.sentences.forEach((s, i) => {
      const l = sentence(s, tickets, story.release || [], d)
      if (l !== was[i] && Math.max(l, was[i]) >= 3) out.push([d, i, was[i], l])
      was[i] = l
    })
  return out
}
export function closed(story, tickets, day) {
  const t = tickets[story.closes]
  if (!t || stateOn(t, day) !== 'done') return null
  return t.history.filter(h => h[0] <= day).findLast((h, i, a) => h[1] === 'done' && a[i - 1]?.[1] !== 'done')[0]
}
export function reopened(t, day) {
  const h = t.history.filter(x => x[0] <= day)
  return h.length > 1 && h.at(-1)[1] !== 'done' && h.at(-1)[1] !== 'dropped' && h.some(x => x[1] === 'done')
}
