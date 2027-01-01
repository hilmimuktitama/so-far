import { isValidIsoDay } from './tickets.mjs'
import { over, progress, stateOn } from './progress.mjs'

// The one-screen summary in text, computed in code so the AI never guesses which sentences are bold or what changed.
export function brief(story, list, day, before) {
  const stop = x => (/[.!?…]$/.test(x) ? x : x + '.'),
    uniq = l => [...new Set(l)]
  const snap = (S, L, d) => {
    const T = Object.create(null)
    for (const t of L) if (t?.key) T[t.key] = t
    const rel = (S.release ?? []).filter(k => Object.hasOwn(T, k))
    const live = k => Object.hasOwn(T, k) && stateOn(T[k], d) && !over(T[k], d)
    const safeReason = r => ({
      ...r,
      makes: (r.makes ?? []).filter(k => Object.hasOwn(T, k)),
      groundwork: (r.groundwork ?? []).filter(k => Object.hasOwn(T, k)),
      breaks: (r.breaks ?? []).filter(k => Object.hasOwn(T, k)),
      trouble: (r.trouble ?? []).filter(k => Object.hasOwn(T, k))
    })
    const sentences = S.sentences.map(s => {
      if (s.scene) return { text: stop(s.text), scene: true, level: 0, reasons: [] }
      const reasons = s.because.map(r => {
        const sr = safeReason(r),
          p = progress(sr, T, rel, d),
          riskMap = new Map(r.risk ?? [])
        const stuck = uniq((r.stuck ?? []).filter(([k]) => live(k)).map(([, name]) => name))
        const broke = uniq((r.breaks ?? []).filter(live).map(k => riskMap.get(k) ?? (T[k].title || k)))
        const risk = uniq(
          (r.risk ?? [])
            .filter(([k]) => r.trouble?.includes(k) && !r.breaks?.includes(k) && live(k))
            .map(([, name]) => name)
        )
        const gap = r.missing || p.word === 'no ticket yet' ? (r.gap ?? r.text) : null
        // Built with a known release date that has not come yet.
        const later = sr.makes.map(k => T[k].shipped).filter(x => x > d)
        return { text: r.text, ...p, stuck, broke, risk, gap, out: p.level === 3 ? later.sort().at(-1) : undefined }
      })
      const level = Math.min(...reasons.map(r => r.level))
      // Until a promise holds, say so in words. A bold weight can get lost on the way to a reader, and words do not.
      return { text: stop(s.text), scene: false, level, reasons, says: stop(level < 4 ? (s.yet ?? s.text) : s.text) }
    })
    const real = sentences.filter(s => !s.scene),
      reasons = real.flatMap(s => s.reasons)
    return {
      day: d,
      sentences,
      paragraph: sentences.map(s => (s.scene ? `*${s.text}*` : s.level === 4 ? `**${s.text}**` : s.says)).join(' '),
      usable: real.filter(s => s.level === 4).length,
      total: real.length,
      gone: (S.gone ?? []).map(g => ({ text: g.text, why: g.why })),
      attention: {
        stopped: uniq(reasons.flatMap(r => [...r.broke, ...r.stuck])),
        risk: uniq(reasons.flatMap(r => r.risk)),
        gaps: uniq(reasons.map(r => r.gap).filter(Boolean))
      }
    }
  }
  const now = snap(story, list, day)
  if (!before) return now
  const prev = snap(before.story, before.list ?? list, before.day ?? day)
  const prevByText = new Map(prev.sentences.filter(s => !s.scene).map(s => [s.text, s]))
  const prevByOld = new Map()
  for (const s of story.sentences)
    for (const w of s.was ?? [])
      if (prevByText.has(stop(w.text))) prevByOld.set(stop(s.text), prevByText.get(stop(w.text)))
  const becameUsable = [],
    lostUsable = [],
    newlyAvailableParts = []
  const previousReasons = new Map(prev.sentences.flatMap(s => s.reasons.map(r => [r.text, r.level])))
  for (const s of now.sentences) {
    if (s.scene) continue
    // A release can leave a combined promise plain. Compare the reasons independently.
    if (s.level < 4)
      for (const r of s.reasons) {
        if (r.level === 4 && previousReasons.get(r.text) !== 4) newlyAvailableParts.push(stop(r.text))
      }
    const old = prevByText.get(s.text) ?? prevByOld.get(s.text)
    if (!old) {
      if (s.level === 4) becameUsable.push(s.text)
      continue
    }
    if (old.level < 4 && s.level === 4) becameUsable.push(s.text)
    if (old.level === 4 && s.level < 4) {
      const why = s.reasons
        .filter(r => r.level < 4)
        .flatMap(r => {
          const named = [...r.broke, ...r.stuck, ...(r.gap ? [`nobody is on ${r.gap}`] : [])]
          return named.length ? named : [r.word]
        })
      lostUsable.push({ text: s.text, why: uniq(why) })
    }
  }
  const diff = (a, b) => a.filter(x => !b.includes(x))
  return {
    ...now,
    changes: {
      from: prev.day,
      to: now.day,
      becameUsable,
      newlyAvailableParts: uniq(newlyAvailableParts),
      lostUsable,
      newStopped: diff(now.attention.stopped, prev.attention.stopped),
      clearedStopped: diff(prev.attention.stopped, now.attention.stopped),
      newRisk: diff(now.attention.risk, prev.attention.risk),
      clearedRisk: diff(prev.attention.risk, now.attention.risk),
      newGone: now.gone.filter(g => !prev.gone.some(p => p.text === g.text)),
      newGaps: diff(now.attention.gaps, prev.attention.gaps),
      clearedGaps: diff(prev.attention.gaps, now.attention.gaps)
    }
  }
}

export function formatBrief(b) {
  const sayDay = d =>
    isValidIsoDay(d)
      ? new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        })
      : String(d ?? '')
  const built = b.sentences?.some(s => !s.scene && s.level === 3)
  const partial = (b.sentences ?? [])
    .filter(s => s.level < 4)
    .flatMap(s => (s.reasons ?? []).filter(r => r.level === 4))
  // Built, and every built part has a day it is planned to come out on.
  const builtReasons = (b.sentences ?? []).filter(s => !s.scene).flatMap(s => (s.reasons ?? []).filter(r => r.level === 3))
  const allPlanned = builtReasons.length > 0 && builtReasons.every(r => r.out)
  const keyLine =
    partial.length && !b.usable
      ? 'Some parts are available. The full promise is still open.'
      : b.usable && b.usable === b.total
        ? 'All features are available.'
        : b.usable
          ? `Bold shows what’s available.${partial.length ? ' Some other parts are available too.' : ''}`
          : built
            ? allPlanned
              ? 'Some features are built, but none are out yet.'
              : 'Some features are built. Release is unconfirmed.'
            : 'No features are available yet.'
  const date = b.day ? `As of ${sayDay(b.day)}. ` : ''
  const lines = ['AI can make mistakes.', '', b.paragraph, '', `*${date}${keyLine}*`]
  const { stopped, risk, gaps } = b.attention
  const note = (label, items) => {
    if (!items.length) return
    const text = items.join('; ')
    lines.push(`${label} — ${text}${/[.!?…]$/.test(text) ? '' : '.'}`)
  }
  // One blank line before the notes, whichever of them there are.
  const notesFrom = lines.length
  const attention = (label, items, added = []) => {
    note(
      label,
      items.filter(item => !added.includes(item))
    )
    note('New ' + label.toLowerCase(), added)
  }
  attention('Blocker', stopped, b.changes?.newStopped)
  attention('Risk', risk, b.changes?.newRisk)
  attention('Missing work', gaps, b.changes?.newGaps)
  if (!b.changes) {
    const unique = l => [...new Set(l.map(r => r.text))],
      // What is light for a reason that nothing above names. Without this line a reader cannot tell why.
      quiet = (b.sentences ?? [])
        .flatMap(s => s.reasons ?? [])
        .filter(r => r.level < 4 && !r.stuck?.length && !r.broke?.length && !r.gap)
    note('Available now', unique(partial))
    const planned = r => ({ text: `${r.text} (planned for ${sayDay(r.out)})` })
    if (b.usable || partial.length) {
      note('Built, not out yet', unique(quiet.filter(r => r.level === 3).map(r => (r.out ? planned(r) : r))))
      note('Not available yet', unique(quiet.filter(r => r.level < 3)))
    } else
      // Nothing is out yet, but a known day to come out is news. Built work with no day is said by the line above.
      note('Built, not out yet', unique(quiet.filter(r => r.level === 3 && r.out).map(planned)))
  }
  // A promise the design still makes must not vanish without a word. After a refresh, only a new one is news.
  const bare = x => x.trim().replace(/[.!…]+$/, '')
  note(
    'Given up',
    (b.changes?.newGone ?? b.gone ?? []).map(g => `${bare(g.text)} (${bare(g.why)})`)
  )
  if (lines.length > notesFrom) lines.splice(notesFrom, 0, '')
  if (b.changes) {
    const c = b.changes
    lines.push('')
    for (const s of c.becameUsable) lines.push(`Now available — ${s}`)
    note('Now available', c.newlyAvailableParts ?? [])
    for (const { text, why } of c.lostUsable) {
      const reasons = why.filter(x => !stopped.includes(x))
      lines.push(`No longer confirmed — ${text}${reasons.length ? ` (${reasons.join('; ')})` : ''}`)
    }
    note('Unblocked', c.clearedStopped)
    note('Risks cleared', c.clearedRisk)
    note('Now covered', c.clearedGaps)
    if (!Object.values(c).some(value => Array.isArray(value) && value.length))
      lines.push('No change in availability, blockers, risks or gaps.')
  }
  return lines.join('\n').trimEnd()
}
