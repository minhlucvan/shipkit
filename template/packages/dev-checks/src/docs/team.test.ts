import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { holdoutFindings, scenarioHoldout } from './team'

const feature = (body: string) => '@journey\nFeature: a journey\n\n' + body + '\n'
const known = (steps: string) => '  @known-issue\n  Scenario: a journey\n' + steps + '\n'

describe('the holdout reads a scenario rewrite', () => {
  it('refuses a rewritten @known-issue scenario', () => {
    const before = feature(known('    Given a\n    Then b'))
    const after = feature(known('    Given a different\n    Then b'))
    expect(holdoutFindings(before, after, 'e2e/features/a.feature')).toHaveLength(1)
  })

  it('allows removing only the tag', () => {
    const before = feature(known('    Given a\n    Then b'))
    const after = feature('  Scenario: a journey\n    Given a\n    Then b\n')
    expect(holdoutFindings(before, after, 'e2e/features/a.feature')).toEqual([])
  })

  it('allows a scenario that was never tagged', () => {
    const before = feature('  Scenario: plain\n    Given a\n')
    const after = feature('  Scenario: plain\n    Given a changed\n')
    expect(holdoutFindings(before, after, 'e2e/features/a.feature')).toEqual([])
  })

  it('refuses deleting or renaming the scenario', () => {
    const before = feature(known('    Given a'))
    const after = feature('  Scenario: renamed\n    Given a\n')
    expect(holdoutFindings(before, after, 'e2e/features/a.feature')).toHaveLength(1)
  })
})

describe('the seeded change', () => {
  const tick = String.fromCharCode(96)
  const seed = (qa: boolean) => {
    const root = mkdtempSync(join(tmpdir(), 'holdout-'))
    const file = 'e2e/features/a.feature'
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), feature(known('    Given a\n    Then b')))
    if (qa) {
      mkdirSync(join(root, 'openspec/changes/add-x'), { recursive: true })
      writeFileSync(
        join(root, 'openspec/changes/add-x/.openspec.yaml'),
        'schema: feature\ncreated: 2026-10-07\nlane: qa\n',
      )
      writeFileSync(
        join(root, 'openspec/changes/add-x/proposal.md'),
        '# x\n\n## Touches\n\n- ' + tick + 'e2e/features' + tick + '\n',
      )
    }
    const git = (...args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })
    git('init')
    git('add', '-A')
    git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-m', 'seed')
    writeFileSync(join(root, file), feature(known('    Given a different\n    Then b')))
    return root
  }

  it('fails a change that rewrites a @known-issue scenario', () => {
    const root = seed(false)
    try {
      expect(scenarioHoldout.run(root, { generate: false })).toHaveLength(1)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('passes a QA-lane change that rewrites it', () => {
    const root = seed(true)
    try {
      expect(scenarioHoldout.run(root, { generate: false })).toEqual([])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
