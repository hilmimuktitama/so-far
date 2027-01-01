#!/usr/bin/env node
// A story on top of a tracker you already have.
//   tickets.json  facts from the tracker. Nobody edits this.
//   story.json    written by an AI agent: the sentences, and what counts as progress for each.
//   story.html    progress, worked out in code from the two files.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { brief, formatBrief } from './brief.mjs'
import { check, questions } from './check.mjs'
import { audit, checkClaims, claimQuestions, formatAudit, openUpdate } from './claims.mjs'
import { headingsOf, open, toDesign } from './files.mjs'
import { page } from './full-story.mjs'
import { apiError, fromJira, fromRecords, importMessages, parseCsv } from './imports.mjs'
import { inspectTickets } from './inspect.mjs'
import { checkTickets, collectedError, uniqueIssues, writeTickets } from './tickets.mjs'

// Everything a script may import, in one place.
export { brief, formatBrief } from './brief.mjs'
export { check, questions } from './check.mjs'
export { audit, checkClaims, claimQuestions, formatAudit } from './claims.mjs'
export { headingsOf, open, toDesign } from './files.mjs'
export { page } from './full-story.mjs'
export { apiError, fromJira, fromRecords, normalizeDay, parseCsv } from './imports.mjs'
export { inspectTickets } from './inspect.mjs'
export { closed, LEVELS, moments, over, progress, reopened, sentence, stateOn } from './progress.mjs'
export {
  checkTickets,
  classifyState,
  collectedError,
  HARD_DROPPED,
  isValidIsoDay,
  NON_FIX_LABEL_RE,
  NON_FIX_RE,
  normalizeState,
  safeUrl,
  stripScope
} from './tickets.mjs'
export { escRe, groupBy } from './util.mjs'

const HELP = `lens.mjs finish [refresh] [folder]   builds paragraph.html and prints the brief in the story folder
lens.mjs paragraph <tickets.json> <story.json> [out.html] [taste.json]
lens.mjs check-update              checks claims.json against update.md and tickets.json in the folder
lens.mjs finish-update             builds update.html and prints what does not match
lens.mjs from-csv <export.csv> [map.json]       writes tickets.json from any CSV
lens.mjs from-json <export.json> [map.json]     writes tickets.json from any JSON
lens.mjs from-jira <site> <search.json>...      writes tickets.json
lens.mjs check-tickets <tickets.json>           checks tickets.json
lens.mjs inspect <tickets.json>                 prints a compact digest of tickets.json
lens.mjs design <page.html|page.json>           writes design.md
lens.mjs check <tickets.json> <story.json> [story-before.json]
lens.mjs brief <tickets.json> <story.json> [story-before.json] [tickets-before.json]
lens.mjs view <tickets.json> <story.json> [out.html]`

async function main([cmd, a, b, c, d, ...more]) {
  const read = f => {
    let raw
    try {
      raw = readFileSync(f, 'utf8')
    } catch (e) {
      throw new Error(`${f}: ${e.code === 'ENOENT' ? 'there is no such file.' : e.message}`)
    }
    try {
      return JSON.parse(raw)
    } catch (e) {
      throw new Error(`${f}: this is not valid JSON. ${e.message}`)
    }
  }
  const readText = f => {
    try {
      return readFileSync(f, 'utf8')
    } catch (e) {
      throw new Error(`${f}: ${e.code === 'ENOENT' ? 'there is no such file.' : e.message}`)
    }
  }
  if ((cmd === 'from-csv' || cmd === 'from-json') && a) {
    const map = b ? read(b) : {},
      meta = {}
    const rows = cmd === 'from-csv' ? parseCsv(readText(a)) : read(a)
    const tickets = fromRecords(rows, map, meta)
    return writeTickets(tickets, { collected: map?.collected, messages: importMessages(meta) })
  }
  if (cmd === 'check-tickets' && a) {
    const raw = read(a),
      list = raw.tickets ?? raw,
      { errors, notes } = checkTickets(raw)
    if (errors.length) {
      console.error(errors.join('\n'))
      process.exitCode = 1
      return
    }
    return console.log(
      `${list.length} ${list.length === 1 ? 'ticket' : 'tickets'}. Fine.` +
        (notes.length ? '\n\nNotes:\n' + notes.map((x, i) => `${i + 1}. ${x}`).join('\n') : '')
    )
  }
  if (cmd === 'inspect' && a) {
    const raw = read(a),
      list = raw.tickets ?? raw,
      bad = collectedError(raw)
    if (bad) throw new Error(`${a}: ${bad}`)
    return console.log(inspectTickets(list, raw.collected))
  }
  if (cmd === 'from-jira' && a) {
    const rows = [b, c, d, ...more].filter(Boolean).flatMap(file => {
      const data = read(file),
        error = apiError(data)
      if (error) throw new Error(`${file}: Jira export is an API error, not tickets: ${error}`)
      return data.issues ?? [data]
    })
    const issues = uniqueIssues(rows, 'key')
    if (issues.length && !issues.some(i => i.changelog?.histories))
      console.error(
        'Warning: no changelog.histories found in the Jira export; past days will only reflect created and updated dates. Re-fetch with expand=changelog for full history.'
      )
    return writeTickets(fromJira({ issues }, a))
  }
  if (cmd === 'design' && a) {
    const md = toDesign(readText(a))
    writeFileSync('design.md', md)
    return console.log(`design.md has ${headingsOf(md).length} headings.`)
  }
  if (cmd === 'check-update' || cmd === 'finish-update') {
    const { tickets, day, md, file, headings } = openUpdate(a ?? '.'),
      bad = checkClaims(file, tickets, md, headings)
    if (bad.length) {
      console.error(bad.join('\n'))
      process.exitCode = 1
      return
    }
    if (cmd === 'check-update') {
      const q = claimQuestions(file, tickets, md, day)
      return console.log(
        'Fine.' +
          (q.length
            ? '\n\nLook again. These are questions, not errors.\n' + q.map((x, i) => `${i + 1}. ${x}`).join('\n')
            : '')
      )
    }
    const { updatePage } = await import('./claims-page.mjs'),
      done = audit(file, tickets, md, day)
    writeFileSync(join(a ?? '.', 'update.html'), updatePage(done))
    return console.log(formatAudit(done))
  }
  const finish = cmd === 'finish'
  let finishDir = '.'
  if (finish) {
    let refresh = false,
      folder
    for (const x of [a, b, c, d, ...more]) {
      if (x === undefined) continue
      if (x === 'refresh' && !refresh) refresh = true
      else if (folder === undefined && x !== 'refresh') folder = x
      else throw new Error('Use finish [refresh] [folder] in the story folder.')
    }
    finishDir = folder ?? '.'
    c = refresh ? join(finishDir, 'story-before.json') : undefined
    d = c && join(finishDir, 'tickets-before.json')
    a = join(finishDir, 'tickets.json')
    b = join(finishDir, 'story.json')
    cmd = 'brief'
  }
  if (cmd === 'check' || cmd === 'view' || cmd === 'brief' || cmd === 'paragraph') {
    if (!a || !b) {
      console.error(`lens.mjs ${cmd} <tickets.json> <story.json>`)
      process.exitCode = 1
      return
    }
    const { list: t, story: s, day, headings } = open(a, b),
      bad = check(s, t, (cmd === 'check' || cmd === 'brief') && c ? read(c) : undefined, headings)
    if (bad.length) {
      console.error(bad.join('\n'))
      process.exitCode = 1
      return
    }
    if (cmd === 'paragraph') {
      const { writePage } = await import('./paragraph.mjs')
      const out = c ?? 'paragraph.html'
      writePage(s, t, day, b, out, d)
      return console.log(out)
    }
    if (cmd === 'check') {
      const q = questions(s, t, day, headings)
      return console.log(
        'Fine.' +
          (q.length
            ? '\n\nLook again. These are questions, not errors. Change the story only where the answer says so.\n' +
              q.map((x, i) => `${i + 1}. ${x}`).join('\n')
            : '')
      )
    }
    if (cmd === 'brief') {
      let before
      if (c) {
        const bt = d ? read(d) : null
        if (bt && collectedError(bt)) throw new Error(`${d}: ${collectedError(bt)}`)
        if (!bt)
          console.error(
            'Note: tickets-before.json was not passed; comparing earlier story against current tickets.json.'
          )
        before = { story: read(c), ...(bt && { list: bt.tickets ?? bt, day: bt.collected ?? day }) }
      }
      const reply = formatBrief(brief(s, t, day, before))
      if (finish) {
        const { writePage } = await import('./paragraph.mjs')
        writePage(s, t, day, b, join(finishDir, 'paragraph.html'))
      }
      return console.log(reply)
    }
    writeFileSync(c ?? 'story.html', page(s, t, day))
    return console.log(c ?? 'story.html')
  }
  console.error(HELP)
  process.exitCode = 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
}
