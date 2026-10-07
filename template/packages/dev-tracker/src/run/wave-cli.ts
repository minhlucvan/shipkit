import { execFileSync } from 'node:child_process'
import { changedSinceChange } from '../design/design-gate'
import { landChange } from './land'
import { startChange } from './start'

/**
 * `pnpm wave:start <id> --schema <schema> [--refresh] [--no-roadmap]` creates an OpenSpec change and writes its
 * brief; `pnpm wave:land <id>` archives a finished change, marks the roadmap done and rebuilds the tracker.
 * Neither commits. It returns the exit code; the shim under `scripts/` exits with it (`add-dev-tracker-package`).
 */
export function waveMain(root: string, argv: string[]): number {
  const [command, id, ...rest] = argv
  const flag = (n: string) => rest.includes(n)
  const value = (n: string) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : undefined)
  const openspec = (...args: string[]) =>
    execFileSync('pnpm', ['openspec', ...args], { cwd: root, stdio: 'inherit' })

  if (!id || (command !== 'start' && command !== 'land')) {
    console.error(
      'usage: wave.ts start <id> --schema <schema> [--refresh] [--no-roadmap] | wave.ts land <id>',
    )
    return 2
  }

  if (command === 'start') {
    const schema = value('--schema')
    if (!schema) {
      console.error(
        'wave:start needs --schema (engine, feature, connector, bugfix, core, web-ui, contract, dev)',
      )
      return 2
    }
    const r = startChange(root, id, schema, {
      noRoadmap: flag('--no-roadmap'),
      refresh: flag('--refresh'),
      create: (c, s) => openspec('new', 'change', c, '--schema', s),
    })
    console[r.ok ? 'log' : 'error'](r.message)
    return r.ok ? 0 : 1
  }

  const r = landChange(root, id, {
    archive: (c) => openspec('archive', c, '-y'),
    changedFiles: () => changedSinceChange(root, id),
  })
  if (!r.ok) {
    console.error(`wave:land refused ${id}:`)
    for (const m of r.missing) console.error(`  - ${m}`)
    return 1
  }
  for (const d of r.done) console.log(`  ${d}`)
  console.log(r.done.length ? `landed ${id}. Commit it:` : `${id} was already landed; nothing changed.`)
  if (r.done.length)
    console.log(`  git add -A ${r.paths.join(' ')} && git commit -m "chore(spec): archive ${id}"`)
  return 0
}
