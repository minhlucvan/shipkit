import { derive } from '../../roadmap/derive'
import { briefFromRow } from './render'

/** The brief for `change`, or null when no roadmap note names it. */
export function renderBrief(root: string, change: string): string | null {
  const t = derive(root)
  const row = t.changes.find((c) => c.change === change)
  if (!row) return null
  return briefFromRow(
    root,
    row,
    t.milestones.find((m) => m.id === row.milestone),
  )
}
