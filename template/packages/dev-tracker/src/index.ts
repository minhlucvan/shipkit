/**
 * The roadmap engine: the model the roadmap is derived from, the guards that hold its notes honest, the tracker
 * build and render, and running a wave — what `pnpm build:tracker`, `pnpm tracker:*`, `pnpm wave:start|land` and
 * `pnpm run:roadmap` do (`add-dev-tracker-package`).
 *
 * This barrel is the public surface, and it is deliberately explicit: only what the root shims, the repo checks
 * and the hooks import. The three folders behind it are internal and may regroup without touching a caller.
 */

/** The design gate: the board a change reaches, and whether it owns it. */
export { boardHash, changedSinceChange } from './design/design-gate'
export { compounding, compoundingReport } from './process/compounding'
/** The loop as a process: its manifests, the sample log, and the optimizer's findings and verdicts. */
export {
  frictionFindings,
  judgeExperiment,
  manifestFor,
  observe,
  settle,
  startExperiment,
} from './process/controller'
export { FRICTION_RATCHETS, frictionManifest } from './process/manifests'
export {
  appendSamples,
  gateSample,
  readEvents,
  readRecords,
  readSamples,
  retroSample,
  sessionSamples,
} from './process/samples'
/** `pnpm product`: the vault reader and its five subcommands (`add-product-cli`). */
export { productMain } from './product/cli'
export { designGaps } from './roadmap/change-state'
export { derive } from './roadmap/derive'
export type { FindingCount } from './roadmap/findings'
export { FINDINGS, findingFindings } from './roadmap/findings'
export { coverageFindings, formatFindings, goalFindings } from './roadmap/guards'
/** The model: notes, derive, change state, and the format, coverage and traceability guards. */
export { links, roadmapNotes, str } from './roadmap/notes'
export { traceabilityFindings } from './roadmap/traceability'
/** Running a wave: build, render, plan, run, land, start, and the run-efficiency numbers. */
export { buildTracker, trackerFindings, writeGenerated } from './run/build'
/** The three command entry points. Each returns the exit code its shim under `scripts/` exits with. */
export { buildTrackerMain } from './run/build-cli'
export { diagnose } from './run/diagnose'
export type { Metrics } from './run/efficiency'
export {
  appendJournal,
  journalLine,
  parseResult,
  timedOutTests,
  timeoutVerdict,
} from './run/efficiency'
export { knowledgeEntries, knowledgeFilesIn, knowledgeFor, knowledgeSection } from './run/knowledge'
export { landChange } from './run/land'
export { guardLearn } from './run/learn-guard'
export { statusLines } from './run/render'
export { runRoadmapMain } from './run/roadmap-cli'
export type { Step, Totals } from './run/run'
export { after, claudeArgs, type LoopAction, runState } from './run/run'
export { startChange } from './run/start'
export { planWave } from './run/wave'
export { waveMain } from './run/wave-cli'
