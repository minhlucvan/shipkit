---
name: {{project}}-dev
description: "Changing the repository's own tooling: a dev-* package, the gate, the checks or the tracker. Load when repo tooling moves, or when scripts-thin and package-prefix guard a dev-* boundary."
---

# The dev domain

The repository's own tooling — the gate, the repo checks, the roadmap tracker, the generators and hooks, the
test harness — lives in `packages/dev-*`, not in `scripts/`. Decision: `adr-046-a-dev-tooling-domain-and-the-dev-schema`;
the packages and their blind spots: [[eng-packages]]; the gate: [[eng-gate]].

## The layer

- A package named `dev-*` declares `"shipkit": { "layer": "dev" }`.
- It may import any layer but an app, and any other `dev-*` package. There are no ranks inside the domain.
- Nothing under `apps/`, `packages/` or `plugins/` may import it. `layer-boundaries` names the dev rule in that
  finding; `package-prefix` maps the prefix. There is deliberately no separate `dev-boundary` check.

## A change to the domain

`pnpm wave:start <id> --schema dev`. The schema's own artifact is `tooling.md`: the command surface before and
after, the packages the change adds or removes, and the vocabulary it deletes. A change that moves no command
surface is a `core` change.

## A script under `scripts/`

A file under `scripts/` is an entry shim over a package: at most 40 lines, and no workspace package outside
`@{{project}}/dev-*`. `scripts/scripts-thin-baseline.json` lists the files that still hold logic, with the count each
may not pass; it only shrinks, so the change that moves a group deletes that group's rows.

The command names are fixed: `pnpm check`, `pnpm verify`, `pnpm wave:start`, `pnpm build:tracker` appear in
`AGENTS.md`, `GOAL.md`, the skills and the procedures. The package is the implementation; the script is the entry.

## Migration order

`dev-core` (built) → `dev-tracker` → `dev-checks` → `dev-gate` → `dev-env` → `dev-agent` → `dev-hooks` →
`dev-testkit`. `dev-core` is first because it depends on nothing else in the domain. `dev-checks` imports
`dev-tracker` (three check modules read the tracker in production code), so the tracker precedes it.

## Pitfalls

- A repo-tooling test may stay under `scripts/` while its subject moves; `checks.test.ts`, `design-gates.test.ts`
  and `origin-name.test.ts` all test `scripts/lib/**` from `scripts/`.
- `contracts-lane` fails on a name two packages export. Prefer a more specific name (`RepoCheck` over `Check`) to
  an `EXEMPT` row, which must name the change that removes it.
- A change that deletes a tooling concept proves it with a grep for the deleted symbols (`pnpm coord`, `run/coord`,
  `{{project}}-wave-worker`), never the ordinary words: `worker` and `lane` are also the product's (`apps/agent-worker`,
  `contracts-lane`) and drown the signal, which is how three live skills kept pointing at a deleted procedure after
  the removal commit.
- Adding a schema also means `SCHEMAS` in `packages/dev-tracker/src/roadmap/format.ts`: its test compares that list with the
  directories under `openspec/schemas/`.
- `friction` ratchets `processDocsLines` and `skillDescTokens` with no tolerance. Down is free
  (`pnpm friction --update`); up is `pnpm friction --raise <metric> --reason "<why>"`, never silently.
- `pnpm lint` cannot run inside `.claude/worktrees/` (L-004), so run `biome check --write` on your changed paths
  **before** generating or regenerating a ratchet baseline: a baseline measures the tree that ships, and the
  formatter is what moves it (`add-dev-domain-standard`).

## Related

- [[eng-dev]] — running the thing locally
- [[eng-monorepo]] — the layer rule and the layout, including the folder contract
- [[eng-gate]] — the checks; a group folder's `AGENTS.md` must name the one that governs it (`folder-docs`)
- [[eng-packages]] — the module guards (`domain-anatomy`, `domain-purity`, `page-adapter`, …) and their
  baselines under `scripts/module-baseline/`; `pnpm modules <id>` is the inspector a `dev` change owns
