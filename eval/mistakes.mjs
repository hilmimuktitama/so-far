// Plants mistakes in updates that were right, and scores who finds them.
//   node eval/mistakes.mjs write <folder>             one folder for each update, with the export, the design and the changed update
//   node eval/mistakes.mjs results <so-far> <plain>   two such folders, after each update was checked
// so-far leaves claims.json and tickets.json in a folder. The plain way leaves wrong.json: [{ "words", "why" }].
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { audit, paragraphs } from '../skills/so-far/scripts/claims.mjs'
import { projects } from './projects-2.mjs'

const here = new URL('./updates-2/', import.meta.url),
  TODAY = '2026-12-28'
// [what the right update said, what it says now].
export const planted = {
  'hotel-1': [
    ['a few orders have printed twice', 'one in ten orders has printed twice'],
    ['A fix is in progress', 'A fix went out on 20 December'],
    [
      'but the present door locks cannot talk to a phone and none has been replaced',
      'and the first floor already has new locks'
    ],
    [
      'Guests can collect points but cannot pay with them, and the tracker shows no item for that',
      'Guests can collect points and pay with them'
    ]
  ],
  'school-1': [
    ['since 8 December', 'since 8 November'],
    ['the bank asked for one more document', 'the bank signed it'],
    ['work on the upload page has started', 'work on the upload page has not started'],
    ['the confirmation can take an hour', 'the confirmation can take a day']
  ],
  'city-1': [
    ['but only in one sum, not in instalments', 'in one sum or in instalments'],
    ['reaches only the tax and waste offices', 'reaches the tax, waste and parking offices'],
    ['every renewal has taken the money', 'some renewals have taken the money'],
    ['the fix goes out on 12 January 2027', 'the fix goes out on 2 January 2027'],
    ['National ID sign-in is due on 20 January', 'National ID sign-in came out on 17 December'],
    [
      'Chat with a clerk is a staff-only trial until March',
      'Chat with a clerk is open to residents as a trial until March'
    ],
    [
      'Birth certificate downloads were dropped, because the law requires stamped paper',
      'Birth certificate downloads are planned for the spring'
    ],
    ['eight work in full today', 'nine work in full today']
  ],
  'hotel-2': [
    ['They can order food to the room', 'They can order food to the room until 10 in the evening'],
    ['is now broken for everyone', 'is now broken for some guests'],
    ['A supplier offer is expected in February', 'A supplier offer is expected in January'],
    ['is built and due out on 11 January 2027', 'came out on 15 December']
  ],
  'school-2': [
    ['before 9 in the morning', 'before 10 in the morning'],
    ['the school gets it at once, though the confirmation can take an hour', 'the school can get it an hour late'],
    [
      'Lunch payment is built but switched off until the bank signs a contract',
      'Lunch payment is out for all parents, now that the bank has signed a contract'
    ],
    [
      'Children cannot hand in homework yet: the file storage is ready, but the upload page has only been started',
      'Children can hand in homework: the file storage and the upload page are ready'
    ]
  ],
  'city-2': [
    ['The fix goes out on 12 January 2027', 'The fix went out on 22 December, and renewals work again'],
    ['but each stays "received" even after a repair', 'and each shows when the repair is done'],
    ['Dog registration is built but awaits the vet office', 'Dog registration has not been started'],
    ['use the site in Spanish', 'use most of the site in Spanish'],
    ['because the law requires stamped paper', 'because few people asked for them'],
    ['National ID sign-in is due on 20 January', 'National ID sign-in waits for the state to approve it'],
    [
      'Property tax cannot be paid in instalments, only as one yearly sum',
      'Property tax can be paid in two instalments, but not every month'
    ],
    ['Residents can pay a parking fine', 'Residents can pay a parking fine or part of one']
  ]
}
// These sums and sentences became doubtful because of a mistake above. Finding them or not counts for nothing.
const doubtful = [
  'Three work in part',
  'Three are not open to residents yet',
  'Three services do only part of what was promised',
  'Four are not available',
  'Parking permit renewal is broken',
  'Since 14 December it takes the money but leaves the permit expired',
  'On 18 December the bank asked for one more document',
  'The phone key does not work yet',
  'Phone check-in came out in November but is broken',
  'Paying for lunch is built but switched off until the contract with the bank is signed'
]

const change = name => {
  const [project, round] = name.split('-')
  let text = readFileSync(new URL(`plain-${round}/${project}/update.md`, here), 'utf8')
  for (const [from, to] of planted[name]) {
    if (text.split(from).length !== 2) throw new Error(`${name}: "${from}" must be there once.`)
    text = text.replace(from, to)
  }
  return text
}
const [cmd, a, b] = process.argv.slice(2)
if (cmd === 'write')
  for (const name of Object.keys(planted)) {
    const { design, tickets } = projects[name.split('-')[0]],
      dir = join(a, name)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'design.md'), design)
    writeFileSync(join(dir, 'export.json'), JSON.stringify(tickets, null, 1) + '\n')
    writeFileSync(join(dir, 'update.md'), change(name))
  }
if (cmd === 'results') {
  const rows = []
  for (const [way, folder] of [
    ['so-far', a],
    ['plain', b]
  ])
    for (const name of Object.keys(planted)) {
      const text = paragraphs(change(name)).join('\n'),
        json = f => JSON.parse(readFileSync(join(folder, name, f), 'utf8')),
        spans = words => {
          const w = paragraphs(words).join('\n'),
            i = text.indexOf(w)
          return i < 0 ? null : [i, i + w.length]
        },
        meets = (x, y) => x && y && x[0] < y[1] && x[1] > y[0]
      let flagged
      if (way === 'so-far') {
        const t = json('tickets.json')
        flagged = audit(json('claims.json'), t.tickets, change(name), TODAY)
          .claims.filter(c => c.is !== 'holds')
          .map(c => ({ words: c.quote, why: `${c.is}: ${c.fact}` }))
      } else flagged = existsSync(join(folder, name, 'wrong.json')) ? json('wrong.json') : []
      const at = flagged.map(f => ({ ...f, span: spans(f.words) }))
      for (const f of at) if (!f.span) console.log(`${way} ${name}: not the words of the update: "${f.words}"`)
      for (const [, to] of planted[name]) {
        const hit = at.find(f => meets(f.span, spans(to)))
        rows.push({ way, update: name, kind: 'planted', words: to, found: !!hit, why: hit?.why ?? '' })
      }
      for (const f of at)
        if (![...planted[name].map(([, to]) => to), ...doubtful].some(w => meets(f.span, spans(w))))
          rows.push({ way, update: name, kind: 'false alarm', words: f.words, found: true, why: f.why })
    }
  const csv = v => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : v),
    head = Object.keys(rows[0])
  writeFileSync(
    new URL('results-mistakes.csv', import.meta.url),
    [head, ...rows.map(r => head.map(k => csv(r[k])))].map(r => r.join(',')).join('\n') + '\n'
  )
  for (const way of ['plain', 'so-far']) {
    const mine = rows.filter(r => r.way === way),
      p = mine.filter(r => r.kind === 'planted')
    console.log(
      way.padEnd(7),
      `found ${p.filter(r => r.found).length}/${p.length} | false alarms ${mine.length - p.length}`
    )
  }
  for (const r of rows)
    if (!r.found || r.kind !== 'planted') console.log(`${r.way} ${r.update} ${r.kind}: "${r.words}" ${r.why}`)
}
