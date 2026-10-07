---
type: engineering
title: "The gate"
aliases: [Gate, pnpm verify, Checks]
status: active
tags: [engineering, engineering/gate]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# The gate

Two commands decide whether a change may land. `pnpm verify` runs the whole gate; `pnpm verify:changed` runs only
what the uncommitted files can affect. `pnpm check` is the repository's own invariants, and it is one step of the
gate rather than a separate opinion.

## What verify runs

```
lint          biome check .
typecheck     turbo run typecheck && tsc --noEmit
check         the repository's invariants (~40 checks)
test          vitest run
verify:specs  openspec validate --all --strict
e2e:gen       the Gherkin feature files generate
```

`deploy:check` and `verify:worker` join the list with the first Worker ([[eng-apps]]); `packages/dev-gate`'s
`FULL_GATE` is the table, and printing it is how a move proves it did not change what the gate runs.

`pnpm verify:changed` plans from the changed paths: lint only those files, `turbo run typecheck --affected`, the root
typecheck when a script changed, `vitest run --changed HEAD`, then `check` always and `verify:specs` when
`openspec/` changed. It is for iterating; the full gate still lands the change.

## The checks

`pnpm check:list` prints every check, its mode and **what it does not prove**. The registry is
`packages/dev-checks/src/registry.ts`; the order is deliberate — the cheap structural checks first, `friction` last
because it counts the warn-mode findings of everything above it.

- **A green check proves shape, not behaviour.** Every check prints its blind spot beside its result, and a claim the
  gate did not test is named in the change's `verification.md` under `## Not run, and why`.
- **A check that cannot pass yet** is `it.fails` or `@known-issue` naming the change that fixes it. Never skip, never
  loosen, never delete the check to get green.
- **A new check** is a `dev` change: it adds the check, a test beside it and its row in the registry
  ([[proc-add-check]]).
- **A warn-mode check** exists to gather evidence before it blocks; the count of warn findings is itself ratcheted
  ([[eng-friction]]).

## A red baseline

A red gate on a clean tree is nobody else's problem: the run repairs it first, as its own change, before any roadmap
work. The autonomous driver treats it the same way ([[proc-autonomous-roadmap]]).

## Related
- [[eng-dev]]
- [[eng-testing]]
- [[eng-e2e]]
- [[eng-friction]]
- [[proc-red-green]]
- [[proc-add-check]]
