import type { StepResult } from '@{{project}}/dev-core'

export interface GateStep {
  name: string
  cmd: string[]
}

/** What `pnpm verify` runs, in order. */
export const FULL_GATE: GateStep[] = [
  { name: 'lint', cmd: ['pnpm', 'lint'] },
  { name: 'typecheck', cmd: ['pnpm', 'typecheck'] },
  { name: 'check', cmd: ['pnpm', 'check'] },
  { name: 'test', cmd: ['pnpm', 'test'] },
  { name: 'verify:specs', cmd: ['pnpm', 'verify:specs'] },
  { name: 'e2e:gen', cmd: ['pnpm', 'e2e:gen'] },
]

const CODE = /\.(ts|tsx|js|jsx|json|jsonc|css)$/
const TS = /\.(ts|tsx)$/
const WORKSPACE = /^(apps|packages|plugins)\//

/**
 * The gate steps the changed files can affect, cheapest first. `base` is what vitest compares with: HEAD is the
 * uncommitted work, the right scope while iterating (a long session branch is far ahead of origin/main). The full
 * `pnpm verify` still lands the change.
 */
export function plan(changed: string[], base = 'HEAD'): GateStep[] {
  const code = changed.filter((f) => CODE.test(f))
  const steps: GateStep[] = []
  if (code.length) steps.push({ name: 'lint', cmd: ['pnpm', 'biome', 'check', ...code] })
  if (code.some((f) => WORKSPACE.test(f)))
    steps.push({ name: 'typecheck:affected', cmd: ['pnpm', 'turbo', 'run', 'typecheck', '--affected'] })
  if (code.some((f) => f.startsWith('scripts/') || !f.includes('/')))
    steps.push({ name: 'typecheck:root', cmd: ['pnpm', 'tsc', '--noEmit'] })
  if (code.some((f) => TS.test(f)))
    steps.push({ name: 'test', cmd: ['pnpm', 'vitest', 'run', '--changed', base] })
  steps.push({ name: 'check', cmd: ['pnpm', 'check'] })
  if (changed.some((f) => f.startsWith('openspec/')))
    steps.push({ name: 'specs', cmd: ['pnpm', 'verify:specs'] })
  return steps
}

/** Runs the steps in order, timing each, and stops at the first failure. */
export function runSteps(
  steps: GateStep[],
  exec: (s: GateStep) => { code: number; output: string },
  now: () => number = Date.now,
): { ok: boolean; results: StepResult[] } {
  const results: StepResult[] = []
  for (const s of steps) {
    const t0 = now()
    const r = exec(s)
    results.push({ name: s.name, secs: Math.round((now() - t0) / 1000), ...r })
    if (r.code !== 0) return { ok: false, results }
  }
  return { ok: true, results }
}
