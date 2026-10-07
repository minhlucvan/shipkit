---
type: engineering
title: "Local development and the tooling domain"
aliases: [Local dev, Dev loop, dev-*]
status: active
tags: [engineering, engineering/monorepo]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Local development and the tooling domain

The loop for working on {{project}}, and the rule that keeps its own tooling out of the product.

## Start

```bash
pnpm install
pnpm check          # the repository's invariants
pnpm verify         # the whole gate: lint, typecheck, check, test, specs
pnpm verify:changed # only what your uncommitted files can affect, while iterating
```

`pnpm check:list` prints every check and what it does not prove. `pnpm modules <id>` prints a module's declared
surface. `pnpm folders --check` reports the folder contract without writing. `pnpm friction` prints the ratchets and
the tripwires. `pnpm build:tracker`, `pnpm tracker:next` and `pnpm run:roadmap` are the roadmap ([[eng-traceability]],
[[proc-autonomous-roadmap]]).

No Cloudflare account, no network and no database are needed for any of it. When the first Worker lands, `wrangler
dev` and the emulated bindings arrive with it ([[eng-apps]]).

## The tooling domain

The repository's own tooling is `packages/dev-*`, not `scripts/`. Every file under `scripts/` is a **shim**: at
most 40 lines, importing only `node:*`, a relative module, or `@{{project}}/dev-*`. The implementation lives in the dev
packages; the shim only wires the command name to it. `scripts-thin` holds that line, with a baseline that only
shrinks.

```
packages/dev-core      the kernel: the repo tree reader, the RepoCheck contract, the ratchets, the report formatter
packages/dev-checks    the repository's invariants: pnpm check, pnpm friction, pnpm folders, pnpm modules
packages/dev-gate      the gate: pnpm verify, pnpm verify:changed
packages/dev-openspec  the OpenSpec lifecycle-skill bridge: pnpm sync:openspec-skills
packages/dev-tracker   the roadmap engine: build:tracker, tracker:*, wave:start|land, run:roadmap, product
```

A dev package may import any layer but an app, and other dev packages. Nothing under `engine/`, `apps/` or
`packages/` may import one: the dev domain reads the repository, and the product does not depend on its tooling.
`layer-boundaries` names that rule.

## Changing the tooling

- A change to the domain uses `--schema dev` and writes `tooling.md`: the command surface before and after, the
  packages added or removed, the vocabulary deleted ([[proc-add-check]], [[proc-add-skill]]).
- Keep the command names. `pnpm check`, `pnpm verify`, `pnpm wave:start` and `pnpm run:roadmap` appear in
  `AGENTS.md`, `GOAL.md`, the skills and the procedures; only what they call changes.
- The doc ratchets are not advisory: `friction` caps process-doc lines and boot tokens. Going up needs
  `pnpm friction --raise <metric> --reason "<why>"` ([[eng-friction]]).
- A new repo check is a `core` or `dev` change with a test beside it ([[proc-add-check]]).

## Related
- [[eng-gate]]
- [[eng-friction]]
- [[eng-monorepo]]
- [[eng-packages]]
- [[proc-bootstrap-repo]]
