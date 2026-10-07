import { describe, expect, it } from 'vitest'
import { claudeArgs } from './run'
import {
  groomDue,
  LANES,
  laneViolations,
  mergeDecision,
  nextCadence,
  teamPlan,
  teamRunDone,
  teamWorktrees,
  waitingFindings,
} from './team'

const ROLES = ['product-owner', 'designer', 'qa-engineer'] as const
const common = ['--permission-mode', 'auto', '--max-budget-usd', '5', '--output-format', 'json']

describe('the lane table', () => {
  it('rejects a path outside the role lane', () => {
    expect(laneViolations(['packages/feature-auth/src/index.ts'], 'product-owner')).toEqual([
      'packages/feature-auth/src/index.ts',
    ])
  })
  it('allows a finding and a QA scenario inside the lane', () => {
    expect(
      laneViolations(['findings/fnd-qa-gap.md', 'e2e/features/journeys/x.feature'], 'qa-engineer'),
    ).toEqual([])
  })
  it('keeps the roadmap notes out of the product-owner scout lane', () => {
    expect(laneViolations(['docs/product/roadmap/rm-x.md'], 'product-owner')).toEqual([
      'docs/product/roadmap/rm-x.md',
    ])
  })
  it('lets a designer write the design notes', () => {
    expect(laneViolations(['docs/product/design/board.md'], 'designer')).toEqual([])
  })
})

describe('the worktree plan', () => {
  it('names each role worktree, branch and ports', () => {
    const all = teamWorktrees()
    for (const role of ROLES) {
      const one = all.find((x) => x.role === role)
      expect(one?.dir).toBe('workspaces/team/' + role)
      expect(one?.branch).toBe('team/' + role)
      const ports = one?.ports
      expect(ports).toBeDefined()
      expect(ports?.web).toBeGreaterThan(8787)
      expect(ports?.api).toBe((ports?.web ?? 0) + 1)
    }
  })
})

describe('the dry-run plan', () => {
  const o = { max: 3, waves: 1, mode: 'auto', budget: 10, threshold: 3, everyWaves: 5 }
  it('prints each scout, the groom and the wave with worktree and ports', () => {
    const plan = teamPlan(o)
    for (const role of ROLES) {
      const scout = plan.entries.find((e) => e.kind === 'scout' && e.role === role)
      expect(scout?.worktree).toBe('workspaces/team/' + role)
      expect(scout?.ports?.web).toBeGreaterThan(8787)
      expect(scout?.command.join(' ')).toContain('/{{project}}-scout --lens ' + LANES[role].lens)
    }
    expect(plan.entries.some((e) => e.kind === 'groom')).toBe(true)
    expect(plan.entries.some((e) => e.kind === 'wave')).toBe(true)
    const text = plan.lines.join('\n')
    for (const role of ROLES) expect(text).toContain('workspaces/team/' + role)
    expect(text).toContain('groom')
    expect(text).toContain('wave')
  })
})

describe('the merge decision', () => {
  it('rejects a branch that left its lane', () => {
    const d = mergeDecision({
      role: 'product-owner',
      branch: 'team/product-owner',
      files: ['packages/feature-auth/src/index.ts'],
      checkPassed: true,
    })
    expect(d.action).toBe('reject')
    expect(d.command).toBeNull()
    expect(d.reason).toContain('packages/feature-auth/src/index.ts')
  })
  it('merges a findings-only branch with --no-ff', () => {
    const d = mergeDecision({
      role: 'qa-engineer',
      branch: 'team/qa-engineer',
      files: ['findings/fnd-qa-gap.md'],
      checkPassed: true,
    })
    expect(d.action).toBe('merge')
    expect(d.command).toEqual(['git', 'merge', '--no-ff', 'team/qa-engineer'])
  })
  it('rejects a clean lane when pnpm check failed', () => {
    const d = mergeDecision({
      role: 'designer',
      branch: 'team/designer',
      files: ['findings/fnd-design-gap.md'],
      checkPassed: false,
    })
    expect(d.action).toBe('reject')
    expect(d.reason).toMatch(/check/)
  })
})

describe('the groom and the cadence', () => {
  it('starts a groom when the new findings reach the threshold', () => {
    expect(groomDue({ newFindings: 3, sinceGroom: 0, threshold: 3, everyWaves: 5 })).toBe(true)
    expect(groomDue({ newFindings: 2, sinceGroom: 0, threshold: 3, everyWaves: 5 })).toBe(false)
  })
  it('starts a groom every few waves even with few findings', () => {
    expect(groomDue({ newFindings: 0, sinceGroom: 5, threshold: 3, everyWaves: 5 })).toBe(true)
  })
  it('doubles the cadence of a scout below the acceptance floor', () => {
    expect(nextCadence({ cadence: 3, opened: 10, accepted: 1, floor: 0.5 })).toBe(6)
    expect(nextCadence({ cadence: 3, opened: 10, accepted: 8, floor: 0.5 })).toBe(3)
  })
  it('is done only when the tracker is done and no new finding waits', () => {
    expect(teamRunDone('done', { findings: [{ lens: 'qa', status: 'new', count: 1 }] })).toBe(false)
    expect(teamRunDone('done', { findings: [{ lens: 'qa', status: 'accepted', count: 1 }] })).toBe(true)
    expect(teamRunDone('working', {})).toBe(false)
    expect(waitingFindings({ findings: [{ lens: 'qa', status: 'new', count: 2 }] })).toBe(2)
  })
})

describe('the headless command', () => {
  const o = { max: 3, waves: 1, mode: 'auto', budget: 5 }
  it('leaves every existing step byte-for-byte', () => {
    expect(claudeArgs(o)).toEqual(['-p', '/{{project}}-run-roadmap --waves 1 --max 3', ...common])
    expect(claudeArgs({ ...o, milestone: 'm2' })).toEqual([
      '-p',
      '/{{project}}-run-roadmap --waves 1 --max 3 --milestone m2',
      ...common,
    ])
    expect(claudeArgs({ ...o, push: true })).toEqual([
      '-p',
      '/{{project}}-run-roadmap --waves 1 --max 3 --push',
      ...common,
    ])
    expect(claudeArgs({ ...o, kind: 'heal', log: 'a.log' })).toEqual([
      '-p',
      '/{{project}}-run-roadmap --heal a.log',
      ...common,
    ])
    expect(claudeArgs({ ...o, kind: 'curate' })).toEqual([
      '-p',
      '/{{project}}-run-roadmap --curate',
      ...common,
    ])
    expect(claudeArgs({ ...o, kind: 'unblock' })).toEqual([
      '-p',
      '/{{project}}-run-roadmap --unblock',
      ...common,
    ])
  })
  it('passes --agent and the lens to a scout', () => {
    expect(claudeArgs({ ...o, kind: 'scout', agent: 'designer', lens: 'design' })).toEqual([
      '-p',
      '/{{project}}-scout --lens design',
      '--agent',
      'designer',
      ...common,
    ])
  })
  it('passes --agent and the groom prompt to a groom', () => {
    expect(claudeArgs({ ...o, kind: 'groom', agent: 'product-owner' })).toEqual([
      '-p',
      '/{{project}}-groom',
      '--agent',
      'product-owner',
      ...common,
    ])
  })
})
