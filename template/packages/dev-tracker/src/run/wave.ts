import type { ChangeRow, Tracker } from '../roadmap/types'

/** Two declared paths collide when one is the other or sits under it. Planner logic. */
const norm = (p: string) => p.replace(/\/+$/, '')
const overlap = (a: string, b: string): boolean => {
  const x = norm(a)
  const y = norm(b)
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`)
}
const clash = (a: ChangeRow, b: ChangeRow): boolean =>
  a.touches.some((p) => b.touches.some((q) => overlap(p, q)))

export interface Wave {
  picked: string[]
  /** Finished (every task ticked) and waiting only to be archived: not worth starting a session for. */
  archive: string[]
  deferred: { change: string; reason: string }[]
}

/**
 * The eligible items that can ship: dependencies done, paths disjoint from each other and from work in flight, up to
 * `max`. An in-flight (`applying`) change is picked so the lead resumes it, rather than skipped and leaving the wave
 * empty while `--next` still lists work. Everything else eligible is deferred with its reason.
 */
const inMilestone = (c: ChangeRow, id: string) =>
  c.milestone === id || c.milestone === `milestone-${id}` || c.milestone.startsWith(`milestone-${id}-`)

export function planWave(t: Tracker, max: number, milestone = ''): Wave {
  const eligible = new Set(t.next)
  // Only an in-flight change the lead can actually resume occupies the tree. An `applying` change whose
  // dependencies are not done is not in `next`; it is blocked, and must not defer the eligible work beside it.
  const inFlight = t.changes.filter((c) => c.status === 'applying' && eligible.has(c.change))
  const picked: ChangeRow[] = []
  const archive: string[] = []
  const deferred: Wave['deferred'] = []
  for (const c of t.changes) {
    if (!eligible.has(c.change)) continue
    if (milestone && !inMilestone(c, milestone)) continue
    if (c.status === 'ready') {
      archive.push(c.change)
      continue
    }
    // An in-flight change is the lead's to resume: picking it is what keeps a stale `applying` item from leaving the
    // wave empty while `--next` lists work.
    if (c.status === 'applying') {
      picked.push(c)
      continue
    }
    const busy = inFlight.find((f) => clash(c, f))
    const taken = picked.find((p) => clash(c, p))
    let reason = ''
    if (c.touches.length === 0) reason = 'no touches declared, so it cannot be placed beside other work'
    else if (busy) reason = `overlaps ${busy.change}, which is in flight`
    else if (taken) reason = `overlaps ${taken.change}, picked for this wave`
    else if (picked.length >= max) reason = `over the cap of ${max}`
    if (reason) deferred.push({ change: c.change, reason })
    else picked.push(c)
  }
  return { picked: picked.map((c) => c.change), archive, deferred }
}
