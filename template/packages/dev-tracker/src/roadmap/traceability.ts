import { read } from '@{{project}}/dev-core'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { digestOk } from '../run/brief/render'
import { signedOff } from './change-state'
import { derive } from './derive'
import { LEGACY_CHANGES } from './legacy-changes'
import type { ChangeRow } from './types'

const CHANGES = 'openspec/changes'
const NO_ROADMAP_SCHEMAS = ['core', 'bugfix']
const ROADMAP_NONE = /Roadmap:\s*none\s*[—–:-]+\s*\S/

interface ChangeDir {
  id: string
  dir: string
  archived: boolean
}

/** Every change directory, active and archived, by its id (an archived one without its date prefix). */
function changeDirs(root: string): ChangeDir[] {
  const base = join(root, CHANGES)
  if (!existsSync(base)) return []
  const isDir = (p: string) => statSync(p).isDirectory()
  const active = readdirSync(base)
    .filter((n) => n !== 'archive' && isDir(join(base, n)))
    .map((n) => ({ id: n, dir: join(base, n), archived: false }))
  const arch = join(base, 'archive')
  const archived = existsSync(arch)
    ? readdirSync(arch)
        .filter((n) => /^\d{4}-\d{2}-\d{2}-/.test(n) && isDir(join(arch, n)))
        .map((n) => ({ id: n.slice(11), dir: join(arch, n), archived: true }))
    : []
  return [...active, ...archived]
}

function linked(id: string, row: ChangeRow, at: (f: string) => string, archived: boolean): string[] {
  const out: string[] = []
  const proposal = at('proposal.md')
  if (row.features.length && !row.features.some((f) => proposal.includes(`[[${f}]]`)))
    out.push(`${id}: proposal.md links none of ${row.features.join(', ')}.`)
  const flows = at('flows.md')
  for (const b of row.boards)
    if (!new RegExp(`\\b${b}\\b`).test(flows)) out.push(`${id}: flows.md does not name board ${b}.`)
  for (const j of row.journeys)
    if (!flows.includes(j)) out.push(`${id}: flows.md does not name journey ${j}.`)
  const brief = at('brief.md')
  if (!brief) out.push(`${id}: no brief.md; run pnpm wave:start ${id} --refresh.`)
  // An archived change is a record rather than a claim: its brief is history, and the tracker does not need to vouch
  // for a hash the archive has already accepted. A hand-written brief is what a finished change's record can look
  // like, and the refresh this used to ask for now refuses an archived id outright.
  else if (!archived && !digestOk(brief))
    out.push(`${id}: brief.md was edited by hand; regenerate it with pnpm wave:start ${id} --refresh.`)
  return out
}

/** A `contract.md` that has the `Shared shapes` section must answer it: `none`, or a shape in the table. Older changes have no section and are not asked. */
function sharedShapes(id: string, contract: string): string[] {
  const m = /^## Shared shapes\b[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(contract)
  if (!m) return []
  const body = (m[1] ?? '').replace(/<[\s\S]*?>/g, '')
  const rows = body
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|[\s|:-]+\|$/.test(l) && !/^\|\s*Shape\s*\|/.test(l))
    .filter((l) => (l.split('|')[1] ?? '').trim())
  if (rows.length > 0 || /\bnone\b/i.test(body)) return []
  return [
    `${id}: contract.md leaves Shared shapes unanswered; write none, or name each shape added or changed in @{{project}}/contracts.`,
  ]
}

function unlinked(id: string, at: (f: string) => string): string[] {
  const schema = /^schema:\s*(\S+)/m.exec(at('.openspec.yaml'))?.[1] ?? ''
  if (!ROADMAP_NONE.test(at('proposal.md')))
    return [
      `${id}: no roadmap note names this change, and proposal.md does not say "Roadmap: none — <reason>".`,
    ]
  if (!NO_ROADMAP_SCHEMAS.includes(schema))
    return [`${id}: Roadmap: none is allowed only for core and bugfix, not ${schema || '(no schema)'}.`]
  return []
}

/** `change-traceability`: every change created since the check landed links its roadmap context and signs off. */
export function traceabilityFindings(root: string): string[] {
  const rows = new Map(derive(root).changes.map((c) => [c.change, c]))
  const out: string[] = []
  for (const { id, dir, archived } of changeDirs(root)) {
    if (LEGACY_CHANGES.has(id)) continue
    const at = (f: string) => (existsSync(join(dir, f)) ? read(join(dir, f)) : '')
    const row = rows.get(id)
    out.push(
      ...(row ? linked(id, row, at, archived) : unlinked(id, at)),
      ...sharedShapes(id, at('contract.md')),
    )
    if (archived && !signedOff(at('verification.md')))
      out.push(`${id}: archived without a sign-off in verification.md.`)
  }
  return out
}
