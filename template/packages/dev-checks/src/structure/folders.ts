// @{{project}}/dev-checks/structure/folders — the folder contract (`add-folder-contracts`). Every configured
// folder kind carries a README, and a group folder also an AGENTS.md; the config names the kinds and the
// headings, so the standard moves without a code change. A generated skeleton is not a pass.

import type { RepoCheck } from '@{{project}}/dev-core'
import { isPorted, read, rel, walk, workspaceDirs } from '@{{project}}/dev-core'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** The marker the generator writes. The check fails on it, so generating 126 skeletons greens nothing. */
export const FOLDER_DOCS_MARKER = '<!-- folder-docs: todo -->'

const CONFIG = 'folders.config.json'
const BASELINE_DIR = 'scripts/folders-baseline'
const SOURCES = 'packages/dev-checks/src'
const SKILLS = '.agents/skills'
const KEBAB = /^[a-z][a-z0-9-]*$/

/** One kind of folder: exact group folders, or the workspace packages under a parent. */
export interface FolderKind {
  id: string
  dirs?: string[]
  parents?: ('packages' | 'apps' | 'plugins' | 'engine')[]
  requires: string[]
}

export interface FoldersConfig {
  marker: string
  kinds: FolderKind[]
  /** The headings each file must carry, keyed by file name. */
  sections: Record<string, string[]>
}

export function readFoldersConfig(root: string): FoldersConfig | null {
  const file = join(root, CONFIG)
  if (!existsSync(file)) return null
  const raw = JSON.parse(read(file)) as Partial<FoldersConfig>
  return {
    marker: raw.marker ?? FOLDER_DOCS_MARKER,
    kinds: raw.kinds ?? [],
    sections: raw.sections ?? {},
  }
}

/** Every configured folder as a root-relative path, with the files it must carry. A `ported` package keeps
 * the origin codebase's conventions, as the other style checks already allow, so it is not a target. */
export function folderTargets(root: string, config: FoldersConfig): { dir: string; requires: string[] }[] {
  const out: { dir: string; requires: string[] }[] = []
  for (const kind of config.kinds) {
    for (const dir of kind.dirs ?? [])
      if (existsSync(join(root, dir))) out.push({ dir, requires: kind.requires })
    for (const parent of kind.parents ?? [])
      for (const abs of workspaceDirs(root, parent))
        if (!isPorted(abs)) out.push({ dir: rel(root, abs), requires: kind.requires })
  }
  return out
}

/** The baseline rows, one file per migration group, and the files they live in. */
export function baselineRows(root: string): { file: string; missing: string[] }[] {
  const dir = join(root, BASELINE_DIR)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const body = JSON.parse(read(join(dir, name))) as { missing?: string[] }
      return { file: `${BASELINE_DIR}/${name}`, missing: body.missing ?? [] }
    })
}

/** The checks this repository registers, read from their sources. */
function checkNames(root: string): Set<string> {
  const out = new Set<string>()
  for (const file of walk(join(root, SOURCES))) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue
    for (const m of read(file).matchAll(/\bname:\s*'([a-z][a-z0-9-]*)'/g)) if (m[1]) out.add(m[1])
  }
  return out
}

/** The skills this repository ships, by directory name. */
function skillNames(root: string): Set<string> {
  const dir = join(root, SKILLS)
  if (!existsSync(dir)) return new Set<string>()
  return new Set(readdirSync(dir).filter((name) => KEBAB.test(name)))
}

/** A heading's body: to the next `## ` at the start of a line, or the end of the file. */
function sectionOf(text: string, heading: string): string | null {
  const start = text.indexOf(heading)
  if (start < 0) return null
  const rest = text.slice(start + heading.length)
  const next = rest.search(/\n## /)
  return next < 0 ? rest : rest.slice(0, next)
}

const ticked = (body: string): string[] => [...body.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '')

/** The path -> excusing file map, and the finding for a path two baseline files both excuse. */
function excusedRows(root: string, findings: string[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const { file, missing } of baselineRows(root))
    for (const path of missing) {
      const seen = out.get(path)
      if (seen) findings.push(`${path}: excused by two baseline files (${seen} and ${file}); keep it in one.`)
      else out.set(path, file)
    }
  return out
}

/** What one present file is missing: the marker, a configured heading, or a group AGENTS.md's floor. */
function fileFindings(
  root: string,
  path: string,
  file: string,
  config: FoldersConfig,
  names: Set<string>,
  skills: Set<string>,
): string[] {
  const text = read(join(root, path))
  const findings: string[] = []
  if (text.includes(config.marker))
    findings.push(`${path}: still the scaffold stub; write it, a generated skeleton is not a pass.`)
  for (const heading of config.sections[file] ?? [])
    if (!text.includes(heading)) findings.push(`${path}: no "${heading}" section; the config requires it.`)
  if (file !== 'AGENTS.md') return findings
  const rules = sectionOf(text, '## Rules')
  if (rules && !ticked(rules).some((token) => names.has(token) || skills.has(token)))
    findings.push(
      `${path}: the Rules section names no check and no {{project}}-* skill; name the rule that governs this folder.`,
    )
  const first = sectionOf(text, '## Read first')
  if (first && !/^\s*-\s+\S/m.test(first))
    findings.push(`${path}: the Read first section names no document; name one.`)
  return findings
}

export const folderDocs: RepoCheck = {
  name: 'folder-docs',
  blindSpot:
    'Reads each configured folder for its files, their headings and one scaffold marker, and reads the baseline for the rows it excuses. It cannot tell whether a README describes the package truthfully or whether a group `## Rules` names the right check, only that it names a check or a skill that exists.',
  run(root) {
    const config = readFoldersConfig(root)
    if (!config) return [`${CONFIG}: missing; the folder contract cannot be read.`]
    const names = checkNames(root)
    const skills = skillNames(root)
    const findings: string[] = []
    const excused = excusedRows(root, findings)
    const missing = new Set<string>()
    const reported = new Set<string>()
    for (const { dir, requires } of folderTargets(root, config))
      for (const file of requires) {
        const path = `${dir}/${file}`
        if (!existsSync(join(root, path))) {
          missing.add(path)
          if (!excused.has(path)) findings.push(`${path}: missing; the folder contract requires it.`)
          continue
        }
        const found = fileFindings(root, path, file, config, names, skills)
        if (found.length > 0) reported.add(path)
        findings.push(...found)
      }
    for (const [path, file] of excused)
      if (!missing.has(path) && !reported.has(path))
        findings.push(`remove ${path} from ${file}: it is documented now, and the baseline only shrinks.`)
    return findings
  },
}
