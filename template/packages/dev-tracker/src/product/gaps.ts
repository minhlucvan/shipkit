import { basename } from 'node:path'
import { str } from '../roadmap/notes'
import { numbered } from './ids'
import { bodyLinks, field, type VaultNote, vaultNotes } from './vault'

export type GapKind =
  | 'feature-without-item'
  | 'item-without-feature'
  | 'missing-feature'
  | 'story-without-feature'
  | 'duplicate-id'
  | 'stale-idea'
  | 'not-in-moc'

export interface Gap {
  kind: GapKind
  /** The note the gap is about; for a duplicate, the shared id. */
  note: string
  detail: string
}

/** Repo-tooling items legitimately name no feature. */
const NO_FEATURE_SCHEMAS = new Set(['dev', 'core', 'bugfix'])

const linked = (n: VaultNote) => new Set([...Object.keys(n.fm).flatMap((k) => field(n, k)), ...bodyLinks(n)])

function daysBefore(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

/**
 * A note not linked from its own folder's MOC (`<folder>/<folder>.md`); a folder with no MOC is skipped. Another
 * `type: moc` note in the same folder indexes it too, as `roadmap/tracker.md` indexes the milestones.
 */
function notInMoc(notes: VaultNote[]): Gap[] {
  const mocs = new Map<string, Set<string>>()
  for (const n of notes.filter((n) => n.folder && n.name === basename(n.folder)))
    mocs.set(n.folder, linked(n))
  for (const n of notes.filter((n) => n.type === 'moc')) for (const l of linked(n)) mocs.get(n.folder)?.add(l)
  // A roadmap item is indexed by its milestone's `changes`, not by the roadmap MOC.
  const inMilestone = new Set(notes.filter((n) => n.type === 'milestone').flatMap((n) => field(n, 'changes')))
  return notes
    .filter((n) => {
      const moc = mocs.get(n.folder)
      return moc && n.name !== basename(n.folder) && !moc.has(n.name) && !inMilestone.has(n.name)
    })
    .map((n) => ({
      kind: 'not-in-moc',
      note: n.name,
      detail: `not linked from ${n.folder}/${basename(n.folder)}.md`,
    }))
}

/** Every disconnect between the vault and the roadmap. Advisory: a prompt for the owner, never a failed gate. */
export function gaps(
  root: string,
  opts: { today?: string | undefined; staleDays?: number | undefined } = {},
): Gap[] {
  const today = opts.today ?? new Date().toISOString().slice(0, 10)
  const cutoff = daysBefore(today, opts.staleDays ?? 30)
  const notes = vaultNotes(root)
  const of = (type: string) => notes.filter((n) => n.type === type)
  const names = new Set(notes.map((n) => n.name))
  const items = of('roadmap-change')
  const planned = new Set(items.flatMap((n) => field(n, 'features')))
  const out: Gap[] = []

  for (const f of of('feature'))
    if ((f.status === 'proposed' || f.status === 'planned') && !planned.has(f.name))
      out.push({
        kind: 'feature-without-item',
        note: f.name,
        detail: `${f.status} and no rm-* item lists it`,
      })

  for (const i of items)
    if (field(i, 'features').length === 0 && !NO_FEATURE_SCHEMAS.has(str(i.fm.schema)))
      out.push({
        kind: 'item-without-feature',
        note: i.name,
        detail: `schema ${str(i.fm.schema) || '(none)'} names no feature`,
      })

  for (const n of [...of('journey'), ...of('story')]) {
    const named = new Set([...field(n, 'features'), ...bodyLinks(n).filter((l) => l.startsWith('feat-'))])
    const missing = [...named].filter((f) => !names.has(f))
    if (missing.length)
      out.push({ kind: 'missing-feature', note: n.name, detail: `links ${missing.join(', ')}` })
  }

  for (const s of of('story'))
    if (field(s, 'features').length === 0)
      out.push({ kind: 'story-without-feature', note: s.name, detail: 'features is empty' })

  for (const kind of ['story', 'adr'] as const)
    for (const id of numbered(notes, kind).duplicates)
      out.push({
        kind: 'duplicate-id',
        note: id,
        detail: notes
          .filter((n) => n.name.startsWith(`${id}-`))
          .map((n) => n.name)
          .join(', '),
      })

  for (const i of of('idea')) {
    const updated = str(i.fm.updated).slice(0, 10)
    if (i.status === 'raw' && updated && updated < cutoff)
      out.push({ kind: 'stale-idea', note: i.name, detail: `raw since ${updated}` })
  }

  return [...out, ...notInMoc(notes)]
}
