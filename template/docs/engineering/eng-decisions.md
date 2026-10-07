---
type: engineering
title: "Decisions"
aliases: [Engineering decisions]
status: active
tags: [engineering, engineering/decisions]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Decisions

The engineering choices this repository made at bootstrap, and what would reverse each. The product ADRs live in
[[decisions]]; these are about how we build.

| Decision | Why | Reverse if |
|---|---|---|
| pnpm workspaces + turbo | one lockfile, cached per-package typecheck, cheap gate | the build graph needs a non-JS target turbo cannot model |
| `docs/` as its own git repository | product and process notes commit at a different rhythm from code | the two histories need to be bisectable together |
| Eight project-local OpenSpec schemas | artifact ordering is enforced by the graph, not by prose | one schema's shape stops matching any real change type |
| `.agents/skills/` as the single roster | one set of skills every harness reads | the harnesses agree on one native directory |
| Flow-first red-green with pasted evidence | a check written after the code proves nothing | the pasted RED is routinely faked, then enforce it in CI |
| `packages/dev-*` with `scripts/` as shims | the tooling is testable and owned like product code | the tooling stops changing |
| A `friction` ratchet instead of style rules | growth needs a reason, not a preference | the ratchet blocks honest work twice in a row |

Each is a table row, not a document: a decision that needs a page is an ADR in [[decisions]]. A reversal is its own
`core` change that names the row it deletes.

## Related
- [[eng-monorepo]]
- [[eng-openspec]]
- [[eng-skills]]
- [[eng-friction]]
- [[decisions]]
