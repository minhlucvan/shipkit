import { read } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { briefBody, briefFromRow } from '../run/brief/render'
import { changeEvidence } from './change-state'
import { proofState } from './e2e-state'
import { findingCounts, parseFindings } from './findings'
import { links, type Note, num, roadmapNotes, str } from './notes'
import type { ChangeRow, ChangeStatus, ExitCriterion, MilestoneRow, Tracker } from './types'

export function deriveStatus(ev: ReturnType<typeof changeEvidence>, declared: string): ChangeStatus {
  if (ev.location === 'archived') return 'done'
  if (ev.location === 'none') return (declared || 'planned') as ChangeStatus
  if (ev.blocked) return 'parked'
  if (ev.total > 0 && ev.done === ev.total) return 'ready'
  return ev.done > 0 ? 'applying' : 'proposed'
}

function changeRow(root: string, n: Note, byName: Map<string, string>): ChangeRow {
  const change = str(n.change)
  const ev = changeEvidence(root, change)
  const declared = str(n.status)
  const status = deriveStatus(ev, declared)
  const finished = status === 'done'
  return {
    change,
    note: n.name,
    rank: num(n.rank),
    queue: str(n.queue),
    schema: str(n.schema),
    milestone: links(n.milestone)[0] ?? '',
    declared,
    status,
    done: ev.done,
    total: ev.total,
    open: finished ? [] : ev.open,
    gaps: finished && ev.location === 'archived' ? ev.gaps : status === 'planned' ? [] : ev.gaps,
    dependsOn: links(n.depends_on).map((d) => byName.get(d) ?? d),
    blockedBy: ev.blocked || status === 'parked' ? str(n.blocked_by) : '',
    blockedKind: (str(n.blocked_kind) || '') as ChangeRow['blockedKind'],
    supersededBy: links(n.superseded_by).map((d) => byName.get(d) ?? d),
    unblocksVia: links(n.unblocks_via).map((d) => byName.get(d) ?? d),
    superseded: false,
    delivers: str(n.delivers),
    boards: links(n.boards),
    journeys: links(n.journeys),
    features: links(n.features),
    constraints: links(n.constraints),
    touches: links(n.touches),
  }
}

function criteria(root: string, n: Note): ExitCriterion[] {
  const raw = Array.isArray(n.exit_criteria) ? (n.exit_criteria as Record<string, unknown>[]) : []
  return raw.map((c) => {
    const proof = str(c.proof)
    return { text: str(c.text), proof, state: proofState(root, proof) }
  })
}

function milestoneRow(root: string, n: Note, byNote: Map<string, ChangeRow>): MilestoneRow {
  const names = links(n.changes)
  const rows = names.map((x) => byNote.get(x)).filter((r): r is ChangeRow => !!r)
  const doneChanges = rows.filter((r) => r.status === 'done').length
  const touched = rows.some((r) => ['applying', 'ready', 'done', 'proposed'].includes(r.status))
  const crit = criteria(root, n)
  const all =
    rows.length > 0 &&
    doneChanges === rows.length &&
    crit.every((c) => c.state === 'met' || c.state === 'manual')
  return {
    id: n.name,
    title: str(n.title),
    order: num(n.order),
    goal: str(n.goal),
    declared: str(n.status),
    status: all ? 'done' : touched ? 'active' : 'planned',
    changes: names.map((x) => byNote.get(x)?.change ?? x),
    doneChanges,
    criteria: crit,
    constraints: links(n.constraints),
  }
}

/** A brief the roadmap has moved past is a gap to see, not a gate failure: `--refresh` is the deliberate update. */
function markStaleBriefs(root: string, changes: ChangeRow[], milestones: MilestoneRow[]): void {
  for (const c of changes) {
    const file = join(root, 'openspec/changes', c.change, 'brief.md')
    if (c.status === 'done' || !existsSync(file)) continue
    const now = briefFromRow(
      root,
      c,
      milestones.find((m) => m.id === c.milestone),
    )
    if (briefBody(read(file)) !== briefBody(now))
      c.gaps.push(`brief.md is stale; regenerate it with pnpm wave:start ${c.change} --refresh`)
  }
}

/**
 * A parked change whose `superseded_by` change shipped is not work any more: derive it done so the run stops waiting
 * on it and its milestone can close. Runs to a fixpoint, because a superseder may itself be superseded.
 */
function resolveSuperseded(changes: ChangeRow[]): void {
  const done = new Set(changes.filter((c) => c.status === 'done').map((c) => c.change))
  for (let pass = 0; pass <= changes.length; pass++) {
    let moved = false
    for (const c of changes) {
      if (c.status === 'done' || c.supersededBy.length === 0) continue
      if (!c.supersededBy.every((x) => done.has(x))) continue
      c.status = 'done'
      c.superseded = true
      done.add(c.change)
      moved = true
    }
    if (!moved) return
  }
}

export function derive(root: string): Tracker {
  const notes = roadmapNotes(root, 'rm-')
  const byName = new Map(notes.map((n) => [n.name, str(n.change)]))
  const changes = notes
    .map((n) => changeRow(root, n, byName))
    .sort((a, b) => a.rank - b.rank || a.change.localeCompare(b.change))
  resolveSuperseded(changes)
  const byNote = new Map(changes.map((c) => [c.note, c]))
  const milestones = roadmapNotes(root, 'milestone-')
    .map((n) => milestoneRow(root, n, byNote))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  markStaleBriefs(root, changes, milestones)
  const doneIds = new Set(changes.filter((c) => c.status === 'done').map((c) => c.change))
  const next = changes
    .filter((c) => c.status !== 'done' && c.status !== 'parked' && c.dependsOn.every((d) => doneIds.has(d)))
    .map((c) => c.change)
  return {
    milestones,
    changes,
    next,
    blocked: changes
      .filter((c) => c.status === 'parked')
      .map((c) => ({ change: c.change, reason: c.blockedBy })),
    totals: {
      changes: changes.length,
      done: doneIds.size,
      tasksDone: changes.reduce((s, c) => s + c.done, 0),
      tasksTotal: changes.reduce((s, c) => s + c.total, 0),
    },
    findings: findingCounts(parseFindings(root)),
  }
}
