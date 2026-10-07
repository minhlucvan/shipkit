import type { RepoCheck } from '@{{project}}/dev-core'
import { isPorted, rel, walk, workspaceDirs } from '@{{project}}/dev-core'
import { basename, join } from 'node:path'

const TEST_FILE = /\.(test|spec)\.tsx?$/
const ALLOWED = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*?\.(worker\.|contract\.)?test\.tsx?$/

export const testNaming: RepoCheck = {
  name: 'test-naming',
  blindSpot:
    'Checks file names only. A correctly named file can still contain no assertions, and a file the vitest globs do not match is caught only if it looks like a test.',
  run(root) {
    const findings: string[] = []
    const ported = ['apps', 'packages', 'plugins'].flatMap((g) =>
      workspaceDirs(root, g as 'apps')
        .filter(isPorted)
        .map((d) => `${rel(root, d)}/`),
    )
    for (const group of ['apps', 'packages', 'plugins', 'scripts']) {
      for (const file of walk(join(root, group))) {
        const r = rel(root, file)
        if (ported.some((p) => r.startsWith(p))) continue
        const base = basename(file)
        if (/(^|\/)__tests__\//.test(r)) {
          findings.push(`${r}: tests sit beside the code, not in __tests__.`)
          continue
        }
        if (!TEST_FILE.test(base)) continue
        if (base.startsWith('index.'))
          findings.push(`${r}: never name a test index.*; it collides with the module entry.`)
        else if (!ALLOWED.test(base))
          findings.push(`${r}: use <name>.test.ts, <name>.worker.test.ts or <name>.contract.test.ts.`)
      }
    }
    return findings
  },
}
