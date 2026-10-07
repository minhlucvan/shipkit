import { read, walk } from '@{{project}}/dev-core'
import { existsSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

/**
 * The knowledge beside the code (add-compounding-knowledge). A `KNOWLEDGE.md` sits at a package, app or directory
 * root and holds one `## ` entry per trap: a symptom, the rule, the evidence and the date it was last confirmed,
 * with its hit count. It is **pulled** by the brief of the wave that touches the path, never preloaded, so boot
 * tokens do not grow. `learning` owns the budget and the two-hit escalation; this module owns the parse and the read.
 */
export interface TrapEntry {
  /** The repo-relative `KNOWLEDGE.md` the entry came from. */
  file: string
  /** The `## ` heading, usually the lesson id and the symptom. */
  title: string
  symptom: string
  rule: string
  evidence: string
  /** The date it was last confirmed, `YYYY-MM-DD`. */
  confirmed: string
  /** How many times it has been confirmed; `NaN` when the field is missing or not a number. */
  hits: number
  /** The check or test it was promoted to; empty while it is still an entry. */
  promoted: string
}

const NAME = 'KNOWLEDGE.md'
const FIELD = /^- \*\*(Symptom|Rule|Evidence|Confirmed|Hits|Promoted):\*\*[ \t]*(.*)$/gm

function fields(body: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of body.matchAll(FIELD)) out[m[1] ?? ''] = (m[2] ?? '').trim()
  return out
}

/** Every entry in one `KNOWLEDGE.md`, in file order. A `## ` section without any known field is not an entry. */
export function knowledgeEntries(root: string, file: string): TrapEntry[] {
  const abs = join(root, file)
  if (!existsSync(abs)) return []
  const out: TrapEntry[] = []
  for (const part of read(abs).split(/^## /m).slice(1)) {
    const nl = part.indexOf('\n')
    const title = (nl === -1 ? part : part.slice(0, nl)).trim()
    const f = fields(nl === -1 ? '' : part.slice(nl + 1))
    if (!f.Symptom && !f.Rule && !f.Evidence && !f.Confirmed && !f.Hits) continue
    out.push({
      file,
      title,
      symptom: f.Symptom ?? '',
      rule: f.Rule ?? '',
      evidence: f.Evidence ?? '',
      confirmed: f.Confirmed ?? '',
      hits: Number.parseInt(f.Hits ?? '', 10),
      promoted: f.Promoted ?? '',
    })
  }
  return out
}

/** Every `KNOWLEDGE.md` in the tree, repo-relative and sorted. A linked worktree under `.claude/` is a copy, not this tree. */
export function knowledgeFilesIn(root: string): string[] {
  return walk(root)
    .filter((f) => f.endsWith(sep + NAME))
    .map((f) => relative(root, f))
    .filter((f) => !f.startsWith('.claude' + sep) && !f.includes(sep + '.claude' + sep))
    .sort()
}

/** The `KNOWLEDGE.md` a touch reaches: the nearest one at or above the path, stopping at its package/app root. */
function knowledgeFileFor(root: string, touch: string): string {
  const rel = touch.replace(/^\.?\//, '').replace(/\/+$/, '')
  const abs = resolve(root, rel)
  const dir0 = existsSync(abs) ? (statSync(abs).isDirectory() ? abs : dirname(abs)) : abs
  const base = resolve(root)
  let dir = dir0
  while (dir === base || dir.startsWith(base + sep)) {
    const file = join(dir, NAME)
    if (existsSync(file)) return relative(base, file)
    if (dir === base || existsSync(join(dir, 'package.json'))) break
    dir = dirname(dir)
  }
  return ''
}

/** The entries of every `Touches` path's knowledge, each file once, in touch order. */
export function knowledgeFor(root: string, touches: string[]): TrapEntry[] {
  const seen = new Set<string>()
  const out: TrapEntry[] = []
  for (const touch of touches) {
    const file = knowledgeFileFor(root, touch)
    if (!file || seen.has(file)) continue
    seen.add(file)
    out.push(...knowledgeEntries(root, file))
  }
  return out
}

/** `## Known traps in what this touches`, or `''` when no touch reaches knowledge: a brief grows only when it must. */
export function knowledgeSection(root: string, touches: string[]): string {
  const entries = knowledgeFor(root, touches)
  if (entries.length === 0) return ''
  const lines = ['## Known traps in what this touches', '']
  for (const e of entries) {
    lines.push(`- **${e.title}** — ${e.file}`)
    if (e.symptom) lines.push(`  - **Symptom:** ${e.symptom}`)
    if (e.rule) lines.push(`  - **Rule:** ${e.rule}`)
    if (e.evidence) lines.push(`  - **Evidence:** ${e.evidence}`)
    const hits = Number.isFinite(e.hits) ? ` · hits ${e.hits}` : ''
    if (e.confirmed) lines.push(`  - **Confirmed:** ${e.confirmed}${hits}`)
    else if (hits) lines.push(`  - **Hits:**${hits}`)
  }
  return lines.join('\n')
}
