import {
  argValue,
  BASELINE,
  METRICS,
  type Metric,
  measure,
  raise,
  tripwires,
  update,
} from '@{{project}}/dev-core'
import { compoundingReport, FRICTION_RATCHETS } from '@{{project}}/dev-tracker'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checks } from './registry'

/**
 * `pnpm friction`: the numbers that grow with the system, against their committed baseline. `--update` lowers a
 * baseline (never raises one); `--raise <metric> --reason "<why>"` is the only way up. The headroom per metric now
 * comes from the `verify` process manifest's ratchet rules (adopt-process-optimizer-in-dev-loop), so the check and the
 * CLI read the same numbers.
 *
 * It lives beside the checks because its table is built from their warn-mode findings: `measure` counts the
 * registry, and the registry is `dev-checks`. It returns the exit code; the shim under `scripts/` exits with it.
 */
export function frictionMain(root: string, args: string[]): number {
  // The compounding report is a read-only view of the archive and the sample log; it does not measure the tree.
  if (args.includes('--compounding')) {
    console.log(compoundingReport(root))
    return 0
  }

  const raiseOf = argValue(args, '--raise')
  if (raiseOf) {
    if (!(METRICS as string[]).includes(raiseOf)) {
      console.error(`unknown metric ${raiseOf}; one of ${METRICS.join(', ')}`)
      return 2
    }
    try {
      raise(root, checks, raiseOf as Metric, argValue(args, '--reason') ?? '')
    } catch (e) {
      console.error((e as Error).message)
      return 2
    }
    console.log(`raised ${raiseOf} in ${BASELINE}`)
  }

  if (args.includes('--update')) {
    const r = update(root, checks)
    console.log(
      `created: ${r.created.join(', ') || '-'}  lowered: ${r.lowered.join(', ') || '-'}  kept (above baseline): ${r.kept.join(', ') || '-'}`,
    )
  }

  const now = measure(root, checks)
  const file = join(root, BASELINE)
  const base = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, { value: number }>)
    : {}
  console.log('metric             baseline       now  status')
  for (const k of METRICS) {
    const b = base[k]?.value
    const headroom = FRICTION_RATCHETS.find((ratchet) => ratchet.key === k)?.headroom ?? 0
    const status =
      b === undefined
        ? 'no baseline'
        : now[k] > b * (1 + headroom)
          ? 'ABOVE'
          : now[k] > b
            ? 'ok (within headroom)'
            : now[k] < b
              ? 'lower: pnpm friction --update'
              : 'ok'
    console.log(`${k.padEnd(18)} ${String(b ?? '-').padStart(8)} ${String(now[k]).padStart(9)}  ${status}`)
  }
  const journal = join(root, 'reports/roadmap-run/journal.md')
  console.log('\ntripwire                    value    limit  status')
  for (const t of tripwires(root, now, existsSync(journal) ? readFileSync(journal, 'utf8') : '')) {
    console.log(
      `${t.name.padEnd(26)} ${String(t.value ?? 'n/a').padStart(6)} ${String(t.limit).padStart(8)}  ${t.value === null ? 'n/a (no data)' : t.fired ? `FIRED: ${t.response}` : 'ok'}`,
    )
  }
  return 0
}
