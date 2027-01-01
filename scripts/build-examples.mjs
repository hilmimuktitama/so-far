import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const group = process.argv[2]
if (!['examples', 'tastes'].includes(group)) throw new Error('Choose examples or tastes.')
const dir = mkdtempSync(join(tmpdir(), 'so-far-verify-'))
const run = (...args) =>
  execFileSync(process.execPath, ['skills/so-far/scripts/lens.mjs', ...args], { stdio: 'inherit' })
const build = (command, example, name, ...args) =>
  run(command, `examples/${example}/tickets.json`, `examples/${example}/story.json`, join(dir, name + '.html'), ...args)

try {
  if (group === 'examples') {
    const update = join(dir, 'update')
    cpSync('examples/update', update, { recursive: true })
    run('finish-update', update)
    for (const name of ['finished', 'in-progress', 'checkout']) build('paragraph', name, name)
    build('view', 'in-progress', 'in-progress-story')
  } else {
    for (const name of ['kana', 'orbit']) build('paragraph', 'checkout', name, `examples/tastes/${name}/taste.json`)
    build('paragraph', 'checkout', 'city', 'examples/tastes/worlds/city.json')
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
