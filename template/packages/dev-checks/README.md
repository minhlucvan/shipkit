# @{{project}}/dev-checks

## What this is

Every invariant the repository promises about its own shape and record, as repo checks that fail `pnpm check`, plus
the four command entry points that drive them. Layer **dev** — the checks may import any layer but an app, and no
product package may import this one (`layer-boundaries`, `package-prefix`; `{{project}}-dev`). Public surface
(`src/index.ts`): the `checks` list and `friction`, every check by name (e.g. `layerBoundaries`, `contractsPurity`,
`contractsLane`, `folderDocs`), the `contracts-lane` fixture symbols `contractsLaneFindings`/`EXEMPT`, the folder
generator `FOLDER_DOCS_MARKER`/`folderDocs`/`runFoldersCli`, and the entry points `checkMain`, `frictionMain` and
`runModulesCli`.

## Where to start

- Entry point: `src/index.ts`; `src/registry.ts` is the ordered list `pnpm check` runs — add a check to its folder and
  register it there, cheap structural checks first, `friction` last because it counts the warn-mode findings above it.
- Checks live in `src/structure/` (layers, size, folders, modules, scripts), `src/docs/` (roadmap, skills, openspec,
  findings, test naming), `src/design/` (boards, tokens, the design kit) and `src/domain/` (contracts lane, env,
  sandbox, telemetry, agent); the CLIs are `src/check-cli.ts`, `src/friction-cli.ts`, `src/structure/folders-cli.ts`
  and `src/structure/modules-cli.ts`.
- Commands: `pnpm check` (`scripts/check.ts`), `pnpm friction` (`scripts/friction.ts`), `pnpm folders`
  (`scripts/folders.ts`) and `pnpm modules` (`scripts/modules.ts`), all registered in the root `package.json`.
- Tests: in-package `src/design/kit/config.test.ts`, `src/design/kit/portability.test.ts`,
  `src/design/verification-shape.test.ts` and `src/docs/team.test.ts`; from `scripts/`, `scripts/checks.test.ts`,
  `scripts/design-gates.test.ts`, `scripts/origin-name.test.ts`, `scripts/fixtures/design-kit/fixture.test.ts` and
  `scripts/lib/tracker/{tracker,guards,knowledge,traceability}.test.ts`.
- Owned by `add-dev-checks-package`; `folder-docs` arrived with `add-folder-contracts` and the design kit with
  `move-design-kit-into-dev-checks` ([[eng-gate]]).
