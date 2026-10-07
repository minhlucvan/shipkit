import type { Tracker } from '../roadmap/types'

/** `owner` needs the human; `work` needs a blueprint; `superseded` needs its superseder; `missing` needs writing. */
export type BlockerKind = 'owner' | 'work' | 'superseded' | 'dependency' | 'missing'

export interface Blocker {
  change: string
  queue: string
  kind: BlockerKind
  /** The change that clears this one: the superseder, the unblocking item, or the dependency to ship. */
  route: string
  reason: string
}

/**
 * What stands between the roadmap and done, for every outstanding change. `owner` marks the only kind no session can
 * clear itself; a change whose every unmet dependency is owner-blocked is owner-blocked too, so a chain that ends at
 * the owner stops the run instead of sending it to build a wave nobody can land.
 */
export function diagnose(t: Tracker): Blocker[] {
  const done = new Set(t.changes.filter((c) => c.status === 'done').map((c) => c.change))
  const byId = new Map(t.changes.map((c) => [c.change, c]))
  const outstanding = t.changes.filter((c) => c.status !== 'done')

  const owner = new Set(
    outstanding.filter((c) => c.status === 'parked' && c.blockedKind === 'owner').map((c) => c.change),
  )
  for (let pass = 0; pass <= outstanding.length; pass++) {
    let moved = false
    for (const c of outstanding) {
      if (owner.has(c.change) || c.status === 'parked') continue
      const unmet = c.dependsOn.filter((d) => !done.has(d))
      if (unmet.length === 0 || !unmet.every((d) => owner.has(d))) continue
      owner.add(c.change)
      moved = true
    }
    if (!moved) break
  }

  const out: Blocker[] = []
  for (const c of outstanding) {
    if (c.status === 'parked') {
      const kind = c.blockedKind || (c.supersededBy.length ? 'superseded' : 'work')
      if (kind === 'owner') {
        out.push({ change: c.change, queue: c.queue, kind, route: '', reason: c.blockedBy })
      } else if (kind === 'superseded') {
        out.push({
          change: c.change,
          queue: c.queue,
          kind,
          route: c.supersededBy[0] ?? '',
          reason: c.blockedBy,
        })
      } else {
        out.push({
          change: c.change,
          queue: c.queue,
          kind: 'work',
          route: c.unblocksVia[0] ?? '',
          reason: c.blockedBy || 'parked without a route',
        })
      }
      continue
    }
    const unmet = c.dependsOn.filter((d) => !done.has(d))
    if (unmet.length === 0) continue
    const missing = unmet.filter((d) => !byId.has(d))
    if (missing.length)
      out.push({
        change: c.change,
        queue: c.queue,
        kind: 'missing',
        route: missing[0] ?? '',
        reason: `no rm- note describes ${missing.join(', ')}`,
      })
    else if (owner.has(c.change))
      out.push({
        change: c.change,
        queue: c.queue,
        kind: 'owner',
        route: '',
        reason: `waits on ${unmet.join(', ')}`,
      })
    else
      out.push({
        change: c.change,
        queue: c.queue,
        kind: 'dependency',
        route: unmet[0] ?? '',
        reason: `after ${unmet.join(', ')}`,
      })
  }
  return out
}
