import type { RepoCheck } from '@{{project}}/dev-core'
import { read, rel, walk } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { importSpecifiers } from './shared'

/**
 * The dev domain's own rule: a file under `scripts/` is an entry point over `packages/dev-*`, not a home
 * for logic. `scripts-thin` reads the line count and the literal import specifiers of every production file
 * under `scripts/**`, and `scripts/scripts-thin-baseline.json` lists the files that still hold logic, with
 * the count each may not exceed.
 *
 * The baseline only shrinks, like `directory-width`'s: a row whose file is inside the budget must go, and a
 * row whose file got shorter must be lowered. It is the migration's worklist, one row per change that moves
 * a group into its own `dev-*` package; when the last one lands the file is empty and `scripts/` holds only
 * shims. A baselined file is measured for length only, so its imports are not judged until the change that
 * removes it.
 */
const SHIM_LINES = 40
const BASELINE = 'scripts/scripts-thin-baseline.json'
const PRODUCTION = /\.(ts|tsx|mts)$/
const TEST_FILE = /\.(test|spec)\.tsx?$/

/** The shrink-only ratchet: each file under `scripts/` that already holds logic, with the count it may not pass. */
function baseline(root: string): Record<string, number> {
  const file = join(root, BASELINE)
  if (!existsSync(file)) return {}
  return (JSON.parse(read(file)) as { files?: Record<string, number> }).files ?? {}
}

/** A file's line count as `wc -l` reports it: one trailing newline is the end of the last line, not another. */
const lineCount = (text: string) => text.replace(/\n$/, '').split('\n').length

export const scriptsThin: RepoCheck = {
  name: 'scripts-thin',
  blindSpot:
    'Counts lines and literal import specifiers in production files under scripts/**; it cannot tell whether a short file is a shim or a very small piece of logic, a dynamic import built from a variable is invisible to it, a relative path that leaves scripts/ is not an import it can judge, and a file listed in the baseline is measured for length only, so its imports are unchecked.',
  run(root) {
    const findings: string[] = []
    const recorded = baseline(root)
    const seen = new Set<string>()
    for (const file of walk(join(root, 'scripts'))) {
      if (!PRODUCTION.test(file) || TEST_FILE.test(file)) continue
      const r = rel(root, file)
      const text = read(file)
      const lines = lineCount(text)
      const row = recorded[r]
      if (row === undefined) {
        if (lines > SHIM_LINES)
          findings.push(
            `${r} is ${lines} lines, over the ${SHIM_LINES}-line shim budget; move its logic into a dev-* package.`,
          )
        for (const spec of importSpecifiers(text)) {
          if (!spec.startsWith('@{{project}}/') || spec.startsWith('@{{project}}/dev-')) continue
          findings.push(
            `${r} imports ${spec}; a script under scripts/ may import node:*, @{{project}}/dev-* and relative modules only.`,
          )
        }
        continue
      }
      seen.add(r)
      if (lines > row)
        findings.push(
          `${r} is ${lines} lines, over its baseline of ${row}; move its logic into a dev-* package rather than growing it.`,
        )
      else if (lines < row)
        findings.push(
          `lower the baseline for ${r}: ${row} recorded, ${lines} found; the baseline only shrinks.`,
        )
      else if (lines <= SHIM_LINES)
        findings.push(
          `remove ${r} from the baseline: it is ${lines} lines, inside the ${SHIM_LINES}-line shim budget.`,
        )
    }
    for (const r of Object.keys(recorded))
      if (!seen.has(r))
        findings.push(`remove ${r} from the baseline: no such production file under scripts/.`)
    return findings
  },
}
