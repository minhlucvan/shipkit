import type { RepoCheck } from '@{{project}}/dev-core'
import { read } from '@{{project}}/dev-core'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** A Gherkin scenario: the tag lines directly above it, its title, and the steps under it. */
export interface Scenario {
  tags: string[]
  title: string
  body: string
}

const SCENARIO = /^\s*(Scenario(?: Outline)?):\s*(.*)$/
const TAGS = /^\s*@/
const KNOWN_ISSUE = '@known-issue'

/** Every scenario in a feature file, with the tags written directly above it. */
export function scenarios(text: string): Scenario[] {
  const lines = text.split('\n')
  const out: Scenario[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = SCENARIO.exec(lines[i] ?? '')
    if (!m) continue
    const tags: string[] = []
    let j = i - 1
    while (j >= 0 && TAGS.test(lines[j] ?? '')) {
      tags.unshift(...(lines[j] ?? '').trim().split(/\s+/))
      j--
    }
    let end = i + 1
    while (end < lines.length && !SCENARIO.test(lines[end] ?? '') && !/^\s*Feature:/.test(lines[end] ?? ''))
      end++
    out.push({
      tags,
      title: m[2]?.trim() ?? '',
      body: lines
        .slice(i + 1, end)
        .join('\n')
        .trim(),
    })
  }
  return out
}

const comparable = (s: Scenario) =>
  JSON.stringify({ title: s.title, body: s.body, tags: s.tags.filter((t) => t !== KNOWN_ISSUE) })

/** What a change may do to one file's scenarios: a `@known-issue` one may lose its tag, and nothing else. */
export function holdoutFindings(before: string, after: string, file: string): string[] {
  const now = scenarios(after)
  const out: string[] = []
  for (const old of scenarios(before)) {
    if (!old.tags.includes(KNOWN_ISSUE)) continue
    const match = now.find((s) => s.title === old.title)
    if (!match) {
      out.push(
        file +
          ': the @known-issue scenario "' +
          old.title +
          '" was removed or renamed; a change may remove its tag, not the scenario.',
      )
      continue
    }
    if (comparable(old) !== comparable(match))
      out.push(
        file +
          ': the @known-issue scenario "' +
          old.title +
          '" was rewritten; only its @known-issue tag may be removed, unless the change declares `lane: qa` and touches this file.',
      )
  }
  return out
}

const under = (file: string, dirs: string[]): boolean =>
  dirs.some((dir) => {
    const d = dir.replace(/\/+$/, '')
    return file === d || file.startsWith(d + '/')
  })

/** The files a QA-lane change claims: `.openspec.yaml` with `lane: qa`, and the proposal's `Touches`. */
function qaLane(root: string): string[] {
  const base = join(root, 'openspec/changes')
  if (!existsSync(base)) return []
  const out: string[] = []
  for (const name of readdirSync(base)) {
    if (name === 'archive') continue
    const dir = join(base, name)
    const yml = join(dir, '.openspec.yaml')
    if (!existsSync(yml) || !/^lane:\s*qa\s*$/m.test(read(yml))) continue
    const proposal = existsSync(join(dir, 'proposal.md')) ? read(join(dir, 'proposal.md')) : ''
    const section = /^## Touches\b[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(proposal)?.[1] ?? ''
    for (const m of section.matchAll(/^- `?([^`\n]+?)`?:?\s*$/gm)) out.push((m[1] ?? '').trim())
  }
  return out
}

/** The e2e feature files the working tree changes against HEAD. Empty when git cannot answer. */
function changedFeatureFiles(root: string): string[] {
  const run = spawnSync('git', ['diff', '--name-only', 'HEAD', '--', 'e2e/features'], {
    cwd: root,
    encoding: 'utf8',
  })
  if (run.status !== 0) return []
  return run.stdout.split('\n').filter((f) => f.endsWith('.feature'))
}

function atHead(root: string, file: string): string {
  const run = spawnSync('git', ['show', 'HEAD:' + file], { cwd: root, encoding: 'utf8' })
  return run.status === 0 ? run.stdout : ''
}

export const scenarioHoldout: RepoCheck = {
  name: 'scenario-holdout',
  blindSpot:
    "Reads the working tree's diff against HEAD for `e2e/features`; it cannot see a rewrite that is already committed, and it returns nothing when git cannot answer (a fixture without a repository). The QA lane is the declared `lane: qa` plus the proposal's `Touches`, so a change that rewrites a scenario without declaring the lane is reported even if a person meant it as QA.",
  run(root) {
    const qa = qaLane(root)
    const out: string[] = []
    for (const file of changedFeatureFiles(root)) {
      if (under(file, qa)) continue
      const before = atHead(root, file)
      if (!before) continue
      out.push(...holdoutFindings(before, read(join(root, file)), file))
    }
    return out
  },
}
