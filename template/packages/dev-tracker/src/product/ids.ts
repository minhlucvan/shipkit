import { str } from '../roadmap/notes'
import { field, type VaultNote, vaultNotes } from './vault'

export type IdKind = 'story' | 'adr' | 'queue'

export interface NextId {
  /** The next free file prefix (`us-40`, `adr-047`) or queue code (`DT14`). */
  next: string
  /** For a story, the `id` field that goes with the file (`US40`). */
  id?: string
  /** Every id two or more notes already share, e.g. `adr-046`. */
  duplicates: string[]
}

const NUMBERED = {
  story: { re: /^us-(\d+)-/, prefix: 'us', width: 2 },
  adr: { re: /^adr-(\d+)-/, prefix: 'adr', width: 3 },
}

const pad = (n: number, width: number) => String(n).padStart(width, '0')

/** The numbered ids in use for stories or ADRs, read from file names: what links point at, and what collides. */
export function numbered(notes: VaultNote[], kind: 'story' | 'adr'): { max: number; duplicates: string[] } {
  const { re, prefix, width } = NUMBERED[kind]
  const seen = new Map<number, number>()
  for (const n of notes) {
    const m = re.exec(n.name)
    if (m) seen.set(Number(m[1]), (seen.get(Number(m[1])) ?? 0) + 1)
  }
  return {
    max: Math.max(0, ...seen.keys()),
    duplicates: [...seen]
      .filter(([, c]) => c > 1)
      .map(([k]) => `${prefix}-${pad(k, width)}`)
      .sort(),
  }
}

/** The milestone note a short name (`m19`) or a full one (`milestone-m19-dev-tooling`) points at. */
export function resolveMilestone(notes: VaultNote[], arg: string): string | undefined {
  const names = notes.filter((n) => n.type === 'milestone').map((n) => n.name)
  const a = arg.replace(/^\[\[|\]\]$/g, '')
  return (
    names.find((n) => n === a) ?? names.find((n) => n === `milestone-${a}` || n.startsWith(`milestone-${a}-`))
  )
}

function nextQueue(notes: VaultNote[], arg: string): NextId {
  const ms = resolveMilestone(notes, arg)
  if (!ms) throw new Error(`no milestone matches "${arg}"`)
  const codes = notes
    .filter((n) => n.type === 'roadmap-change' && field(n, 'milestone')[0] === ms)
    .map((n) => /^([A-Za-z]+)(\d+)$/.exec(str(n.fm.queue)))
    .filter((m): m is RegExpExecArray => m !== null)
  if (codes.length === 0) throw new Error(`${ms} has no queue codes of the form <prefix><number>`)
  const count = new Map<string, number>()
  for (const m of codes) count.set(m[1] ?? '', (count.get(m[1] ?? '') ?? 0) + 1)
  const prefix = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  const nums = codes.filter((m) => m[1] === prefix).map((m) => Number(m[2]))
  const dup = new Map<string, number>()
  for (const m of codes) dup.set(m[0], (dup.get(m[0]) ?? 0) + 1)
  return {
    next: `${prefix}${Math.max(...nums) + 1}`,
    duplicates: [...dup]
      .filter(([, c]) => c > 1)
      .map(([k]) => k)
      .sort(),
  }
}

/** The next free story, ADR or milestone queue id, one past the highest in use, with any duplicates beside it. */
export function nextId(root: string, kind: IdKind, milestone = '', notes = vaultNotes(root)): NextId {
  if (kind === 'queue') return nextQueue(notes, milestone)
  const { max, duplicates } = numbered(notes, kind)
  const { prefix, width } = NUMBERED[kind]
  const next = `${prefix}-${pad(max + 1, width)}`
  return kind === 'story' ? { next, id: `US${max + 1}`, duplicates } : { next, duplicates }
}
