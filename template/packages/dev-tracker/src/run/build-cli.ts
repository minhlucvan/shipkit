import { argValue } from '@{{project}}/dev-core'
import { buildTracker, trackerFindings, writeGenerated } from './build'
import { diagnose } from './diagnose'
import { statusLines } from './render'
import { runState } from './run'
import { planWave } from './wave'

/**
 * `pnpm build:tracker` and its flags — `--status`, `--wave`, `--next`, `--blockers`, `--change`, `--milestone`,
 * `--done` and `--check`. It returns the exit code; the shim under `scripts/` exits with it, so the command keeps
 * its name and its behaviour while the logic lives here (`add-dev-tracker-package`).
 */
export function buildTrackerMain(root: string, args: string[]): number {
  const flag = (n: string) => args.includes(n)
  const value = (n: string) => argValue(args, n)

  if (flag('--check')) {
    const findings = trackerFindings(root)
    for (const f of findings) console.error(`roadmap-tracker: ${f}`)
    console.log(findings.length ? `${findings.length} finding(s)` : 'roadmap tracker is current')
    return findings.length ? 1 : 0
  }

  const t = buildTracker(root)
  const queue = (id: string) => t.changes.find((c) => c.change === id)?.queue || id

  if (flag('--done')) {
    const r = runState(t)
    console.log(`ROADMAP ${r.state}: ${r.reason}`)
    return r.state === 'done' ? 0 : r.state === 'working' ? 1 : 2
  }

  if (flag('--status')) {
    console.log(statusLines(t).join('\n'))
    return 0
  }

  if (flag('--wave')) {
    const max = Number(value('--max')) || 3
    const w = planWave(t, max, value('--milestone') ?? '')
    const rows = w.picked.map((id) => t.changes.find((c) => c.change === id))
    if (flag('--json'))
      console.log(JSON.stringify({ max, picked: rows, archive: w.archive, deferred: w.deferred }, null, 2))
    else {
      console.log(`wave of ${w.picked.length} (cap ${max})`)
      for (const c of rows)
        if (c) console.log(`  ${c.queue} ${c.change} [${c.schema}] touches ${c.touches.join(', ')}`)
      for (const a of w.archive) console.log(`  archive-ready ${queue(a)} ${a}`)
      for (const d of w.deferred) console.log(`  deferred ${queue(d.change)} ${d.change}: ${d.reason}`)
    }
    return 0
  }

  if (flag('--blockers')) {
    const rows = diagnose(t)
    if (flag('--json')) console.log(JSON.stringify(rows, null, 2))
    else if (rows.length === 0) console.log('no blockers')
    else
      for (const b of rows)
        console.log(
          `${b.queue} ${b.change} [${b.kind}]${b.route ? ` -> ${queue(b.route)} ${b.route}` : ''}: ${b.reason}`,
        )
    return 0
  }

  if (flag('--next')) {
    console.log(t.next.length ? t.next.map((id) => `${queue(id)} ${id}`).join('\n') : 'nothing eligible')
    return 0
  }

  if (flag('--change')) {
    const c = t.changes.find((r) => r.change === value('--change') || r.queue === value('--change'))
    if (!c) {
      console.error('no such change')
      return 1
    }
    console.log(JSON.stringify(c, null, 2))
    return 0
  }

  if (flag('--milestone')) {
    const m = t.milestones.find(
      (r) => r.id === value('--milestone') || r.id.startsWith(`milestone-${value('--milestone')}-`),
    )
    if (!m) {
      console.error('no such milestone')
      return 1
    }
    console.log(JSON.stringify({ ...m, rows: t.changes.filter((c) => c.milestone === m.id) }, null, 2))
    return 0
  }

  for (const f of writeGenerated(root)) console.log(`wrote ${f}`)
  console.log(
    `${t.totals.done}/${t.totals.changes} changes done; next: ${t.next.map(queue).join(', ') || 'nothing'}`,
  )
  return 0
}
