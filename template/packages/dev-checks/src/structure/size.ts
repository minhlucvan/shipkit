import type { RepoCheck } from '@{{project}}/dev-core'
import { isPorted, read, rel, walk, workspaceDirs } from '@{{project}}/dev-core'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { sourceFiles } from './shared'

/**
 * The per-file budgets: a production source file stays small enough to hold one job. `file-budget` blocks on
 * the hard numbers; `file-complexity` warns, because a regex decision count is a hint and not a measurement.
 * The numbers were set against the tree that introduced them — the maxima then were 224 lines, 7 exports and
 * 51 decision points — so they bind growth rather than punish the present (`add-file-budget-check`).
 */
const MAX_LINES = 400
const MAX_EXPORTS = 12
const MAX_DECISIONS = 60

/** A test file is not production code; `test-naming` owns what a test is called. */
const TEST_FILE = /\.(test|spec)\.tsx?$/
/** Compiled from `resources/design-source`; a generated table is not a hand-written file. */
const GENERATED = new Set(['packages/web-ui/src/tokens.ts'])

/** Top-level declarations that add a reason for the file to change. Re-export lists are not counted. */
const EXPORT = /^export\s+(?:async\s+)?(?:const|let|var|function|class|interface|type|enum)\b/gm
/** A crude cyclomatic count: branching keywords and operators. `?` is a ternary, not `?.` or `??`. */
const DECISION = /&&|\|\||\?\?|\b(?:if|for|while|case|catch)\b|\?(?![.?])/g

/** Every production source file the budgets apply to: package `src/**` and the root `scripts/**`. */
function budgetFiles(root: string): string[] {
  const out: string[] = []
  for (const group of ['packages', 'apps', 'plugins', 'engine', 'bench'] as const)
    for (const dir of workspaceDirs(root, group)) if (!isPorted(dir)) out.push(...sourceFiles(dir))
  for (const file of walk(join(root, 'scripts')))
    if (/\.tsx?$/.test(file) && !TEST_FILE.test(file)) out.push(file)
  return out.filter((file) => !GENERATED.has(rel(root, file)))
}

export const fileBudget: RepoCheck = {
  name: 'file-budget',
  blindSpot:
    'Counts lines and top-level `export` declarations in production `src/**` and `scripts/**`; it cannot tell whether a short file does three unrelated jobs, and it exempts the generated token authority and test files. A long declarative table is reported as if it were tangled.',
  run(root) {
    const findings: string[] = []
    for (const file of budgetFiles(root)) {
      const r = rel(root, file)
      const text = read(file)
      const lines = text.split('\n').length
      const exports = text.match(EXPORT)?.length ?? 0
      if (lines > MAX_LINES)
        findings.push(
          `${r} is ${lines} lines, over the ${MAX_LINES}-line budget; split it by responsibility.`,
        )
      if (exports > MAX_EXPORTS)
        findings.push(
          `${r} declares ${exports} top-level exports, over the ${MAX_EXPORTS}-export budget; one file, one reason to change.`,
        )
    }
    return findings
  },
}

export const fileComplexity: RepoCheck = {
  name: 'file-complexity',
  mode: 'warn',
  blindSpot:
    'Counts decision-point tokens with a regular expression, so operators inside comments and strings count, and a deeply nested expression scores as one. It measures text, not control flow; the budget is advice, which is why the check warns.',
  run(root) {
    const findings: string[] = []
    for (const file of budgetFiles(root)) {
      const points = read(file).match(DECISION)?.length ?? 0
      if (points > MAX_DECISIONS)
        findings.push(
          `${rel(root, file)} has ${points} decision points, over the ${MAX_DECISIONS}-point budget; extract a function or a table.`,
        )
    }
    return findings
  },
}

/**
 * The directory budget: a directory holds at most this many files at one level, so a package grows by folders
 * (one per component, aggregate or domain) and not by a longer list. Tests, stories and index files count.
 * A ported package is not skipped: the rule is about layout, and a ported tree is baselined like any other.
 */
const MAX_DIRECTORY_FILES = 20
/** Directories whose width is not hand-made: generated migrations, recorded fixtures, build output. Matched by name. */
const WIDTH_EXEMPT = new Set(['migrations', 'fixtures', '__fixtures__', 'generated', 'node_modules', 'dist'])
/** The shrink-only ratchet: each directory already over the limit, with the count it may not exceed. */
const WIDTH_BASELINE = 'scripts/directory-width-baseline.json'
const WIDTH_HINT =
  'group them into subfolders by responsibility (one folder per component, aggregate or domain)'

/** The direct file count of every directory under `dir`, keyed by repo-relative path. */
function directoryWidths(root: string, dir: string, out: Map<string, number>): void {
  if (!existsSync(dir)) return
  let files = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) files++
    else if (!WIDTH_EXEMPT.has(entry.name)) directoryWidths(root, join(dir, entry.name), out)
  }
  out.set(rel(root, dir), files)
}

function widthBaseline(root: string): Record<string, number> {
  const file = join(root, WIDTH_BASELINE)
  if (!existsSync(file)) return {}
  return (JSON.parse(read(file)) as { directories?: Record<string, number> }).directories ?? {}
}

export const directoryWidth: RepoCheck = {
  name: 'directory-width',
  blindSpot:
    'Counts the files directly in each directory under a workspace `src`; it cannot tell whether a grouping is the right one or a file sits in the correct folder, and a flat directory under the limit is allowed. The baseline excuses the offenders it records, so those stay flat until their own change splits them.',
  run(root) {
    const widths = new Map<string, number>()
    for (const group of ['packages', 'apps', 'plugins', 'engine', 'bench'] as const)
      for (const dir of workspaceDirs(root, group)) directoryWidths(root, join(dir, 'src'), widths)
    const baseline = widthBaseline(root)
    const findings: string[] = []
    for (const [dir, count] of widths) {
      const recorded = baseline[dir]
      if (recorded === undefined && count > MAX_DIRECTORY_FILES)
        findings.push(
          `${dir} holds ${count} files, over the ${MAX_DIRECTORY_FILES}-file limit; ${WIDTH_HINT}.`,
        )
      else if (recorded !== undefined && count > recorded)
        findings.push(
          `${dir} holds ${count} files, over its baseline of ${recorded}; ${WIDTH_HINT} rather than adding beside what is there.`,
        )
    }
    for (const [dir, recorded] of Object.entries(baseline)) {
      const count = widths.get(dir) ?? 0
      if (count <= MAX_DIRECTORY_FILES)
        findings.push(
          `remove ${dir} from the baseline: it holds ${count} files, inside the ${MAX_DIRECTORY_FILES}-file limit.`,
        )
      else if (count < recorded)
        findings.push(
          `lower the baseline for ${dir}: ${recorded} recorded, ${count} found; the baseline only shrinks.`,
        )
    }
    return findings
  },
}
