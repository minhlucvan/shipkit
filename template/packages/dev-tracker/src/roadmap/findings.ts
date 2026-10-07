import { read, walk } from '@{{project}}/dev-core'
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parse } from 'yaml'
import { links, roadmapNotes, str } from './notes'

/**
 * A finding is what a scout of the product team writes and the groom triages (`add-finding-notes`): one observed gap
 * or defect in one lens, with evidence and a decision. The check, the tracker and the lander all read it here.
 */
export const FINDINGS = 'docs/product/findings'
export const LENSES = ['product', 'design', 'qa'] as const
export const SEVERITIES = ['S1', 'S2', 'S3', 'S4'] as const
export const STATUSES = ['new', 'accepted', 'rejected', 'duplicate', 'done'] as const
const SECTIONS = ['Observed', 'Expected', 'Repro', 'Why it matters']

export interface FindingNote {
  name: string
  file: string
  text: string
  data: Record<string, unknown>
  body: string
}

export interface FindingCount {
  lens: string
  status: string
  count: number
}

export function parseFindings(root: string): FindingNote[] {
  const dir = join(root, FINDINGS)
  if (!existsSync(dir)) return []
  return walk(dir)
    .filter((f) => f.endsWith('.md') && basename(f).startsWith('fnd-'))
    .sort()
    .map((file) => {
      const text = read(file)
      const m = /^---\n([\s\S]*?)\n---/.exec(text)
      const data = (m?.[1] ? parse(m[1]) : {}) as Record<string, unknown>
      return { name: basename(file, '.md'), file, text, data, body: m ? text.slice(m[0].length) : text }
    })
}

const oneOf = (v: string, xs: readonly string[]) => xs.includes(v)

/** What is wrong with each finding: its fields, its evidence, its sections, and whether its decision names what it decided. */
export function findingFindings(root: string): string[] {
  const all = parseFindings(root)
  const names = new Set(all.map((f) => f.name))
  const changes = new Set(roadmapNotes(root, 'rm-').map((n) => str(n.change)))
  const out: string[] = []
  for (const f of all) {
    const say = (s: string) => out.push(`${f.name}: ${s}.`)
    const lens = str(f.data.lens)
    const severity = str(f.data.severity)
    const status = str(f.data.status)
    const change = str(f.data.change)
    const named = /^fnd-([a-z]+)-/.exec(f.name)?.[1] ?? ''
    if (!oneOf(lens, LENSES)) say(`lens ${lens || '(none)'} is not one of ${LENSES.join(', ')}`)
    else if (named !== lens) say(`the file name says ${named || '(nothing)'} but lens is ${lens}`)
    if (!oneOf(severity, SEVERITIES))
      say(`severity ${severity || '(none)'} is not one of ${SEVERITIES.join(', ')}`)
    if (!oneOf(status, STATUSES)) say(`status ${status || '(none)'} is not one of ${STATUSES.join(', ')}`)
    if (!str(f.data.surface).trim()) say('no surface')
    if (!str(f.data.evidence).trim()) say('no evidence')
    for (const s of SECTIONS) if (!new RegExp(`^## ${s}\\s*$`, 'm').test(f.body)) say(`no ## ${s} section`)
    if (status === 'accepted' || status === 'done') {
      if (!change) say(`${status} but names no change`)
      else if (!changes.has(change)) say(`change ${change} has no rm- note`)
    }
    if (status === 'duplicate') {
      const of = links(f.data.duplicate_of)[0] ?? ''
      if (!of) say('duplicate but names no duplicate_of')
      else if (!names.has(of)) say(`duplicate_of ${of} is not a finding`)
    }
    if (status === 'rejected' && !str(f.data.reason).trim()) say('rejected without a reason')
  }
  return out
}

/** Counts per lens and status, only the non-zero ones, in lens then status order. */
export function findingCounts(all: Pick<FindingNote, 'data'>[]): FindingCount[] {
  const out: FindingCount[] = []
  for (const lens of LENSES)
    for (const status of STATUSES) {
      const count = all.filter((f) => str(f.data.lens) === lens && str(f.data.status) === status).length
      if (count) out.push({ lens, status, count })
    }
  return out
}

/** The findings a change's proposal names on `Finding: [[fnd-…]]` lines, active or archived. */
function namedBy(root: string, change: string): string[] {
  const active = join(root, 'openspec/changes', change, 'proposal.md')
  const archive = join(root, 'openspec/changes/archive')
  const dir = existsSync(archive) ? readdirSync(archive).find((n) => n.endsWith(`-${change}`)) : undefined
  const file = existsSync(active) ? active : dir ? join(archive, dir, 'proposal.md') : ''
  if (!file || !existsSync(file)) return []
  return [...read(file).matchAll(/^Finding:\s*(.+)$/gm)].flatMap((m) =>
    [...(m[1] ?? '').matchAll(/\[\[([^\]|#]+)/g)].map((x) => x[1]?.trim() ?? ''),
  )
}

/** Set each finding the change names to done with the change; the repo-relative paths it rewrote. A second run rewrites none. */
export function closeFindings(root: string, change: string, today: string): string[] {
  const paths: string[] = []
  for (const name of namedBy(root, change)) {
    const file = join(root, FINDINGS, `${name}.md`)
    if (!existsSync(file)) continue
    const text = read(file)
    let next = text.replace(/^status: .*$/m, 'status: done')
    next = /^change: .*$/m.test(next)
      ? next.replace(/^change: .*$/m, `change: ${change}`)
      : next.replace(/^status: done$/m, `status: done\nchange: ${change}`)
    if (next === text) continue
    writeFileSync(file, next.replace(/^updated: .*$/m, `updated: ${today}`))
    paths.push(`${FINDINGS}/${name}.md`)
  }
  return paths
}
