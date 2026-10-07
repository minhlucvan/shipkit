---
type: engineering
title: "OpenSpec workflow"
aliases: [Spec workflow, OpenSpec schemas]
status: active
tags: [engineering, engineering/openspec]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# OpenSpec workflow

Anything user-visible, or anything spanning more than one package, gets an OpenSpec change before it gets code. A
change has one of eight types, and every type writes its check before its code. The repository's own rules on top of
stock OpenSpec are in [openspec/README.md](../openspec/README.md) and [openspec/AGENTS.md](../openspec/AGENTS.md).

## The roadmap tracker

The roadmap is `milestone-*` and `rm-<change-id>` notes in `docs/product/roadmap/`. `pnpm build:tracker` reads them,
each change directory (active or `archive/YYYY-MM-DD-<id>`: `tasks.md` checkboxes, `blocked.md`, the pasted RED and
GREEN in `verification.md`) and the e2e tags, and writes `tracker.json`, `tracker.md` and the todo block in
`GOAL.md`. Status is derived: archived is `done`, `blocked.md` is `parked`, ticked tasks are `applying`, all ticked
is `ready`. The `rm-` note's `status` is what a person asserts, and the `roadmap-tracker` check warns when the
evidence disagrees. `pnpm tracker:next` lists the changes whose dependencies are done.

The roadmap is guarded in the gate: `roadmap-format` (every note fits its format), `roadmap-coverage` (every phase has
milestones, every milestone has changes, every unshipped feature is delivered by a change), `goal-entrypoint`
(`GOAL.md` is complete, correct and ordered) and `roadmap-tracker` (the generated files are current). A new feature
note therefore needs a roadmap change in the same commit.

## Parallel waves and delegation

A roadmap change declares `touches[]`, and its proposal restates them under `## Touches`. `pnpm build:tracker --wave`
plans the changes that can ship together; each ships in a subagent and a worktree and returns the `## Handoff` that
ends `verification.md`. Workers never write `GOAL.md`, the tracker output, other roadmap notes, `openspec/specs/` or
`AGENTS.md`; the orchestrator integrates and archives. The schemas' `apply` instruction says the same. Procedure:
[[proc-roadmap-wave]].

## Where things live

```
openspec/
  config.yaml          project context, per-artifact rules, default schema
  README.md            the repository's rules on top of stock OpenSpec
  schemas/<type>/      schema.yaml + templates/ (copied from the shared pool)
  schemas/templates/   the one shared template pool
  changes/<id>/        a change in flight
  changes/archive/     landed changes, date-prefixed
  specs/<capability>/  the living spec, written ONLY by openspec archive
```

## The eight schemas

| Schema | Owns | Extra artifact | Its flow is usually |
|---|---|---|---|
| `engine` | `engine/**`, `bench/**`: the SDK, the IR, a backend, the CLI | `bench.md`: the VibeBench reading before and after | a unit test with a pixel, hash or timing assertion, plus the bench run |
| `feature` | user-visible or cross-package behaviour in `apps/**`, `packages/**` | `contract.md`: routes, exports, screens, failures, shared shapes | a Gherkin journey plus unit or worker tests |
| `connector` | `plugins/**`: a source connector or agent adapter | `manifest.md`: source, scopes, events emitted, rate limits, fixtures | a contract test against recorded payloads |
| `bugfix` | a defect whose cause is not obvious | `report.md`, `diagnosis.md` | the reproduction, failing, then the fix |
| `core` | CI, dependencies, infrastructure, documentation | `decision.md` when a real choice was made | the check the change adds or the selection it moves |
| `web-ui` | `packages/web-ui`: the token authority, a primitive, the design tooling | `tokens.md` | a token or render test |
| `contract` | the shapes, ports and conformance suite a large feature is built against | `shapes.md`, `conformance.md` | the conformance suite against two implementations |
| `dev` | the repository's own tooling: `packages/dev-*`, `scripts/**`, the gate and the checks | `tooling.md`: the command surface before and after | a unit test over the tool, or the gate step it adds |

Always pass `--schema`: an omitted one pins `config.yaml`'s default into the change at creation and it stays pinned.

## The loop

`propose -> flows -> RED -> specs/design/tasks -> apply -> GREEN -> verify -> commit -> archive -> note`.
`flows.md` is written before the code and task 1.1 is the barrier: write the check, run it, paste the RED into
`verification.md`. The planning boundary is absolute — a propose step never starts implementation in the same
response. Procedure: [[proc-change-lifecycle]].

## Related
- [[eng-traceability]]
- [[eng-gate]]
- [[proc-change-lifecycle]]
