import { formatSteps, isQuiet } from '@{{project}}/dev-core'
import { appendSamples, gateSample, timedOutTests, timeoutVerdict } from '@{{project}}/dev-tracker'
import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type GateStep, plan, runSteps } from './verify-plan'

/**
 * `pnpm verify:changed [--since <ref>]`: the gate steps the uncommitted files (or those changed since `<ref>`)
 * can affect, each timed. For iterating inside a change; the full `pnpm verify` still runs once before it lands.
 * Timings go to the local sample log, where the process optimizer reads them, and a test that times out twice in a
 * wave stops the reruns: the cause is the finding.
 *
 * It returns the exit code; the shim under `scripts/` exits with it.
 */
export function verifyChangedMain(
  root: string,
  args: string[],
  env: Record<string, string | undefined>,
): number {
  const logDir = join(root, 'reports/roadmap-run')
  const git = (...a: string[]) =>
    spawnSync('git', a, { cwd: root, encoding: 'utf8' }).stdout.split('\n').filter(Boolean)

  const since = args.indexOf('--since')
  const base = since >= 0 ? (args[since + 1] ?? 'HEAD') : 'HEAD'
  const changed = [
    ...new Set([
      ...git('diff', '--name-only', '--diff-filter=d', base),
      ...git('ls-files', '--others', '--exclude-standard'),
    ]),
  ]
  const steps = plan(changed, base)
  const scope = base === 'HEAD' ? ' (the uncommitted work)' : ''
  console.log(
    'verify:changed: ' +
      changed.length +
      ' files changed since ' +
      base +
      scope +
      '; ' +
      steps.map((x) => x.name).join(', '),
  )

  const exec = (s: GateStep) => {
    const r = spawnSync(s.cmd[0] ?? '', s.cmd.slice(1), { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })
    return { code: r.status ?? 1, output: (r.stdout ?? '') + (r.stderr ?? '') }
  }

  const { ok, results } = runSteps(steps, exec)
  mkdirSync(logDir, { recursive: true })
  console.log(formatSteps(results, isQuiet(env, args)))
  const at = new Date().toISOString()
  appendSamples(
    join(logDir, 'samples.jsonl'),
    results.map((r) => gateSample('verify-changed', at, r.name, r.secs, at)),
  )

  const timeouts = results.flatMap((r) => (r.name === 'test' ? timedOutTests(r.output) : []))
  if (timeouts.length) {
    const file = join(logDir, 'timeouts.txt')
    appendFileSync(file, timeouts.join('\n') + '\n')
    const v = timeoutVerdict(readFileSync(file, 'utf8').split('\n').filter(Boolean))
    if (v.stop)
      console.error('TIMEOUT-STOP ' + v.test + ' timed out twice this wave: find the cause, do not rerun it.')
  }
  return ok ? 0 : 1
}
