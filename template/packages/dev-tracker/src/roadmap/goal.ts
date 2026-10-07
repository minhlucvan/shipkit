import { read, walk } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { derive } from './derive'

const SECTIONS = [
  'Objective',
  'Run a wave',
  'Big picture and todo',
  'Definition of done',
  'Rules of engagement',
  'Wave log',
]
const BINARIES = [
  'install',
  'exec',
  'dlx',
  'add',
  'vitest',
  'tsc',
  'tsx',
  'biome',
  'wrangler',
  'playwright',
  'openspec',
]

function scripts(root: string, dir = ''): Set<string> {
  const f = join(root, dir, 'package.json')
  if (!existsSync(f)) return new Set()
  return new Set(Object.keys((JSON.parse(read(f)) as { scripts?: Record<string, string> }).scripts ?? {}))
}

function wikiNames(root: string): Set<string> {
  return new Set(
    walk(join(root, 'docs'))
      .filter((f) => f.endsWith('.md'))
      .map((f) => basename(f, '.md')),
  )
}

export function goal(root: string): string[] {
  const file = join(root, 'GOAL.md')
  if (!existsSync(file)) return []
  const text = read(file)
  const out: string[] = []
  for (const s of SECTIONS)
    if (!new RegExp(`^## ${s}\\b`, 'm').test(text)) out.push(`GOAL.md: missing the "## ${s}" section.`)
  for (const m of text.matchAll(/`pnpm (?:-C (\S+) )?([\w:.-]+)/g)) {
    const dir = m[1] ?? ''
    const word = m[2] ?? ''
    if (!scripts(root, dir).has(word) && !BINARIES.includes(word))
      out.push(`GOAL.md: names pnpm ${dir ? `-C ${dir} ` : ''}${word}, which is not a package.json script.`)
  }
  const t = derive(root)
  const open = t.changes.some((c) => c.status !== 'done' && c.status !== 'parked')
  const status = /\*\*Status:\*\*([^\n]*)/.exec(text)?.[1] ?? ''
  if (t.changes.length > 0 && open && /\b(complete|completed|finished)\b/i.test(status))
    out.push('GOAL.md: status says complete while roadmap changes remain.')
  if (t.changes.length > 0 && !open && !/\b(complete|completed|finished)\b/i.test(status))
    out.push('GOAL.md: every change is done or parked but the status does not say complete.')
  const dates = [...(text.split(/^## Wave log/m)[1] ?? '').matchAll(/^### (\d{4}-\d{2}-\d{2})/gm)].map(
    (m) => m[1] ?? '',
  )
  if (dates.some((d, i) => i > 0 && d > (dates[i - 1] ?? '')))
    out.push('GOAL.md: the wave log is not newest first.')
  for (const m of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    const target = m[1] ?? ''
    if (/^(https?:|mailto:)/.test(target)) continue
    if (!existsSync(resolve(dirname(file), target)))
      out.push(`GOAL.md: links to ${target}, which does not exist.`)
  }
  const names = wikiNames(root)
  for (const m of text.matchAll(/\[\[([^\]|#]+)/g)) {
    const n = (m[1] ?? '').trim()
    if (n && !names.has(n)) out.push(`GOAL.md: broken link [[${n}]].`)
  }
  return out
}
