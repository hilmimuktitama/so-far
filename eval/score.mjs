// Gives each reader six updates, one for each project and each way of writing, and scores what they answer.
//   node eval/score.mjs packets <updates folder> <packets folder> [2]
//   node eval/score.mjs results <updates folder> <packets folder> [2]
// The 2 at the end is for the second run, which has its own projects.
// <updates folder>/<way>-<round>/<project>/update.md is an update. <packets folder>/<n>/answers.json is what reader n answered.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { projects as first } from './projects.mjs'
import { projects as second } from './projects-2.mjs'

const [cmd, updates, packets, run = '1'] = process.argv.slice(2)
const { projects, ways, readers, out } =
  run === '2'
    ? { projects: second, ways: ['plain-1', 'so-far-1', 'plain-2', 'so-far-2'], readers: 8, out: 'results-2.csv' }
    : {
        projects: first,
        ways: ['plain-1', 'rules-1', 'so-far-1', 'plain-2', 'rules-2', 'so-far-2'],
        readers: 6,
        out: 'results.csv'
      }
const names = Object.keys(projects)
// Reader n reads project p as written in way (p + n), so no reader sees a project twice.
const wayOf = (reader, p) => ways[(p + reader) % ways.length]
const update = (way, name) => readFileSync(join(updates, way, name, 'update.md'), 'utf8').trim()

if (cmd === 'packets') {
  for (let n = 0; n < readers; n++) {
    mkdirSync(join(packets, String(n)), { recursive: true })
    names.forEach((name, p) => {
      const asks = projects[name].asks.map(([ask], i) => `${i + 1}. ${ask}`).join('\n')
      const text = `# ${projects[name].title}\n\n## The update\n\n${update(wayOf(n, p), name)}\n\n## Can people do this today?\n\n${asks}\n`
      writeFileSync(join(packets, String(n), `${name}.md`), text)
    })
  }
} else if (cmd === 'results') {
  const rows = []
  for (let n = 0; n < readers; n++) {
    const answers = JSON.parse(readFileSync(join(packets, String(n), 'answers.json'), 'utf8'))
    names.forEach((name, p) => {
      const [way, round] = wayOf(n, p).split(/-(?=\d$)/)
      const words = update(wayOf(n, p), name).split(/\s+/).length
      projects[name].asks.forEach(([ask, truth, why], i) =>
        rows.push({ way, round, project: name, ask, truth, answer: answers[name][i], why, words, reader: n })
      )
    })
  }
  const csv = v => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : v)
  const head = Object.keys(rows[0])
  writeFileSync(
    new URL(out, import.meta.url),
    [head, ...rows.map(r => head.map(k => csv(r[k])))].map(r => r.join(',')).join('\n') + '\n'
  )
  const report = (label, mine) => {
    const count = f => mine.filter(f).length,
      lengths = [...new Map(mine.map(r => [r.round + r.project, r.words])).values()].sort((a, b) => a - b),
      mid = lengths.length / 2
    console.log(
      label.padEnd(14),
      `correct ${count(r => r.answer === (r.truth ? 'yes' : 'no'))}/${mine.length}`,
      `| false yes ${count(r => !r.truth && r.answer === 'yes')}/${count(r => !r.truth)}`,
      `| false no ${count(r => r.truth && r.answer === 'no')}/${count(r => r.truth)}`,
      `| not said ${count(r => r.answer === 'not said')}`,
      `| median words ${(lengths[Math.ceil(mid) - 1] + lengths[Math.floor(mid)]) / 2}`
    )
  }
  for (const way of new Set(ways.map(w => w.replace(/-\d$/, '')))) {
    const mine = rows.filter(r => r.way === way)
    report(way, mine)
    if (run === '2')
      for (const name of names)
        report(
          `  ${name}`,
          mine.filter(r => r.project === name)
        )
  }
  for (const r of rows.filter(r => r.answer !== (r.truth ? 'yes' : 'no')))
    console.log(`${r.way}-${r.round} ${r.project}: "${r.ask}" is ${r.truth ? 'yes' : 'no'}, read as ${r.answer}`)
}
