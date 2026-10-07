import { read, walk } from '@{{project}}/dev-core'
import { basename, join } from 'node:path'
import { manifestBoards } from './manifest'
import { links, roadmapNotes } from './notes'

/** Feature notes that are not shipped: `feat-*` files under docs/product/features whose frontmatter type is feature. */
function openFeatures(root: string): string[] {
  return walk(join(root, 'docs/product/features'))
    .filter((f) => basename(f).startsWith('feat-') && f.endsWith('.md'))
    .filter((f) => {
      const t = read(f)
      return /^type:\s*feature\s*$/m.test(t) && !/^status:\s*shipped\s*$/m.test(t)
    })
    .map((f) => basename(f, '.md'))
}

export function coverage(root: string): string[] {
  const out: string[] = []
  const rms = roadmapNotes(root, 'rm-')
  const milestones = roadmapNotes(root, 'milestone-')
  for (const p of roadmapNotes(root, 'phase-'))
    if (links(p.milestones).length === 0) out.push(`${p.name}: has no milestones.`)
  const phaseListing = new Map(roadmapNotes(root, 'phase-').map((p) => [p.name, links(p.milestones)]))
  for (const m of milestones) {
    if (links(m.changes).length === 0) out.push(`${m.name}: has no changes.`)
    const phase = links(m.phase)[0] ?? ''
    if (phaseListing.has(phase) && !(phaseListing.get(phase) ?? []).includes(m.name))
      out.push(`${m.name}: not listed by its phase ${phase}.`)
  }
  const delivered = new Set(rms.flatMap((n) => links(n.features)))
  for (const f of openFeatures(root))
    if (!delivered.has(f)) out.push(`${f}: no roadmap change delivers this feature.`)
  const owned = new Set(rms.flatMap((n) => links(n.boards)))
  for (const b of manifestBoards(root) ?? [])
    if (!owned.has(b)) out.push(`board ${b}: no roadmap change delivers it.`)
  return out
}
