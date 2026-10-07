// @{{project}}/dev-checks/structure/modules — the module guards (add-the-module-architecture): one owner per
// page path, a bound component for every declared page, an enablement key that exists, a contribution that
// targets a declared slot, and a server half that stays an adapter.

import type { RepoCheck } from '@{{project}}/dev-core'
import { isPorted, read, rel, walk } from '@{{project}}/dev-core'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { featureServerThin } from './server-thin'
import { loadPackages } from './shared'

const CONFIG_SRC = 'packages/config/src'

/** One feature's descriptor, as text: the guards read what a module declares, not what it imports. */
interface Module {
  name: string
  dir: string
  text: string
}

function modules(root: string, findings: string[]): Module[] {
  const out: Module[] = []
  for (const p of loadPackages(root, findings)) {
    if (
      !p.name.startsWith('@{{project}}/feature-') ||
      p.name === '@{{project}}/feature-core' ||
      isPorted(p.dir)
    )
      continue
    const file = join(p.dir, 'src/descriptor.ts')
    if (!existsSync(file)) continue
    out.push({ name: p.name.replace('@{{project}}/', ''), dir: p.dir, text: read(file) })
  }
  return out
}

/**
 * The text of one descriptor field: from `key:` to the next two-space field. Line-anchored on purpose — a
 * page path contains `]` (`/w/[slug]/inbox`), so a bracket-matching regex would stop at the slug.
 */
function field(text: string, key: string): string {
  const at = text.search(new RegExp(`^[ \\t]*${key}:`, 'm'))
  if (at < 0) return ''
  const rest = text.slice(at)
  const next = rest.slice(1).search(/^[ \t]{2}[a-zA-Z]+:/m)
  return next < 0 ? rest : rest.slice(0, next + 1)
}

/** The quoted items of a field, e.g. `provides: ['inbox.aside']`. */
function quoted(text: string, key: string, pattern: RegExp): string[] {
  return [...field(text, key).matchAll(pattern)].map((match) => match[1] as string)
}

const pagePaths = (text: string): string[] => quoted(text, 'pages', /path:\s*'([^']+)'/g)
const pageIds = (text: string): string[] => quoted(text, 'pages', /id:\s*'([^']+)'/g)
const provides = (text: string): string[] => quoted(text, 'provides', /'([^']+)'/g)
const contributes = (text: string): string[] => quoted(text, 'contributes', /slot:\s*'([^']+)'/g)

export const pageRegistry: RepoCheck = {
  name: 'page-registry',
  blindSpot:
    'Reads each feature descriptor as text for its declared page paths and ids, and looks for the id in the package’s `src/web`; it cannot tell whether the bound component renders the page the title promises, and a path assembled at runtime is invisible.',
  run(root) {
    const findings: string[] = []
    const seen = new Map<string, string>()
    for (const module of modules(root, findings)) {
      const web = walk(join(module.dir, 'src/web'))
        .filter((file) => /\.tsx?$/.test(file))
        .map((file) => read(file))
        .join('\n')
      for (const path of pagePaths(module.text)) {
        const owner = seen.get(path)
        if (owner) findings.push(`${path}: declared by ${owner} and ${module.name}; one route has one owner.`)
        else seen.set(path, module.name)
      }
      for (const id of pageIds(module.text))
        if (!web.includes(`id: '${id}'`))
          findings.push(`${module.name}: page "${id}" is declared but ./web binds no component to it.`)
    }
    return findings
  },
}

/** Every key the settings catalogue and the environment registry declare. */
function declaredKeys(root: string): Set<string> {
  const out = new Set<string>()
  for (const file of walk(join(root, CONFIG_SRC))) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue
    for (const match of read(file).matchAll(/\b(?:key|name):\s*'([a-z][a-zA-Z0-9._-]*)'/g))
      if (match[1]) out.add(match[1])
  }
  return out
}

export const moduleEnablement: RepoCheck = {
  name: 'module-enablement',
  blindSpot:
    'Matches a module’s `enabledBy` key against the settings catalogue and the env registry by text; it cannot tell whether the value is ever read at runtime, or whether the setting is the one the module meant.',
  run(root) {
    const findings: string[] = []
    const keys = declaredKeys(root)
    for (const module of modules(root, findings))
      for (const match of module.text.matchAll(/enabledBy:\s*'([^']+)'/g)) {
        const key = match[1] as string
        if (!keys.has(key))
          findings.push(
            `${module.name}: enabledBy "${key}" names no setting and no env var; declare it in @{{project}}/config.`,
          )
      }
    return findings
  },
}

export const extensionSlots: RepoCheck = {
  name: 'extension-slots',
  blindSpot:
    'Reads `provides` and `contributes` from the descriptors as text; it cannot tell whether a filled slot is rendered, whether a declared slot is worth opening, or whether the provider is mounted in the app that renders the contributor.',
  run(root) {
    const findings: string[] = []
    const mods = modules(root, findings)
    const open = new Set(mods.flatMap((module) => provides(module.text)))
    for (const module of mods)
      for (const slot of contributes(module.text))
        if (!open.has(slot))
          findings.push(`${module.name}: contributes to "${slot}", which no mounted module provides.`)
    return findings
  },
}

export { featureServerThin }

const APP_ROUTES = 'apps/web/src/app'
const ADAPTER_LINES = 15
/** The design gate resolves a board to this literal file, so a registered route keeps one (design D2). */
const routeFile = (root: string, path: string): string =>
  join(root, APP_ROUTES, path.replace(/^\//, ''), 'page.tsx')

export const pageAdapter: RepoCheck = {
  name: 'page-adapter',
  blindSpot:
    'Checks the route file of every page the descriptors register: that it exists, is at most 15 lines, and does not read data, hold markup or import another feature’s `./web`. It cannot see the rendering it delegates to, and a page a feature has not declared yet is not checked at all.',
  run(root) {
    const findings: string[] = []
    for (const module of modules(root, findings)) {
      const web = walk(join(module.dir, 'src/web'))
        .filter((file) => /\.tsx?$/.test(file))
        .map((file) => read(file))
        .join('\n')
      for (const path of pagePaths(module.text)) {
        const file = routeFile(root, path)
        const key = rel(root, file)
        if (!existsSync(file)) {
          findings.push(`${module.name} declares ${path} and ${key} does not exist; add the adapter line.`)
          continue
        }
        const text = read(file)
        const lines = text.split('\n').length
        if (lines > ADAPTER_LINES)
          findings.push(`${key} is ${lines} lines; a route file is an adapter over the table, not a screen.`)
        if (/\bfetch\s*\(/.test(text))
          findings.push(`${key} reads data; the page does, the adapter does not.`)
        if (/@{{project}}\/feature-[a-z0-9-]+\/web/.test(text))
          findings.push(`${key} imports a feature's ./web; the table binds the page, the adapter does not.`)
      }
    }
    return findings
  },
}

/** One module, as `pnpm modules` prints it and a tool reads it. */
export interface ModuleReport {
  id: string
  note: string
  mounts: readonly string[]
  pages: { path: string; title: string; auth: boolean }[]
  enabledBy?: string
  requires: readonly string[]
  provides: readonly string[]
  contributes: readonly string[]
  tests: string[]
  guards: string[]
}

/** The enablement key a descriptor declares, or `undefined` when it declares none. */
const enabledByKey = (text: string): string | undefined => /enabledBy:\s*'([^']+)'/.exec(text)?.[1]

/** One page a descriptor declares — structurally, what `feature-core`'s `PageRef` carries. */
interface DescriptorPage {
  path: string
  title: string
  auth: boolean | undefined
}

/**
 * The descriptor fields the inspector reads: canonical when the file imports, text-extracted when it does
 * not. Narrower than `feature-core`'s `FeatureDescriptor` so the inspector need not depend on the package.
 */
interface Descriptor {
  id: string
  note: string | undefined
  mounts: readonly string[] | undefined
  pages: readonly DescriptorPage[] | undefined
  enabledBy: string | undefined
  requires: readonly string[] | undefined
  provides: readonly string[] | undefined
  contributes: readonly { slot: string }[] | undefined
}

interface DescriptorEntry {
  module: Descriptor
  page: DescriptorPage
}

/** A `defineFeature` result: an id plus the required `routes`/`nav` arrays the MCP companion lacks. */
function isDescriptor(value: unknown): value is Descriptor {
  const candidate = value as Record<string, unknown> | null
  return (
    typeof candidate?.id === 'string' && Array.isArray(candidate?.routes) && Array.isArray(candidate?.nav)
  )
}

const requireHere = createRequire(import.meta.url)

/**
 * The descriptor a package declares, imported under `tsx` (design D9). A miss — the three-line scaffold, or
 * a tree the loader cannot read — returns `undefined`, so the caller falls back to the text.
 */
function importedDescriptor(dir: string): Descriptor | undefined {
  try {
    const loaded = requireHere(join(dir, 'src/descriptor.ts')) as Record<string, unknown>
    return Object.values(loaded).find(isDescriptor)
  } catch {
    return undefined
  }
}

/** The descriptor's own field, indented two spaces inside `defineFeature({` — never a nested example. */
function rootField(text: string, key: string): string | undefined {
  return new RegExp(`^ {2}${key}:\\s*'([^']+)'`, 'm').exec(text)?.[1]
}

/** A descriptor read from the text, for a scaffold or a tree the loader cannot read. */
function textDescriptor(module: Module): Descriptor {
  const paths = pagePaths(module.text)
  const titles = quoted(module.text, 'pages', /title:\s*'([^']+)'/g)
  return {
    id: rootField(module.text, 'id') ?? module.name,
    note: rootField(module.text, 'note') ?? '',
    mounts: quoted(module.text, 'mounts', /'([^']+)'/g),
    pages: paths.map((path, index) => ({ path, title: titles[index] ?? '', auth: undefined })),
    enabledBy: enabledByKey(module.text),
    requires: quoted(module.text, 'requires', /'([^']+)'/g),
    provides: provides(module.text),
    contributes: contributes(module.text).map((slot) => ({ slot })),
  }
}

/** `feature-core`'s page join when the package is reachable, the descriptors' own pages when it is not. */
function pageEntries(root: string, descriptors: Descriptor[]): DescriptorEntry[] {
  const own = descriptors.flatMap((descriptor) =>
    (descriptor.pages ?? []).map((page) => ({ module: descriptor, page })),
  )
  try {
    const registry = requireHere(join(root, 'packages/feature-core/src/index.ts')) as Record<string, unknown>
    const pagesFor = registry.pagesFor as ((mods: Descriptor[]) => DescriptorEntry[]) | undefined
    return pagesFor?.(descriptors) ?? own
  } catch {
    return own
  }
}

/** What a module declares, with the guard findings that name it: the inspector's data (M25 MA2). */
export function moduleReports(root: string): ModuleReport[] {
  const findings: string[] = []
  const all = modules(root, findings)
  const descriptors = all.map((module) => importedDescriptor(module.dir) ?? textDescriptor(module))
  const routeKeys = new Map<Descriptor, string[]>()
  for (const { module: descriptor, page } of pageEntries(root, descriptors)) {
    const keys = routeKeys.get(descriptor) ?? []
    keys.push(rel(root, routeFile(root, page.path)))
    routeKeys.set(descriptor, keys)
  }
  const guardNames = [
    pageRegistry.run(root, { generate: false }),
    pageAdapter.run(root, { generate: false }),
    moduleEnablement.run(root, { generate: false }),
    extensionSlots.run(root, { generate: false }),
    featureServerThin.run(root, { generate: false }),
  ].flat()
  return all.map((module, index) => {
    const descriptor = descriptors[index] as Descriptor
    const { note = '', mounts = [], pages = [], requires = [], provides = [], contributes = [] } = descriptor
    const keys = routeKeys.get(descriptor) ?? []
    const names = (finding: string): boolean =>
      finding.includes(module.name) ||
      finding.includes(descriptor.id) ||
      keys.some((key) => finding.includes(key))
    return {
      id: descriptor.id,
      note,
      mounts,
      pages: pages.map((page) => ({ path: page.path, title: page.title, auth: page.auth ?? true })),
      ...(descriptor.enabledBy === undefined ? {} : { enabledBy: descriptor.enabledBy }),
      requires,
      provides,
      contributes: contributes.map((contribution) => contribution.slot),
      tests: walk(join(module.dir, 'src'))
        .filter((file) => /\.test\.tsx?$/.test(file))
        .map((file) => rel(root, file)),
      guards: guardNames.filter(names),
    }
  })
}
