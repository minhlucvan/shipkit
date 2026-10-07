import type { RepoCheck } from '@{{project}}/dev-core'
import { read, rel, walk } from '@{{project}}/dev-core'
import { join } from 'node:path'
import { importSpecifiers, isRelative, loadPackages, shortName, sourceFiles } from './shared'

const CF_MODULE = /^(cloudflare:|@cloudflare\/|wrangler$)/
const CF_TYPE =
  /\b(D1Database|D1PreparedStatement|R2Bucket|R2ObjectBody|KVNamespace|DurableObjectState|DurableObjectStorage|DurableObjectNamespace|ExecutionContext|ScheduledEvent|ScheduledController|MessageBatch|WorkflowEntrypoint|WorkflowStep|WorkflowEvent)\b/

/**
 * The subject is production `src/**` outside the dev domain: this rule keeps the **product** from touching a
 * Cloudflare binding in a second place, and it matches binding type names in raw text — including the names in
 * its own `CF_TYPE` regex once the check is a package. `dev-*` is the repository's own tooling, and `scripts/`
 * was never in its reach (`add-dev-tracker-package`, `add-dev-checks-package`).
 */
export const infraMonopoly: RepoCheck = {
  name: 'infra-monopoly',
  blindSpot:
    'Matches a module specifier or a binding type name in production src/** outside the dev domain; a type re-exported through a barrel, or reached through a string, is invisible to it, and a dev-* package that genuinely named Cloudflare would not be reported.',
  run(root) {
    const findings: string[] = []
    for (const p of loadPackages(root, [])) {
      if (p.layer === 'app' || p.layer === 'dev' || shortName(p.name).startsWith('infra-')) continue
      for (const file of sourceFiles(p.dir)) {
        const text = read(file)
        for (const spec of importSpecifiers(text)) {
          if (CF_MODULE.test(spec))
            findings.push(
              `${rel(root, file)}: ${p.name} imports ${spec}; only infra-* and apps touch Cloudflare.`,
            )
        }
        const type = CF_TYPE.exec(text)
        if (type?.[1])
          findings.push(
            `${rel(root, file)}: ${p.name} names ${type[1]}; only infra-* and apps touch Cloudflare.`,
          )
      }
    }
    return findings
  },
}

export const cliOffline: RepoCheck = {
  name: 'cli-offline',
  blindSpot:
    'Trusts the "pure" flag on a package manifest; a package flagged pure whose own dependency is not pure is invisible to it.',
  run(root) {
    const findings: string[] = []
    const pkgs = loadPackages(root, [])
    const cli = pkgs.find((p) => p.layer === 'app' && shortName(p.name) === 'cli')
    if (!cli) return findings
    const byName = new Map(pkgs.map((p) => [p.name, p]))
    for (const file of walk(join(cli.dir, 'src'))) {
      if (!/\.tsx?$/.test(file)) continue
      for (const spec of importSpecifiers(read(file))) {
        if (!spec.startsWith('@{{project}}/')) continue
        const dep = byName.get(spec)
        if (!dep?.pure)
          findings.push(`${rel(root, file)}: the CLI imports ${spec}, which is not flagged "pure": true.`)
      }
    }
    return findings
  },
}

export const contractsPurity: RepoCheck = {
  name: 'contracts-purity',
  blindSpot:
    'Reads import specifiers in production src/**; it cannot see a global reached without an import, and it allows any relative module and any @{{project}}/engine-* re-export, because the engine sits below the platform.',
  run(root) {
    const findings: string[] = []
    for (const p of loadPackages(root, [])) {
      const short = shortName(p.name)
      if (short !== 'contracts' && short !== 'config') continue
      for (const file of sourceFiles(p.dir)) {
        for (const spec of importSpecifiers(read(file))) {
          if (spec === 'zod' || isRelative(spec) || spec.startsWith('@{{project}}/engine-')) continue
          findings.push(
            `${rel(root, file)}: ${p.name} imports ${spec}; L0 imports only zod and relative modules.`,
          )
        }
      }
    }
    return findings
  },
}
