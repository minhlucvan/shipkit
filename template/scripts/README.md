# scripts

## What this is

The command entry points. Every file here is a **shim**: at most 40 lines, importing `node:*`, a
relative module, or `@{{project}}/dev-*` and nothing else. The implementation lives in the `dev-*`
packages under [packages/](../packages/README.md); the shim only wires the command name to it.

The root `package.json` scripts are the public command surface — `pnpm verify`, `pnpm check`,
`pnpm build:tracker`, `pnpm wave:start`, `pnpm run:roadmap`, `pnpm folders`. Those names appear in
`AGENTS.md`, `GOAL.md`, the skills and the procedures, so the package is the implementation and the
script is the entry.

## Where to start

- `scripts/check.ts` → `@{{project}}/dev-checks`; `scripts/verify.ts` → `@{{project}}/dev-gate`;
  `scripts/build-tracker.ts` and `scripts/wave.ts` → `@{{project}}/dev-tracker`.
- To move logic out of a shim: [docs/engineering/eng-dev.md](../docs/engineering/eng-dev.md) and the
  `{{project}}-dev` skill.
- Tests that exercise more than one package may live here (`scripts/checks.test.ts` does); a test
  beside its subject lives in the package.
