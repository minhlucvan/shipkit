export type ChangeStatus = 'planned' | 'proposed' | 'applying' | 'ready' | 'parked' | 'done'

/** How a parked change is cleared: the owner, a piece of work, or a change that superseded it. */
export type BlockedKind = 'owner' | 'work' | 'superseded'

export interface ExitCriterion {
  text: string
  proof: string
  /** `met`, `open` (the proof is tagged @known-issue), `missing` (no such file), `manual` or `unverified`. */
  state: string
}

export interface ChangeRow {
  change: string
  note: string
  rank: number
  queue: string
  schema: string
  milestone: string
  declared: string
  status: ChangeStatus
  done: number
  total: number
  open: string[]
  gaps: string[]
  dependsOn: string[]
  blockedBy: string
  blockedKind: BlockedKind | ''
  /** The change that made this one obsolete; when it is archived this row resolves. */
  supersededBy: string[]
  /** The change that removes this one's blocker; until it lands this row waits. */
  unblocksVia: string[]
  /** Derived: obsolete and resolved by a superseder that shipped. */
  superseded: boolean
  delivers: string
  boards: string[]
  journeys: string[]
  features: string[]
  constraints: string[]
  touches: string[]
}

export interface MilestoneRow {
  id: string
  title: string
  order: number
  goal: string
  declared: string
  status: string
  changes: string[]
  doneChanges: number
  criteria: ExitCriterion[]
  constraints: string[]
}

export interface Tracker {
  milestones: MilestoneRow[]
  changes: ChangeRow[]
  next: string[]
  blocked: { change: string; reason: string }[]
  totals: { changes: number; done: number; tasksDone: number; tasksTotal: number }
  /** Findings per lens and status (`add-finding-notes`); absent in a hand-built tracker. */
  findings?: { lens: string; status: string; count: number }[]
}
