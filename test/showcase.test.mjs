import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { brief, check, checkTickets, open } from '../skills/so-far/scripts/lens.mjs'
import { data } from '../skills/so-far/scripts/paragraph-data.mjs'

// Expected availability in reading order, excluding the scene. Check both views.
const cases = {
  coast: [
    ['2024-03-05', [false, false]],
    ['2024-03-06', [true, false]],
    ['2025-12-16', [true, false]],
    ['2025-12-17', [true, true]]
  ],
  yellowstone: [
    ['2022-06-13', [false, false, false]],
    ['2022-06-22', [true, false, false]],
    ['2022-07-01', [true, false, false]],
    ['2022-10-14', [true, false, false]],
    ['2022-10-20', [true, true, false]],
    ['2022-10-29', [true, true, false]],
    ['2022-10-30', [true, true, true]]
  ],
  dean: [
    ['2017-12-08', [false, false, false]],
    ['2018-07-24', [true, false, false]],
    ['2018-09-11', [true, true, false]]
  ],
  kafka: [
    ['2024-11-06', [true, false]],
    ['2025-09-01', [true, false]],
    ['2025-09-02', [true, true]]
  ]
}
for (const [name, snapshots] of Object.entries(cases)) {
  test(`showcase: ${name} distinguishes preparation from outcomes`, () => {
    const path = f => fileURLToPath(new URL(`../examples/showcase/${name}/${f}.json`, import.meta.url))
    const { story, list, day } = open(path('tickets'), path('story'))
    assert.deepEqual(checkTickets({ collected: day, tickets: list }).errors, [])
    assert.deepEqual(check(story, list), [])
    assert.equal(day, snapshots.at(-1)[0])
    const { frames } = data(story, list, day)
    const available = rows => rows.filter(s => !s.scene).map(s => s.level === 4)
    for (const [date, expected] of snapshots) {
      assert.deepEqual(available(frames.findLast(f => f.d <= date).s), expected, date)
      assert.deepEqual(available(brief(story, list, date).sentences), expected, date)
    }
  })
}
