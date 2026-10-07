# @{{project}}/dev-gate

## What this is

The gate: the ordered table of steps `pnpm verify` runs and the affected-only plan `pnpm verify:changed` runs. Layer
**dev** (`{{project}}-dev`). Public surface (`src/index.ts`): `FULL_GATE`, `plan`, `designPlan` and `runSteps`, the
`GateStep` type, and the two entry points `verifyMain` and `verifyChangedMain`. `FULL_GATE` is deliberately a data
table — printing it is how a move proves it did not change what the gate runs.

## Where to start

- Entry point: `src/index.ts`; `src/verify-plan.ts` holds `FULL_GATE`, `plan`, `designPlan` and `runSteps`, and
  `src/verify-cli.ts` and `src/verify-changed-cli.ts` are the runners.
- Commands: `pnpm verify` (`scripts/verify.ts`) and `pnpm verify:changed` (`scripts/verify-changed.ts`), registered in
  the root `package.json`.
- Tests: `src/verify-plan.test.ts`.
- Owned by `add-dev-gate-package` ([[eng-gate]], `{{project}}-verify`).
