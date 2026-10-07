// @{{project}}/dev-checks/structure/domains — the domain module guards (add-the-module-architecture): one
// capability folder per domain, one public surface, purity, and a test. The baseline records the packages
// the migration has not reached, one file per family, and it only shrinks.

import type { RepoCheck } from '@{{project}}/dev-core'
import { isPorted, read, rel, walk } from '@{{project}}/dev-core'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { loadPackages, type Pkg, sourceFiles } from './shared'

const BASELINE = 'scripts/module-baseline/domains.json'

interface DomainBaseline {
  anatomy?: string[]
  purity?: string[]
  test?: string[]
}

function baseline(root: string): DomainBaseline {
  const file = join(root, BASELINE)
  if (!existsSync(file)) return {}
  return JSON.parse(read(file)) as DomainBaseline
}

const shortName = (p: Pkg): string => p.name.replace('@{{project}}/', '')
const isDomain = (p: Pkg): boolean => p.name.startsWith('@{{project}}/domain-')
const dirsIn = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : []

/** The clock, randomness, the network, the environment and the runtime are a domain's four impurities. */
const IMPURE = /\bDate\.now\b|\bnew Date\b|\bMath\.random\b|\bfetch\s*\(|process\.env|cloudflare:|from 'node:/
/** A domain imports `contracts` and relative modules; anything else is another layer's idea. */
const FOREIGN = /from '(@{{project}}\/(?!contracts)[a-z0-9-]+|cloudflare:|node:)/

export const domainAnatomy: RepoCheck = {
  name: 'domain-anatomy',
  blindSpot:
    'Reads a domain package for an index, a capability folder and stray files at `src/` root; it cannot tell whether the folders are the right capabilities, only that the behaviour is not a flat pile. A baselined package is excused entirely.',
  run(root) {
    const findings: string[] = []
    const exempt = new Set(baseline(root).anatomy ?? [])
    for (const p of loadPackages(root, findings)) {
      if (!isDomain(p) || isPorted(p.dir) || exempt.has(shortName(p))) continue
      const src = join(p.dir, 'src')
      const name = shortName(p)
      if (!existsSync(join(src, 'index.ts')))
        findings.push(`${name}: no src/index.ts; a domain exposes exactly one surface.`)
      if (dirsIn(src).length === 0)
        findings.push(`${name}: src/ holds no capability folder; group the behaviour by capability.`)
      for (const entry of existsSync(src) ? readdirSync(src, { withFileTypes: true }) : [])
        if (
          entry.isFile() &&
          entry.name.endsWith('.ts') &&
          entry.name !== 'index.ts' &&
          !entry.name.endsWith('.test.ts')
        )
          findings.push(
            `${rel(root, join(src, entry.name))}: a domain's behaviour belongs in a capability folder, not beside index.ts.`,
          )
    }
    return findings
  },
}

export const domainPurity: RepoCheck = {
  name: 'domain-purity',
  blindSpot:
    'Matches text for the clock, randomness, the network, the environment and the runtime, and for an import that is not `contracts`; it cannot see a global reached without an import, a value injected as a parameter that is itself impure, or a relative module outside the package.',
  run(root) {
    const findings: string[] = []
    const exempt = new Set(baseline(root).purity ?? [])
    for (const p of loadPackages(root, findings)) {
      if (!isDomain(p) || isPorted(p.dir) || exempt.has(shortName(p))) continue
      for (const file of sourceFiles(p.dir)) {
        const text = read(file).replace(/\/\/.*$/gm, '')
        if (IMPURE.test(text))
          findings.push(`${rel(root, file)}: a domain is pure; take the clock or the value as a parameter.`)
        else if (FOREIGN.test(text))
          findings.push(`${rel(root, file)}: a domain imports contracts and relative modules only.`)
      }
    }
    return findings
  },
}

export const domainHasTest: RepoCheck = {
  name: 'domain-has-test',
  blindSpot:
    'Proves a domain has at least one test file; it cannot tell whether the test holds the capability or one trivial line. A baselined package is excused.',
  run(root) {
    const findings: string[] = []
    const exempt = new Set(baseline(root).test ?? [])
    for (const p of loadPackages(root, findings)) {
      if (!isDomain(p) || isPorted(p.dir) || exempt.has(shortName(p))) continue
      const tests = walk(join(p.dir, 'src')).filter((file) => /\.test\.tsx?$/.test(file))
      if (tests.length === 0) findings.push(`${shortName(p)}: no test; a domain's behaviour is held by one.`)
    }
    return findings
  },
}
