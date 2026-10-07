import type { RepoCheck } from '@{{project}}/dev-core'
import { read } from '@{{project}}/dev-core'
import { knowledgeEntries, knowledgeFilesIn } from '@{{project}}/dev-tracker'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const LEDGER = 'docs/engineering/eng-lessons.md'
const OPEN_LESSONS = 20
const KNOWLEDGE_BUDGET = 40
const AGENTS_BUDGET = 100
const SKILL_BUDGET = 100
const CARRIES_MARKERS = [
  'AGENTS.md',
  '.agents/skills/{{project}}-run-roadmap/SKILL.md',
  'docs/procedures/proc-autonomous-roadmap.md',
]

const lineCount = (text: string) => text.replace(/\n$/, '').split('\n').length

/** The lessons table: every row of six filled cells, an `L-NNN` id and a numeric Hits. */
function ledgerFindings(text: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  let rows = 0
  for (const line of text.split('\n')) {
    if (!line.startsWith('|') || /^\|[\s|:-]+\|$/.test(line)) continue
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim())
    if (cells[0] === 'ID') continue
    rows++
    const id = cells[0] ?? ''
    if (cells.length !== 6 || cells.some((c) => !c) || !/^L-\d{3}$/.test(id) || !/^\d+$/.test(cells[5] ?? ''))
      out.push(
        `${LEDGER}: row "${id}" needs ID | Symptom | Root cause | Lesson | Evidence | Hits, an L-NNN id and a numeric Hits.`,
      )
    else if (seen.has(id)) out.push(`${LEDGER}: duplicate ${id}; a recurrence bumps Hits on the one row.`)
    seen.add(id)
  }
  if (rows > OPEN_LESSONS)
    out.push(
      `${LEDGER}: ${rows} open lessons, the budget is ${OPEN_LESSONS}. Absorb or retire one (delete the row) first.`,
    )
  return out
}

/** Protected markers must open and close in turn, and at least one pair must exist. */
function markerFindings(file: string, text: string): string[] {
  let open = false
  let pairs = 0
  for (const m of text.matchAll(/<!-- protected:(start|end) -->/g)) {
    if ((m[1] === 'start') === open)
      return [`${file}: protected marker out of order; markers must alternate start, end.`]
    open = m[1] === 'start'
    if (!open) pairs++
  }
  return open || pairs === 0
    ? [`${file}: needs a balanced <!-- protected:start --> / <!-- protected:end --> marker pair.`]
    : []
}

function projectSkills(root: string): string[] {
  const dir = join(root, '.agents/skills')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((n) => n.startsWith('{{project}}-') && existsSync(join(dir, n, 'SKILL.md')))
    .map((n) => `.agents/skills/${n}/SKILL.md`)
}

export const learning: RepoCheck = {
  name: 'learning',
  blindSpot:
    'Proves the lessons queue is well formed and the instruction files stay inside their size budget with their protected markers intact; it cannot tell whether a lesson is true or an absorbed edit made a step clearer.',
  run(root) {
    const out: string[] = []
    if (existsSync(join(root, LEDGER))) out.push(...ledgerFindings(read(join(root, LEDGER))))
    const budgets: Array<[string, number]> = [
      ['AGENTS.md', AGENTS_BUDGET],
      ...projectSkills(root).map((f): [string, number] => [f, SKILL_BUDGET]),
    ]
    for (const [file, budget] of budgets) {
      if (!existsSync(join(root, file))) continue
      const n = lineCount(read(join(root, file)))
      if (n > budget)
        out.push(`${file}: ${n} lines, the budget is ${budget}. Merge or delete text before adding any.`)
    }
    for (const file of knowledgeFilesIn(root)) {
      const n = lineCount(read(join(root, file)))
      if (n > KNOWLEDGE_BUDGET)
        out.push(
          `${file}: ${n} lines, the budget is ${KNOWLEDGE_BUDGET}. Promote or delete an entry before adding another.`,
        )
      for (const e of knowledgeEntries(root, file)) {
        const missing = [
          !e.symptom && 'Symptom',
          !e.rule && 'Rule',
          !e.evidence && 'Evidence',
          !e.confirmed && 'Confirmed',
          !Number.isFinite(e.hits) && 'Hits',
        ].filter(Boolean)
        if (missing.length) out.push(`${file}: entry "${e.title}" needs ${missing.join(', ')}.`)
        else if (e.hits >= 2 && !e.promoted)
          out.push(
            `${file}: "${e.title}" has ${e.hits} hits and is not promoted to a check; promote it or delete it.`,
          )
      }
    }
    for (const file of CARRIES_MARKERS)
      if (existsSync(join(root, file))) out.push(...markerFindings(file, read(join(root, file))))
    return out
  },
}
