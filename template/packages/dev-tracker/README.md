# @{{project}}/dev-tracker

## What this is

The roadmap engine: the model the roadmap is derived from, the guards that hold its notes honest, the tracker build
and render, the product vault CLI, and running a wave — what `pnpm build:tracker`, `pnpm tracker:*`,
`pnpm wave:start|land`, `pnpm run:roadmap` and `pnpm product` do. Layer **dev** (`{{project}}-dev`). Public surface
(`src/index.ts`): the model `derive`, `roadmapNotes`/`links`/`str`; the guards `coverageFindings`, `goalFindings`,
`traceabilityFindings`, `FINDINGS`/`findingFindings`; the tracker build `buildTracker`/`writeGenerated`/
`buildTrackerMain`; the wave `planWave`/`waveMain`/`startChange`/`landChange`; the loop `runRoadmapMain`, `diagnose`,
`statusLines`, `boardHash`/`changedSinceChange`; `productMain`; and the process symbols (`manifestFor`, `observe`,
`settle`, `gateSample`, `retroSample`).

## Where to start

- Entry point: `src/index.ts`; the code sits in `src/roadmap/` (notes, derive, guards, format), `src/run/` (build,
  wave, start, land, diagnose, the roadmap loop and its journal), `src/product/` (the vault CLI) and `src/process/`.
- Commands, all shims registered in the root `package.json`: `pnpm build:tracker` and `pnpm tracker:*`
  (`scripts/build-tracker.ts`), `pnpm wave:start|land` (`scripts/wave.ts`), `pnpm run:roadmap`
  (`scripts/run-roadmap.ts`) and `pnpm product` (`scripts/product.ts`).
- Tests: in-package `src/run/start.test.ts`, `src/run/team.test.ts` and `src/run/resources/resources.test.ts`; from
  `scripts/`, `scripts/lib/tracker/*.test.ts`, `scripts/lib/product/product.test.ts`,
  `scripts/design-gates.test.ts` and `scripts/lib/friction.test.ts`.
- Owned by `add-dev-tracker-package`; the coord entry moved in with `move-coord-entry-into-dev-tracker` and the process
  optimizer is adopted by `adopt-process-optimizer-in-dev-loop` ([[eng-dev]]).
