import type { RepoCheck } from '@{{project}}/dev-core'
import { read } from '@{{project}}/dev-core'
import { derive, links, roadmapNotes, str } from '@{{project}}/dev-tracker'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export const templateDrift: RepoCheck = {
  name: 'template-drift',
  blindSpot: 'Compares bytes, so it cannot tell whether the shared template itself is any good.',
  run(root) {
    const findings: string[] = []
    const schemas = join(root, 'openspec/schemas')
    if (!existsSync(schemas)) return findings
    const pool = join(schemas, 'templates')
    for (const t of readdirSync(schemas)) {
      const dir = join(schemas, t, 'templates')
      if (t === 'templates' || !existsSync(dir)) continue
      for (const f of readdirSync(dir)) {
        const original = join(pool, f)
        if (!existsSync(original))
          findings.push(`openspec/schemas/${t}/templates/${f} has no original in the shared pool.`)
        else if (read(original) !== read(join(dir, f)))
          findings.push(
            `openspec/schemas/${t}/templates/${f} differs from the shared pool. Edit the pool, then copy it out.`,
          )
      }
    }
    return findings
  },
}

export const blockedBacklog: RepoCheck = {
  name: 'blocked-backlog',
  blindSpot:
    'Reads the change directories and the backlog table; it proves the record agrees with itself, not that the blocker is real or still current.',
  run(root) {
    const findings: string[] = []
    const changes = join(root, 'openspec/changes')
    if (!existsSync(changes)) return findings
    const ids = readdirSync(changes).filter(
      (n) => n !== 'archive' && existsSync(join(changes, n, '.openspec.yaml')),
    )
    const blocked = ids.filter((id) => existsSync(join(changes, id, 'blocked.md')))
    const backlogPath = join(root, 'docs/engineering/eng-backlog.md')
    const backlog = existsSync(backlogPath) ? read(backlogPath) : null
    for (const id of blocked) {
      const named = backlog !== null && new RegExp(`(^|[^a-z0-9-])${id}([^a-z0-9-]|$)`).test(backlog)
      if (!named)
        findings.push(`openspec/changes/${id} is blocked but has no row in docs/engineering/eng-backlog.md.`)
    }
    if (backlog !== null) {
      for (const m of backlog.matchAll(/^\|\s*`([a-z0-9-]+)`/gm)) {
        const id = m[1]
        if (!id) continue
        if (!ids.includes(id))
          findings.push(
            `docs/engineering/eng-backlog.md names \`${id}\`, which is not a change in openspec/changes/.`,
          )
        else if (!blocked.includes(id))
          findings.push(
            `docs/engineering/eng-backlog.md names \`${id}\`, but that change is not blocked (no blocked.md).`,
          )
      }
    }
    return findings
  },
}

const BLOCKED_KINDS = ['owner', 'work', 'superseded']

export const blockerRoutes: RepoCheck = {
  name: 'blocker-routes',
  blindSpot:
    'Reads the rm- notes and proves every parked change names a route and that the route names an rm- note; it cannot tell whether that route is the right one or will ever clear, only that no blocker is left undiagnosed.',
  run(root) {
    const findings: string[] = []
    const notes = roadmapNotes(root, 'rm-')
    const known = new Set(notes.flatMap((n) => [n.name, str(n.change)]))
    for (const n of notes) {
      if (str(n.status) !== 'parked') continue
      const kind = str(n.blocked_kind)
      if (!BLOCKED_KINDS.includes(kind)) {
        findings.push(`${n.name}: parked without a blocked_kind (owner, work or superseded).`)
        continue
      }
      if (kind === 'owner') continue
      const field = kind === 'superseded' ? 'superseded_by' : 'unblocks_via'
      const route = links(n[kind === 'superseded' ? 'superseded_by' : 'unblocks_via'])
      if (route.length === 0) {
        findings.push(`${n.name}: parked ${kind} without ${field}.`)
        continue
      }
      for (const r of route)
        if (!known.has(r)) findings.push(`${n.name}: ${field} names ${r}, which is not an rm- note.`)
    }
    return findings
  },
}

export const staleBlockers: RepoCheck = {
  name: 'stale-blockers',
  blindSpot:
    "Reads each parked change's unblocks_via and the derived status of its targets; it cannot tell whether the blocker was ever real, whether the remaining work is still wanted, or how the change should be split.",
  run(root) {
    const findings: string[] = []
    const changes = derive(root).changes
    const shipped = new Set(changes.filter((c) => c.status === 'done').map((c) => c.change))
    for (const c of changes) {
      if (c.status !== 'parked' || c.unblocksVia.length === 0) continue
      if (!c.unblocksVia.every((x) => shipped.has(x))) continue
      findings.push(
        `rm-${c.change}: parked on ${c.unblocksVia.map((x) => `rm-${x}`).join(', ')}, which have all shipped; un-park it, or point unblocks_via at a route that is still open.`,
      )
    }
    return findings
  },
}
