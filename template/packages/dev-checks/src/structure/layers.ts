import type { RepoCheck } from '@{{project}}/dev-core'
import { read, rel, walk } from '@{{project}}/dev-core'
import { basename, join } from 'node:path'
import { isAgentFamily, loadPackages, type Pkg, shortName, sourceFiles } from './shared'

const RANK: Record<string, number> = { L0: 0, L1: 1, L2: 2, L3: 3, L4: 4 }
/** The rank of a `feature-*` package. Kept as a number so `noUncheckedIndexedAccess` stays happy. */
const L4 = 4

/**
 * The one allowed same-layer edge (ADR-023): `web-ui` is the base of L2's web side, so a `web-*` package
 * may import it. A `domain-*` package may not, and `web-ui` may not import anything at L2 either.
 */
const webUiBase = (p: Pkg, target: string): boolean =>
  target === '@{{project}}/web-ui' && p.name.startsWith('@{{project}}/web-')

export const layerBoundaries: RepoCheck = {
  name: 'layer-boundaries',
  blindSpot:
    'Reads literal import specifiers in src/**; a dynamic import built from a variable, or a dependency declared but never imported, is invisible to it. The single same-layer edge it allows — a web-* package importing @{{project}}/web-ui (ADR-023) — is hard-coded here, so a second one would need a second exception rather than a rule.',
  run(root) {
    const findings: string[] = []
    const pkgs = loadPackages(root, findings)
    const byName = new Map(pkgs.map((p) => [p.name, p]))
    for (const p of pkgs) {
      const seen = new Set<string>()
      for (const file of walk(join(p.dir, 'src'))) {
        if (!/\.tsx?$/.test(file)) continue
        for (const m of read(file).matchAll(/from\s+['"](@{{project}}\/[a-z0-9-]+)/g)) {
          const target = m[1]
          if (!target || target === p.name || seen.has(target)) continue
          seen.add(target)
          const dep = byName.get(target)
          if (!dep) continue
          if (dep.layer === 'app') findings.push(`${p.name} imports app ${target}; nothing imports an app.`)
          else if (p.layer === 'plugin') {
            if (target !== '@{{project}}/contracts')
              findings.push(`plugin ${p.name} imports ${target}; plugins import @{{project}}/contracts only.`)
          } else if (dep.layer === 'agent') {
            // An edge into the agent family is agent-isolation's (adr-043), not a layer-order question.
          } else if (dep.layer === 'dev' && p.layer !== 'dev') {
            // The dev domain is a top layer: it reads the repository, and nothing in the product reads it
            // (add-dev-domain-standard). `RANK` has no `dev`, so the rank rule below would catch this too,
            // with a message that does not name the rule.
            findings.push(
              `${p.name} imports ${target}; nothing outside the dev domain imports a dev-* package.`,
            )
          } else if (p.layer in RANK && !webUiBase(p, target)) {
            const mine = RANK[p.layer] as number
            const theirs = RANK[dep.layer]
            if (theirs === undefined || theirs >= mine) {
              if (mine === L4 && theirs === L4)
                findings.push(`${p.name} imports ${target}; a feature may not import another feature.`)
              else
                findings.push(
                  `${p.name} (${p.layer}) imports ${target} (${dep.layer}); a package may import only a strictly lower layer.`,
                )
            }
          }
        }
      }
    }
    return findings
  },
}

/** The layer a package's name prefix declares, or null when the name encodes no layer. */
function prefixLayer(name: string): string | null {
  const short = shortName(name)
  if (isAgentFamily(name)) return 'agent'
  if (short === 'contracts' || short === 'config') return 'L0'
  if (short === 'feature-core') return 'L3'
  if (short.startsWith('infra-')) return 'L1'
  if (short.startsWith('domain-') || short.startsWith('web-')) return 'L2'
  if (short.startsWith('feature-')) return 'L4'
  if (short.startsWith('dev-')) return 'dev'
  if (short.startsWith('connector-') || short.startsWith('adapter-')) return 'plugin'
  return null
}

export const packagePrefix: RepoCheck = {
  name: 'package-prefix',
  blindSpot:
    'Compares the manifest name with shipkit.layer; it cannot tell that a prefix nobody added to the table is the right one.',
  run(root) {
    const findings: string[] = []
    for (const p of loadPackages(root, findings)) {
      const manifest = `${rel(root, p.dir)}/package.json`
      const expected = prefixLayer(p.name)
      if (expected === null) {
        if (p.layer !== 'app' && p.layer !== 'out')
          findings.push(
            `${manifest}: ${p.name} has no layer prefix; use contracts|config, infra-, domain-, web-, feature-, dev- or connector-/adapter-, or declare layer "app" or "out".`,
          )
      } else if (expected === 'agent') {
        // The family's packages declare `agent`; its Workers (under apps/) declare `app`.
        const want = rel(root, p.dir).startsWith('apps/') ? 'app' : 'agent'
        if (p.layer !== want)
          findings.push(
            `${manifest}: ${p.name} declares layer ${p.layer} but its name prefix says agent (use ${want}).`,
          )
      } else if (expected !== p.layer) {
        findings.push(
          `${manifest}: ${p.name} declares layer ${p.layer} but its name prefix says ${expected}.`,
        )
      }
    }
    return findings
  },
}

/**
 * The web stack, pinned in one place: `web-store` owns shared browser state (Zustand), `web-auth` owns the
 * auth provider, and `apps/web` is Next.js on OpenNext (ADR-025, ADR-026, ADR-027).
 */
export const webStackPins: RepoCheck = {
  name: 'web-stack-pins',
  blindSpot:
    'Reads dependency specifiers and source file names: it proves a pin, a second state library or a `store.ts` exists, not that a store is shared state; a library reached transitively, or a store named something other than `store`, is invisible to it.',
  run(root) {
    const findings: string[] = []
    const pkgs = loadPackages(root, findings).filter((p) => !p.ported)
    const deps = new Map<string, { rel: string; deps: Record<string, string> }>()
    for (const p of pkgs) {
      const manifest = `${rel(root, p.dir)}/package.json`
      const json = JSON.parse(read(join(p.dir, 'package.json'))) as {
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
      }
      deps.set(p.name, { rel: manifest, deps: { ...json.dependencies, ...json.devDependencies } })
    }

    const pins = [
      { name: '@{{project}}/web-store', deps: ['zustand'] },
      { name: '@{{project}}/web-auth', deps: ['@clerk/react'] },
      { name: '@{{project}}/web', deps: ['next', '@opennextjs/cloudflare'] },
    ]
    for (const pin of pins) {
      const entry = deps.get(pin.name)
      if (!entry) {
        findings.push(`${pin.name} is missing; the web stack needs it (ADR-025, ADR-026, ADR-027).`)
        continue
      }
      for (const dep of pin.deps) {
        const version = entry.deps[dep]
        if (version === undefined) findings.push(`${entry.rel} must depend on ${dep} at an exact version.`)
        else if (!/^\d/.test(version))
          findings.push(`${entry.rel}: ${dep} is "${version}" — pin an exact version (no range).`)
      }
    }

    const stateLibs = new Set([
      'zustand',
      'redux',
      'react-redux',
      '@reduxjs/toolkit',
      'jotai',
      'valtio',
      'mobx',
      'mobx-react',
      'recoil',
      '@tanstack/store',
      '@tanstack/react-store',
      'effector',
      'nanostores',
    ])
    for (const p of pkgs) {
      const sibling = p.name.startsWith('@{{project}}/web-') && p.name !== '@{{project}}/web-store'
      const libraryCandidate = sibling || p.layer === 'L4' || p.layer === 'app'
      const moduleCandidate = sibling || p.layer === 'app'
      if (!libraryCandidate && !moduleCandidate) continue
      const entry = deps.get(p.name)
      if (entry && libraryCandidate) {
        for (const dep of Object.keys(entry.deps)) {
          if (stateLibs.has(dep))
            findings.push(
              `${entry.rel}: ${dep} is a second state library — web-store is the one home for browser state.`,
            )
        }
      }
      if (!moduleCandidate) continue
      for (const file of sourceFiles(p.dir)) {
        const name = basename(file)
        if (name === 'store.ts' || name === 'store.tsx' || file.endsWith('/store/index.ts'))
          findings.push(
            `${rel(root, file)} is a second state module — web-store is the one home for browser state.`,
          )
      }
    }
    return findings
  },
}

/**
 * The infra-* packages that exist: each is L1, each maps to a Cloudflare primitive in
 * [[arch-cloudflare-primitives]], and no two claim the same primitive. It does not demand a package the platform
 * has not earned yet: the architecture gates platform code behind Probe 1 (adr-013).
 */
/** Each Cloudflare primitive in arch-cloudflare-primitives, and the L1 package that owns it (ADR-030). */
const MAPPED_PRIMITIVES: readonly { pkg: string; primitive: string }[] = [
  { pkg: 'infra-do', primitive: 'Durable Objects' },
  { pkg: 'infra-sandbox', primitive: 'Sandboxes/Containers' },
  { pkg: 'infra-workflows', primitive: 'Workflows' },
  { pkg: 'infra-r2', primitive: 'R2' },
  { pkg: 'infra-d1', primitive: 'D1' },
  { pkg: 'infra-queue', primitive: 'Queues' },
  { pkg: 'infra-kv', primitive: 'KV' },
  { pkg: 'infra-ai-gateway', primitive: 'AI Gateway' },
  { pkg: 'infra-analytics', primitive: 'Analytics Engine' },
]
export const infraPackages: RepoCheck = {
  name: 'infra-packages',
  blindSpot:
    'Reads a primitive-to-package table and the manifests: it proves each infra-* package that exists is L1 and claims one primitive, not that the binding is configured, that the package is used, or that the table still matches the architecture.',
  run(root) {
    const findings: string[] = []
    const pkgs = loadPackages(root, findings)
    const infra = pkgs.filter((p) => shortName(p.name).startsWith('infra-'))
    const claimed = new Map<string, string>()
    for (const p of infra) {
      const manifest = rel(root, p.dir) + '/package.json'
      const short = shortName(p.name)
      if (p.layer !== 'L1')
        findings.push(manifest + ': ' + p.name + ' declares layer ' + p.layer + '; an infra-* package is L1.')
      const mapped = MAPPED_PRIMITIVES.find((entry) => entry.pkg === short)
      if (!mapped) {
        findings.push(
          manifest +
            ': ' +
            short +
            ' has no primitive row in arch-cloudflare-primitives; add the row or rename the package.',
        )
        continue
      }
      const prior = claimed.get(mapped.primitive)
      if (prior)
        findings.push(
          manifest +
            ': ' +
            mapped.primitive +
            ' is already owned by ' +
            prior +
            '; one need, one primitive, one package.',
        )
      else claimed.set(mapped.primitive, short)
    }
    return findings
  },
}
