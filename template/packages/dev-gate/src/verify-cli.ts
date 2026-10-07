import { formatSteps, isQuiet } from '@{{project}}/dev-core'
import { spawnSync } from 'node:child_process'
import { FULL_GATE, type GateStep, runSteps } from './verify-plan'

/**
 * `pnpm verify`: the whole gate, in order, stopping at the first failure. With `{{PROJECT}}_QUIET=1` (an agent session)
 * it prints one line per step and only a failing step's output; otherwise each step's output is printed.
 * `--verbose` restores it.
 *
 * It returns the exit code; the shim under `scripts/` exits with it. `root` and `env` are parameters rather than
 * reads of where this file lives and what the process happens to hold (`add-dev-gate-package`).
 */
export function verifyMain(root: string, args: string[], env: Record<string, string | undefined>): number {
  const exec = (s: GateStep) => {
    const r = spawnSync(s.cmd[0] ?? '', s.cmd.slice(1), { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })
    return { code: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}` }
  }
  const { ok, results } = runSteps(FULL_GATE, exec)
  console.log(formatSteps(results, isQuiet(env, args)))
  return ok ? 0 : 1
}
