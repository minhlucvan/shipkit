/**
 * The gate: what `pnpm verify` runs, in order, and what `pnpm verify:changed` runs while iterating.
 * `FULL_GATE` is deliberately a data table — printing it is how a move proves it did not change what the gate runs.
 */

export { verifyChangedMain } from './verify-changed-cli'
/** The two command entry points; the shims under `scripts/` pass the root and the environment in. */
export { verifyMain } from './verify-cli'
export type { GateStep } from './verify-plan'
export { FULL_GATE, plan, runSteps } from './verify-plan'
