# @{{project}}/dev-core

## What this is

The dev domain's kernel: the repository tree as text, the contract a repo check implements, and the numbers the gate
ratchets. Layer **dev** — it imports nothing internal and nothing from the product, so every other `dev-*` package and
every `scripts/*` shim may depend on it, and nothing under `apps/`, `packages/` or `plugins/` may import it
(`layer-boundaries` and the prefix rule in `package-prefix`; `{{project}}-dev`). It owns no command and no check: it is
the `RepoCheck` contract that `packages/dev-checks/src/registry.ts` registers. Public surface (`src/index.ts`): the
readers `read`, `walk`, `rel`, `frontmatter`, `workspaceDirs`, `isPorted` and `parseJsonc`/`readJsonc`; the
contract `RepoCheck`/`CheckMode`/`CheckOptions` and the `CheckRow`/`StepResult` shapes; the quiet and verbose
printers `isQuiet`, `formatChecks`, `formatSteps`; the friction ratchet `METRICS`/`Measures`/`Metric`/
`BASELINE`/`measure`/`readBaseline`/`update`/`raise`; the machine `tripwires`; and `argValue`.

## Where to start

- Entry point: `src/index.ts`; `src/repo.ts` is the tree reader, `src/types.ts` the `RepoCheck` contract, and
  `src/report.ts`, `src/step.ts`, `src/friction.ts`, `src/tripwires.ts`, `src/jsonc.ts` and `src/args.ts` the rest.
- Tests: `scripts/lib/walk.test.ts`, `scripts/lib/report.test.ts`, `scripts/lib/friction.test.ts` and
  `scripts/lib/tracker/args.test.ts` drive it from `scripts/` (a repo-tooling test may stay there while its subject
  moves). It has no test inside the package.
- Registered by its consumers: every check in `packages/dev-checks/src/registry.ts` implements its `RepoCheck`, and
  the root `package.json` lists `@{{project}}/dev-core` at `workspace:*`.
- Owned by `add-dev-domain-standard`; it is first in the domain's migration order (`{{project}}-dev`).
