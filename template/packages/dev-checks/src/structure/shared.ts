import { read, rel, walk, workspaceDirs } from '@{{project}}/dev-core'
import { join } from 'node:path'

/** A workspace package, as `package.json` declares it: `shipkit.layer` plus the flags checks read. */
export interface Pkg {
  name: string
  layer: string
  dir: string
  pure: boolean
  /** Copied from another codebase (`shipkit.ported`): the style checks skip it; the boundary checks do not. */
  ported: boolean
  note?: string
  exports?: Record<string, string>
}

/** Every package under `packages/`, `plugins/` and `apps/`. A manifest missing name or layer is a finding. */
export function loadPackages(root: string, findings: string[]): Pkg[] {
  const out: Pkg[] = []
  for (const group of ['packages', 'plugins', 'apps', 'engine', 'bench'] as const) {
    for (const dir of workspaceDirs(root, group)) {
      const json = JSON.parse(read(join(dir, 'package.json'))) as {
        name?: string
        shipkit?: { layer?: string; pure?: boolean; ported?: unknown; note?: string }
        exports?: Record<string, string>
      }
      const layer = json.shipkit?.layer
      if (!json.name || !layer) {
        findings.push(
          `${rel(root, dir)}/package.json needs "name" and "shipkit.layer" (L0|L1|L2|L3|L4|agent|plugin|dev|app|out).`,
        )
        continue
      }
      const pkg: Pkg = {
        name: json.name,
        layer,
        dir,
        pure: json.shipkit?.pure === true,
        ported: typeof json.shipkit?.ported === 'string',
      }
      const note = json.shipkit?.note
      if (typeof note === 'string') pkg.note = note
      if (json.exports) pkg.exports = json.exports
      out.push(pkg)
    }
  }
  return out
}

/** Every module specifier a source file imports: static, side-effect and dynamic. */
export function importSpecifiers(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) if (m[1]) out.push(m[1])
  for (const m of text.matchAll(/\bimport\s+['"]([^'"]+)['"]/g)) if (m[1]) out.push(m[1])
  for (const m of text.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) if (m[1]) out.push(m[1])
  return out
}

export const isRelative = (spec: string): boolean => spec.startsWith('.')

export const shortName = (name: string): string => name.replace(/^@{{project}}\//, '')

/** The agent subsystem family: `agent-*` packages and the `agent-*` Workers (the bounded context in adr-043). */
export const isAgentFamily = (name: string): boolean => shortName(name).startsWith('agent-')

/** Production source files only: a feature's worker test is expected to reach the bindings. */
export function sourceFiles(dir: string): string[] {
  return walk(join(dir, 'src')).filter((f) => /\.tsx?$/.test(f) && !/\.(test|spec)\.tsx?$/.test(f))
}
