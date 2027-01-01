// Reads the files of one story folder: the tickets, the story and the design document.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { check } from './check.mjs'
import { collectedError } from './tickets.mjs'

// A design document as plain text that keeps its headings. Takes a web page, or a wiki's JSON answer.
export function toDesign(raw) {
  let b = raw
  try {
    const j = JSON.parse(raw),
      p = j.results?.[0] ?? j
    b = (p.body.storage ?? p.body.view).value
  } catch {}
  const cp = n => (n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '')
  const plain = s =>
    s
      .replace(/<[^>]+>/g, ' ')
      .replace(/&#(\d+);/g, (_, n) => cp(+n))
      .replace(/&#x([\da-f]+);/gi, (_, n) => cp(parseInt(n, 16)))
      .replace(
        /&(nbsp|lt|gt|quot|apos|rsquo|lsquo|ldquo|rdquo|ndash|mdash|hellip);/g,
        (_, n) =>
          ({
            nbsp: ' ',
            lt: '<',
            gt: '>',
            quot: '"',
            apos: "'",
            rsquo: '’',
            lsquo: '‘',
            ldquo: '“',
            rdquo: '”',
            ndash: '–',
            mdash: '—',
            hellip: '…'
          })[n]
      )
      .replace(/&amp;/g, '&')
  b = b
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, x) =>
      x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    )
  b = b
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, x) => {
      const t = plain(x).replace(/\s+/g, ' ').trim()
      return t ? `\n\n${'\u0001'.repeat(+n)} ${t}\n\n` : '\n'
    })
    .replace(/<\/(p|li|tr|div|pre|ac:[\w-]+)>|<br\s*\/?>/gi, '\n')
  return (
    plain(b)
      .replace(/^[ \t\u00a0]*#/gm, '\\#')
      .replace(/\u0001/g, '#')
      .replace(/[ \t\u00a0]+/g, ' ')
      .replace(/ *\n */g, m => '\n'.repeat(Math.min(2, m.split('\n').length - 1)))
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  )
}
export function headingsOf(md) {
  const at = [],
    out = []
  for (const l of md.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').split('\n')) {
    // A closing run of # needs a space before it, so "C#" stays a name.
    const m = /^(#{1,6}) +(.+?)(?:\s+#+)?\s*$/.exec(l)
    if (!m) continue
    at.length = m[1].length - 1
    out.push({ name: m[2], under: at.filter(Boolean) })
    at[m[1].length - 1] = m[2]
  }
  return out
}
// tickets.json is a list, or { collected, tickets } when an import knows the day.
export function open(ticketsFile, storyFile) {
  const read = f => JSON.parse(readFileSync(f, 'utf8')),
    t = read(ticketsFile),
    md = join(dirname(storyFile), 'design.md'),
    bad = collectedError(t)
  if (bad) throw new Error(`${ticketsFile}: ${bad}`)
  return {
    list: t.tickets ?? t,
    day: t.collected ?? new Date().toLocaleDateString('sv'),
    story: read(storyFile),
    headings: existsSync(md) ? headingsOf(readFileSync(md, 'utf8')) : []
  }
}

export function checkedStory(tickets, story, before) {
  const input = open(tickets, story)
  const errors = check(input.story, input.list, before, input.headings)
  if (errors.length) throw new Error(errors.join('\n'))
  return input
}
