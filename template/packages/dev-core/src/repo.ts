import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const SKIP = new Set([
  'node_modules',
  '.git',
  '.turbo',
  'dist',
  '.wrangler',
  '.features-gen',
  'reports',
  '.obsidian',
  // Lane clones and linked worktrees: each is a whole copy of this repository, so a walk must never descend into one.
  'workspaces',
  '.worktrees',
])

/** Every file under `dir` (absolute paths), skipping dependency and build directories. */
export function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

export const rel = (root: string, file: string): string => relative(root, file)

export function read(file: string): string {
  return readFileSync(file, 'utf8')
}

/** Immediate subdirectories of `dir` that contain a package.json. */
export type WorkspaceGroup = 'apps' | 'packages' | 'plugins' | 'engine' | 'bench'

/**
 * Package directories in a workspace group. The parents hold one directory per package; bench is a single
 * package at the root.
 */
export function workspaceDirs(root: string, group: WorkspaceGroup): string[] {
  const base = join(root, group)
  if (!existsSync(base)) return []
  if (group === 'bench') return existsSync(join(base, 'package.json')) ? [base] : []
  return readdirSync(base)
    .map((n) => join(base, n))
    .filter((d) => existsSync(join(d, 'package.json')))
}

/**
 * A package ported from another codebase carries `"shipkit": { "ported": "<origin>" }`. Its internals keep the origin's
 * conventions (test layout, file size, where a shape lives), so the style checks skip it; the boundary checks do not.
 */
export function isPorted(dir: string): boolean {
  const manifest = join(dir, 'package.json')
  if (!existsSync(manifest)) return false
  const json = JSON.parse(readFileSync(manifest, 'utf8')) as { shipkit?: { ported?: unknown } }
  return typeof json.shipkit?.ported === 'string'
}

/** Front-matter as a flat key -> raw string map. Returns null when the file has none. */
export function frontmatter(text: string): Record<string, string> | null {
  const m = /^---\n([\s\S]*?)\n---/.exec(text)
  if (!m?.[1]) return null
  const out: Record<string, string> = {}
  for (const line of m[1].split('\n')) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line)
    if (kv?.[1] !== undefined) out[kv[1]] = (kv[2] ?? '').trim().replace(/^"(.*)"$/, '$1')
  }
  return out
}
