/**
 * The dev domain's kernel: the repository tree as text, the contract a check implements, and the numbers
 * the gate ratchets. It imports nothing internal and nothing from the product, so every other `dev-*`
 * package and every `scripts/*` shim can depend on it (`add-dev-domain-standard`).
 */

/** A `--flag value` pair from `process.argv`. */
export { argValue } from './args'
/** The ratchet: what an agent must read, and how much of it, with a committed baseline. */
export type { Measures, Metric } from './friction'
export {
  BASELINE,
  BOOT_FILES,
  METRICS,
  measure,
  raise,
  readBaseline,
  update,
} from './friction'
/** Wrangler and other committed config is JSONC; `JSON.parse` refuses it. */
export { parseJsonc, readJsonc } from './jsonc'
/** Reading the repository: `walk`, `read`, `frontmatter`, and the workspace's package directories. */
export type { WorkspaceGroup } from './repo'
export { frontmatter, isPorted, read, rel, walk, workspaceDirs } from './repo'
/** How a check's rows and a gate step's output print, in quiet and verbose mode. */
export type { CheckRow } from './report'
export { formatChecks, formatSteps, isQuiet } from './report'
/** One gate step's outcome, as the runner records it and the report prints it. */
export type { StepResult } from './step'
/** The machine-dependent numbers `pnpm friction` reports beside the deterministic ones. */
export type { Tripwire } from './tripwires'
export { tripwires } from './tripwires'
/** The contract a repo check implements, and the modes it may report in. */
export type { CheckMode, CheckOptions, RepoCheck } from './types'
