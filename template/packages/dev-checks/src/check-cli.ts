import { formatChecks, isQuiet } from '@{{project}}/dev-core'
import { checks } from './registry'

/**
 * `pnpm check` runs the repo's own invariants. Every check prints its blind spot beside its result,
 * because a green check is a claim about shape and a reader should know what it does not cover.
 *
 *   pnpm check                     run everything
 *   pnpm check --only a,b          run named checks
 *   pnpm check --no-generate       skip the (slower) OpenSpec skill regeneration
 *   {{PROJECT}}_QUIET=1 pnpm check      one summary line and only the failures (--verbose restores everything)
 *   pnpm check:list                list checks and blind spots
 *
 * It returns the exit code; the shim under `scripts/` exits with it. `root` and `env` are parameters rather
 * than reads of where this file lives and what the process happens to hold (`add-dev-checks-package`).
 */
export function checkMain(root: string, args: string[], env: Record<string, string | undefined>): number {
  if (args.includes('--list')) {
    for (const c of checks)
      console.log(`${c.name} [${c.mode ?? 'block'}]\n  does not prove: ${c.blindSpot}\n`)
    return 0
  }

  const onlyArg = args.indexOf('--only')
  const only = onlyArg >= 0 ? new Set((args[onlyArg + 1] ?? '').split(',')) : null
  const selected = only ? checks.filter((c) => only.has(c.name)) : checks
  if (only && selected.length !== only.size) {
    console.error(`unknown check in --only; known: ${checks.map((c) => c.name).join(', ')}`)
    return 2
  }

  const rows = selected.map((c) => ({
    name: c.name,
    mode: c.mode,
    blindSpot: c.blindSpot,
    findings: c.run(root, { generate: !args.includes('--no-generate') }),
  }))
  console.log(formatChecks(rows, isQuiet(env, args)))
  return rows.some((r) => r.findings.length > 0 && r.mode !== 'warn') ? 1 : 0
}
