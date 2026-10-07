import { manifestBoards } from './manifest'
import { links, type Note, num, roadmapNotes, str } from './notes'

const RM_STATUS = ['planned', 'proposed', 'applying', 'ready', 'parked', 'done']
const BLOCKED_KINDS = ['owner', 'work', 'superseded']
export const SCHEMAS = ['feature', 'connector', 'bugfix', 'core', 'web-ui', 'contract', 'dev']
const SECTIONS = ['Scope', 'Done when', 'Constraints', 'Remaining', 'Notes']
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/

const badPath = (p: string) => !p || p.startsWith('/') || p.includes('..') || /[*?[\]{}]/.test(p)

function oneChange(n: Note, boards: string[] | null, milestoneOf: Map<string, string[]>): string[] {
  const out: string[] = []
  const bad = (m: string) => out.push(`${n.name}: ${m}`)
  for (const k of ['change', 'queue', 'schema', 'milestone', 'delivers']) if (!str(n[k])) bad(`missing ${k}.`)
  const change = str(n.change)
  if (change && (!KEBAB.test(change) || n.name !== `rm-${change}`))
    bad(`change "${change}" must be kebab-case and match the file name rm-<change>.`)
  const schema = str(n.schema)
  if (schema && !schema.split(' + ').every((s) => SCHEMAS.includes(s)))
    bad(`schema "${schema}" is not one of ${SCHEMAS.join(', ')}.`)
  const status = str(n.status)
  if (!RM_STATUS.includes(status)) bad(`status "${status}" is not one of ${RM_STATUS.join(', ')}.`)
  if (!(num(n.rank) > 0)) bad('rank must be a positive number.')
  if (str(n.delivers).length > 200) bad('delivers is longer than 200 characters.')
  const milestone = links(n.milestone)[0] ?? ''
  if (milestone && !(milestoneOf.get(milestone) ?? []).includes(n.name))
    bad(`not listed by its milestone ${milestone}.`)
  if (status === 'parked' && !str(n.blocked_by)) bad('parked without blocked_by.')
  const blockedKind = str(n.blocked_kind)
  if (blockedKind && !BLOCKED_KINDS.includes(blockedKind))
    bad(`blocked_kind "${blockedKind}" is not one of ${BLOCKED_KINDS.join(', ')}.`)
  if (status !== 'parked' && (blockedKind || links(n.superseded_by).length || links(n.unblocks_via).length))
    bad('names a blocker route but is not parked.')
  for (const s of SECTIONS)
    if (!new RegExp(`^## ${s}\\b`, 'm').test(n.body)) bad(`missing the "## ${s}" section.`)
  if (status !== 'done') {
    for (const p of links(n.touches))
      if (badPath(p)) bad(`touches "${p}" must be a plain relative path with no glob.`)
    for (const j of links(n.journeys))
      if (!j.startsWith('e2e/features/') || !j.endsWith('.feature'))
        bad(`journeys "${j}" must be e2e/features/**/*.feature.`)
  }
  if (boards)
    for (const b of links(n.boards))
      if (!boards.includes(b)) bad(`board ${b} is not in resources/mockups/manifest.json.`)
  return out
}

export function changeFormat(root: string): string[] {
  const notes = roadmapNotes(root, 'rm-')
  const boards = manifestBoards(root)
  const milestoneOf = new Map(roadmapNotes(root, 'milestone-').map((m) => [m.name, links(m.changes)]))
  const out = notes.flatMap((n) => oneChange(n, boards, milestoneOf))
  const seen = new Map<string, string>()
  for (const n of notes) {
    const q = str(n.queue)
    const prior = seen.get(q)
    if (q && prior) out.push(`${n.name}: duplicate queue id "${q}" (also ${prior}).`)
    else seen.set(q, n.name)
  }
  return out
}
