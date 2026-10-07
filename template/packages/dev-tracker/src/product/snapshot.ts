import { derive } from '../roadmap/derive'
import { str } from '../roadmap/notes'
import { field, tally, type VaultNote, vaultNotes } from './vault'

export interface Snapshot {
  /** Notes by `type`, then `status`. */
  types: Record<string, Record<string, number>>
  /** Features by pillar, then `status`. */
  features: Record<string, Record<string, number>>
  milestones: { id: string; title: string; status: string; done: number; total: number }[]
  next: { queue: string; change: string; delivers: string }[]
  ideas: Record<string, number>
  questions: { name: string; title: string }[]
  risks: { name: string; title: string; likelihood: string; impact: string }[]
}

function nested(notes: VaultNote[], outer: (n: VaultNote) => string): Record<string, Record<string, number>> {
  const groups = new Map<string, VaultNote[]>()
  for (const n of notes) {
    const k = outer(n) || '(none)'
    groups.set(k, [...(groups.get(k) ?? []), n])
  }
  return Object.fromEntries(
    [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, tally(v, (n) => n.status)]),
  )
}

const open = (n: VaultNote) => n.status === 'open'

/** The vault and the roadmap at a glance, from frontmatter alone (`product-cli`). */
export function snapshot(root: string): Snapshot {
  const notes = vaultNotes(root)
  const of = (type: string) => notes.filter((n) => n.type === type)
  const t = derive(root)
  const byChange = new Map(t.changes.map((c) => [c.change, c]))
  return {
    types: nested(notes, (n) => n.type),
    features: nested(of('feature'), (n) => field(n, 'pillar')[0] ?? ''),
    milestones: t.milestones
      .filter((m) => m.status !== 'done')
      .map((m) => ({
        id: m.id,
        title: m.title,
        status: m.status,
        done: m.doneChanges,
        total: m.changes.length,
      })),
    next: t.next.map((change) => {
      const c = byChange.get(change)
      return { queue: c?.queue ?? '', change, delivers: c?.delivers ?? '' }
    }),
    ideas: tally(of('idea'), (n) => n.status),
    questions: of('question')
      .filter(open)
      .map((n) => ({ name: n.name, title: str(n.fm.title) })),
    risks: of('risk')
      .filter(open)
      .map((n) => ({
        name: n.name,
        title: str(n.fm.title),
        likelihood: str(n.fm.likelihood),
        impact: str(n.fm.impact),
      })),
  }
}
