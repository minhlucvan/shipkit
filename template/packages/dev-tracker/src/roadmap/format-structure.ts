import { links, type Note, num, roadmapNotes, str } from './notes'

const PROOF = /^(manual|e2e:\S+\.feature)$/
const MILESTONE_STATUS = ['planned', 'active', 'done']

function oneMilestone(n: Note, phases: Set<string>): string[] {
  const out: string[] = []
  const bad = (m: string) => out.push(`${n.name}: ${m}`)
  for (const k of ['title', 'goal', 'phase']) if (!str(n[k])) bad(`missing ${k}.`)
  if (!MILESTONE_STATUS.includes(str(n.status)))
    bad(`status "${str(n.status)}" is not one of ${MILESTONE_STATUS.join(', ')}.`)
  if (!phases.has(links(n.phase)[0] ?? '')) bad(`phase ${str(n.phase)} is not a phase note.`)
  if (!(num(n.order) >= 0) || n.order === undefined) bad('order must be a number.')
  const crit = Array.isArray(n.exit_criteria) ? (n.exit_criteria as Record<string, unknown>[]) : []
  if (crit.length === 0) bad('has no exit_criteria.')
  for (const c of crit) {
    if (!str(c.text)) bad('an exit criterion has no text.')
    if (!PROOF.test(str(c.proof)))
      bad(`exit criterion proof "${str(c.proof)}" must be manual or e2e:<path>.feature.`)
  }
  return out
}

export function structureFormat(root: string): string[] {
  const phases = roadmapNotes(root, 'phase-')
  const milestones = roadmapNotes(root, 'milestone-')
  const out = milestones.flatMap((m) => oneMilestone(m, new Set(phases.map((p) => p.name))))
  const orders = new Map<number, string>()
  for (const m of milestones) {
    const prior = orders.get(num(m.order))
    if (prior) out.push(`${m.name}: duplicate order ${num(m.order)} (also ${prior}).`)
    else orders.set(num(m.order), m.name)
  }
  const named = new Set(milestones.map((m) => m.name))
  for (const p of phases) {
    if (str(p.order) === '' || Number.isNaN(Number(p.order))) out.push(`${p.name}: order must be a number.`)
    for (const m of links(p.milestones)) if (!named.has(m)) out.push(`${p.name}: milestone ${m} has no note.`)
  }
  const listed = new Set(roadmapNotes(root, 'rm-').map((n) => n.name))
  for (const m of milestones)
    for (const c of links(m.changes))
      if (!listed.has(c)) out.push(`${m.name}: lists ${c}, which has no roadmap-change note.`)
  return out
}
