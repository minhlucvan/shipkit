import type { RepoCheck } from '@{{project}}/dev-core'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * `pnpm verify` runs `openspec validate --all --strict` and `pnpm check` did not, so a change that does not validate —
 * a requirement with no `#### Scenario:`, say — passes the loop a writer runs every round and can reach the lander. The
 * CLI's own errors are the findings, and it is run once rather than per change.
 */
export const specValidation: RepoCheck = {
  name: 'spec-validation',
  blindSpot:
    'Runs the OpenSpec CLI over every active change; it cannot see a spec that validates and is wrong, and a change the CLI does not know about is invisible to it.',
  run(root) {
    const dir = join(root, 'openspec/changes')
    if (!existsSync(dir)) return []
    const bin = join(root, 'node_modules/.bin/openspec')
    const findings: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'archive') continue
      const run = spawnSync(existsSync(bin) ? bin : 'openspec', ['validate', entry.name, '--strict'], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, OPENSPEC_TELEMETRY: '0' },
      })
      if (run.status === 0) continue
      const text = `${run.stdout ?? ''}\n${run.stderr ?? ''}`
      const first = text
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l.includes('[ERROR]'))
      findings.push(
        `openspec/changes/${entry.name} does not validate strictly: ${(first ?? 'it does not validate').replace(/^✗\s*/, '')}`,
      )
    }
    return findings
  },
}
