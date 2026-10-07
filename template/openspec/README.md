# Specifications

## What this is

Specifications live here. They describe **what the system does**; the ADRs in
[docs/product/decisions/](../docs/product/decisions/decisions.md) describe **why it is built that way**. Managed by
[OpenSpec](https://github.com/Fission-AI/OpenSpec), pinned as a devDependency. Reasoning and procedure:
[eng-openspec](../docs/engineering/eng-openspec.md), [proc-change-lifecycle](../docs/procedures/proc-change-lifecycle.md).
The rules an agent must hold: [AGENTS.md](AGENTS.md).

## Where to start

- Start a roadmap change with `pnpm wave:start <id> --schema <schema>`; it creates the change and writes
  `brief.md`. A change nobody planned starts with `pnpm openspec new change <id> --schema <schema>`.
- Read [AGENTS.md](AGENTS.md) before writing an artifact; it names the planning boundary and the four-hash rule.
- The schema to pass, and the loop the artifacts follow, are in the tables below.

## Layout

```
config.yaml          default schema, project context, per-artifact rules
schemas/<type>/      schema.yaml + templates/   (engine, feature, bugfix, core, contract, connector, web-ui, dev)
schemas/templates/   the one shared template pool; each schema carries byte-identical copies
changes/<id>/        a change in flight
changes/archive/     landed changes, date-prefixed
specs/<capability>/  the LIVING spec. Written only by `openspec archive`
```

## The loop

```
propose -> flows -> specify -> design -> tasks -> apply -> verify -> commit -> archive -> note
              |                                      |        |
              +------------ the failing check ------+--------+
```

`flows.md` comes first and `specs` and `tasks` **depend on it in the artifact graph** (try
`pnpm openspec status --change <id>`). That ordering is why the schemas are local: `config.yaml` `rules:` can only
advise. `verification.md` closes every change with the pasted RED and GREEN.

## Which schema

| Schema | For | Own artifact |
|---|---|---|
| `feature` | User-visible or cross-package behaviour in `apps/**`, `packages/**` | `contract.md` |
| `connector` | A source connector or agent adapter under `plugins/` | `manifest.md` |
| `bugfix` | A defect whose cause is not obvious (no `specs`) | `report.md`, `diagnosis.md` |
| `core` | CI, deps, infra, docs and the build | `decision.md` |
| `web-ui` | `packages/web-ui`: tokens, primitives, design tooling | `tokens.md` |
| `contract` | The shapes, ports and conformance suite a large feature is built against | `shapes.md`, `conformance.md` |
| `dev` | The repository's own tooling: `packages/dev-*`, `scripts/**`, the gate and the checks | `tooling.md` |

```bash
pnpm openspec new change add-scenespec-ir --schema engine
```

**Always pass `--schema`.** Copy changes and defects with an obvious cause go straight to a commit with a test.

## Rules

- Scenarios use exactly four hashes: `#### Scenario:`. Three hashes parses as prose and asserts nothing.
- A change spec is a DELTA: requirements go under `## ADDED Requirements` (or `## MODIFIED`, `## REMOVED`,
  `## RENAMED Requirements`). Only the living spec under `specs/`, written by `openspec archive`, uses
  `## Requirements`.
- `verification.md` has `## RED`, `## GREEN`, `## Which selection actually ran`, `## Not run, and why`. Pasted
  output only.
- `proposal.md` links the `feat-*` product note it implements; archive updates that note's status.
- **No pull requests.** A wave lands on `main` directly: commit and push the work **first**, then
  `pnpm openspec archive <id> -y`, then update the implementing note and commit and push the archive and the note
  together (`chore(spec): archive <id>`). [proc-pull-request](../docs/procedures/proc-pull-request.md) is optional
  and only when someone asks for a PR.
- `--skip-specs` only when no requirement moves, and say why in the proposal, as `skip_specs: true` in the
  change's `.openspec.yaml`.
- When a task contradicts the plan: awkward code is fixed in code; a wrong scenario is fixed in the artifacts first;
  new scope is a new change; an unforeseen blocker stops the work. Never edit the spec to match the code you wrote.
- A change that cannot finish is **parked in the backlog**, not archived: `blocked.md` in the change directory plus
  a row in [eng-backlog](../docs/engineering/eng-backlog.md). `pnpm check` `blocked-backlog` holds the two in step.

## Traceability

Start a roadmap change with `pnpm wave:start <id> --schema <schema>`: it creates the change and writes `brief.md`, the
roadmap context the change is scoped by. `verification.md` ends with `## Sign-off`, filled by the reviewer.
`pnpm wave:land <id>` archives a finished change and marks the roadmap done. The `change-traceability` check holds
the links; the whole chain is [eng-traceability](../docs/engineering/eng-traceability.md).

## Parallel waves

A proposal ends with `## Touches` (the paths the change edits) and `verification.md` ends with `## Handoff`. They
are the contract for shipping several changes at once, each in a subagent and a worktree:
`pnpm build:tracker --wave` plans from the paths, a worker stops at its commit and returns the handoff, and the
orchestrator alone merges, archives, rebuilds the tracker and writes `GOAL.md`. See
[docs/procedures/proc-autonomous-roadmap.md](../docs/procedures/proc-autonomous-roadmap.md).
