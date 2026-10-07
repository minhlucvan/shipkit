// @{{project}}/dev-checks/structure/server-thin — the adapter budget for a feature's server half
// (add-the-module-architecture). It warns, with a baseline that only shrinks: pure logic that belongs in a
// domain can sit under the budget, so the rule advises rather than blocks until MA5/MA6 move it.

import type { RepoCheck } from '@{{project}}/dev-core'
import { isPorted, read, rel, walk } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { loadPackages } from './shared'

const BASELINE = 'scripts/module-baseline/server-thin.json'
const SERVER_LINES = 150

export const featureServerThin: RepoCheck = {
  name: 'feature-server-thin',
  mode: 'warn',
  blindSpot:
    'Counts lines of a feature’s `src/server` files against a budget and a baseline that only shrinks; it cannot tell an adapter from a small piece of business logic, so the budget advises rather than blocking, and pure logic that belongs in a domain can sit under it.',
  run(root) {
    const findings: string[] = []
    const file = join(root, BASELINE)
    const baseline = existsSync(file) ? (JSON.parse(read(file)) as { files?: Record<string, number> }) : {}
    const rows = baseline.files ?? {}
    for (const p of loadPackages(root, findings)) {
      const isFeature = p.name.startsWith('@{{project}}/feature-') && p.name !== '@{{project}}/feature-core'
      if (!isFeature || isPorted(p.dir)) continue
      const sources = walk(join(p.dir, 'src/server')).filter(
        (path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path),
      )
      for (const source of sources) {
        const key = rel(root, source)
        const lines = read(source).split('\n').length
        const allowed = rows[key]
        if (allowed === undefined && lines > SERVER_LINES)
          findings.push(
            `${key} is ${lines} lines; a feature's server half is an adapter, not a home for logic.`,
          )
        else if (allowed !== undefined && lines > allowed)
          findings.push(
            `${key} is ${lines} lines, over its baseline of ${allowed}; the baseline only shrinks.`,
          )
        else if (allowed !== undefined && lines <= SERVER_LINES)
          findings.push(
            `remove ${key} from the baseline: it is ${lines} lines, inside the ${SERVER_LINES}-line budget.`,
          )
      }
    }
    return findings
  },
}
