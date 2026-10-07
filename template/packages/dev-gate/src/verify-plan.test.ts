import { describe, expect, it } from 'vitest'
import { FULL_GATE, plan, runSteps } from './verify-plan'

const names = (changed: string[]) => plan(changed).map((s) => s.name)

describe('the scoped gate plan', () => {
  it('for a script-only change has no workspace typecheck and no spec validation', () => {
    expect(names(['scripts/run-roadmap.ts'])).toEqual(['lint', 'typecheck:root', 'test', 'check'])
  })
  it('for a package change typechecks the affected workspaces, not the root', () => {
    expect(names(['packages/feature-gallery/src/a.ts'])).toEqual([
      'lint',
      'typecheck:affected',
      'test',
      'check',
    ])
  })
  it('for an OpenSpec-only change validates specs and runs the check, nothing else', () => {
    expect(names(['openspec/changes/x/tasks.md'])).toEqual(['check', 'specs'])
  })
  it('always runs the check, and lints only the changed code files', () => {
    const p = plan(['docs/a.md', 'scripts/x.ts'])
    expect(p.map((s) => s.name)).toContain('check')
    expect(p.find((s) => s.name === 'lint')?.cmd).toEqual(['pnpm', 'biome', 'check', 'scripts/x.ts'])
  })
  it('runs vitest on the uncommitted work by default, or on what changed since a given ref', () => {
    const cmd = (base?: string) => plan(['scripts/x.ts'], base).find((s) => s.name === 'test')?.cmd
    expect(cmd()).toEqual(['pnpm', 'vitest', 'run', '--changed', 'HEAD'])
    expect(cmd('origin/main')).toEqual(['pnpm', 'vitest', 'run', '--changed', 'origin/main'])
  })
})

describe('running the steps', () => {
  const steps = [
    { name: 'lint', cmd: ['a'] },
    { name: 'typecheck:root', cmd: ['b'] },
    { name: 'test', cmd: ['c'] },
  ]
  it('times each step', () => {
    let t = 0
    const r = runSteps(
      steps,
      () => ({ code: 0, output: '' }),
      () => (t += 2000),
    )
    expect(r.ok).toBe(true)
    expect(r.results.map((x) => [x.name, x.secs])).toEqual([
      ['lint', 2],
      ['typecheck:root', 2],
      ['test', 2],
    ])
  })
  it('stops at the first failing step', () => {
    const r = runSteps(steps, (s) => ({ code: s.name === 'typecheck:root' ? 1 : 0, output: '' }))
    expect(r.ok).toBe(false)
    expect(r.results.map((x) => x.name)).toEqual(['lint', 'typecheck:root'])
  })
})

describe('the full gate', () => {
  it('is the six steps pnpm verify runs, in that order', () => {
    expect(FULL_GATE.map((s) => s.name)).toEqual([
      'lint',
      'typecheck',
      'check',
      'test',
      'verify:specs',
      'e2e:gen',
    ])
  })
})
