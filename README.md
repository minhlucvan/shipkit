# shipkit

The development framework and monorepo scaffold extracted from a working repository, ready to drop into any project.

## What is in the template

```
template/
  AGENTS.md  CLAUDE.md  CONTEXT.md  README.md  GOAL.md     the agent contract
  package.json  pnpm-workspace.yaml  turbo.json  tsconfig*  biome.json  vitest.config.ts
  scripts/            entry shims only (scripts-thin holds the line)
  packages/dev-core   the repo tree reader, the RepoCheck contract, the ratchets
  packages/dev-checks the repository's invariants: pnpm check, friction, folders, modules
  packages/dev-gate   the gate: pnpm verify, pnpm verify:changed
  packages/dev-openspec  the OpenSpec lifecycle-skill bridge
  packages/dev-tracker   the roadmap engine and the autonomous loop
  packages/contracts  packages/config      L0 placeholders
  openspec/           config, README, AGENTS and seven local schemas over one shared template pool
  .agents/skills/     the routed developer roster (openspec-* is generated)
  docs/engineering/   how the repository is built
  docs/procedures/    step-by-step how-tos, one skill each
  docs/product/       the vault seeds: home, architecture, strategy, decisions, roadmap, rules
  e2e/                Gherkin + playwright-bdd, `missingSteps: fail-on-gen`
  folders.config.json the folder contract every configured folder must satisfy
```

What it gives a project on day one: `pnpm check` (40 invariants), `pnpm verify` (lint, typecheck, check, test,
specs, e2e generation), `pnpm build:tracker` and `pnpm run:roadmap` (a roadmap that plans waves, ships them and
keeps a journal), a routed skill roster, a ratchet on the process's own cost, and a spec workflow with pasted proof.

## Use it

```bash
node create.mjs ../my-project --name my-project --title "My project"
cd ../my-project
pnpm install
pnpm lint:fix        # the formatter reflows around the real name length
pnpm build:tracker   # the todo appears in GOAL.md
pnpm friction --update   # the ratchet baseline is this tree's own numbers
pnpm check && pnpm verify
```

The two middle steps are why the template ships no baseline and no generated files: `friction` measures this tree,
and its numbers depend on the name, so a project creates its own baseline once. Until it does, `pnpm check` fails
with the one command that fixes it.

The script copies `template/`, substitutes `{{project}}` (scope, skill prefix), `{{Project}}` and `{{PROJECT}}`
(environment variables), renames the paths that carry the token, and runs `git init`. It refuses a non-empty target:
an instantiation is a create, never a merge.

## What to do next

1. **Say what the project is.** `AGENTS.md` line 3, `README.md` and `CONTEXT.md` are placeholders with the shape
   written in; fill them before the first change.
2. **Describe the architecture** in `docs/product/architecture/architecture.md`, then add the packages it needs
   ([`docs/procedures/proc-add-package.md`](template/docs/procedures/proc-add-package.md)).
3. **Write the first product note and its `rm-` change** in `docs/product/`; `roadmap-coverage` fails an
   unshipped feature no change delivers.
4. **Run `pnpm friction --update`** once the tree settles: that writes the ratchet baseline.
5. **Delete what the project does not use.** The seven schemas, the checks and the skills are a starting set, not a
   minimum: a schema nobody uses is scope the project has not earned yet. Each lives in one file plus one registry
   row.

## The conventions it assumes

- **Cloudflare-shaped where it touches infrastructure.** `infra-*` owns one Cloudflare primitive each
  (`infra-d1`, `infra-r2`, `infra-do`, `infra-workflows`, `infra-kv`, `infra-queue`, `infra-sandbox`,
  `infra-ai-gateway`, `infra-analytics`). A project on another platform deletes `MAPPED_PRIMITIVES` in
  `packages/dev-checks/src/structure/layers.ts` and keeps `layer-boundaries`, which is platform-agnostic.
- **pnpm + turbo + biome + vitest**, exact versions, `catalog:` for shared ones.
- **One-way layers**: `contracts`/`config` (L0) → `infra-*` (L1) → `domain-*`/`web-*` (L2) →
  `feature-core` (L3) → `feature-*` (L4); `dev-*` above the graph; nothing imports an app.
- **The tooling is product code too**: `packages/dev-*`, with `scripts/` shims capped at 40 lines.
- **An optional pure sub-graph.** The template carries no engine: a project that needs one (a renderer, a compiler,
  a rules engine) adds a directory of pure packages and two checks in the same style as `layer-boundaries` —
  "the sub-graph imports no platform package" and "the core holds no clock, random or I/O". The extracted kit left
  that pattern behind with the product it came from; re-add it deliberately, by a change that needs it.

## Requirements

Node 24+, pnpm 12+ (`corepack enable`). Nothing else: the gate needs no network, no database and no account.

## Keeping the template honest

The template is generated from a working repository, so it drifts the moment that repository's framework improves.
The rule when you improve the framework in a project: copy the improvement back here, then re-instantiate into a
scratch directory and run `pnpm check && pnpm verify` there before committing.
