---
name: {{project}}-router
description: "The entry point for any {{project}} task: decides which skill owns the work, states the planning boundary and names the gate. Load first, when unsure which skill applies, or when a request spans packages."
---

# Working in {{project}}

This skill owns **routing**. Read, in order: `CONTEXT.md` (terms collide with the product), `AGENTS.md` (rules, gate,
boundaries), then this file.

## Which skill

| The work is... | Load |
|---|---|
| New or changed behaviour, anything user-visible or spanning packages | `openspec-propose` (**planning only, then stop**), then `openspec-apply-change` after review |
| Changing a plan mid-flight, or a spec that drifted | `openspec-update-change` |
| Implementing an approved change's tasks | `openspec-apply-change`, and always `{{project}}-tdd` |
| Exploring an unclear idea before any change exists | `openspec-explore` |
| Landing a finished change | `openspec-archive-change`, `openspec-sync-specs` |
| Tooling, CI, deps, or an engineering/procedure note | `openspec-propose` with `--schema core`, then `openspec-apply-change` |
| The repository's own tooling: a `dev-*` package, the gate, a check, the tracker, a `scripts/` shim | `openspec-propose` with `--schema dev`, then `{{project}}-dev`; `{{project}}-verify` when it adds a check |
| Writing a failing check, choosing a test mode | `{{project}}-tdd` |
| A Gherkin scenario or e2e slice | `{{project}}-e2e` |
| The gate, `verification.md`, "is this ready" | `{{project}}-verify` |
| A `feature-*` package or an app host (a `feat-*` note becomes code) | `{{project}}-feature` |
| The shared shapes, ports and conformance suite a large feature is built against | `openspec-propose` with `--schema contract`, then `{{project}}-package` and `{{project}}-tdd` |
| A new engine, domain, infra, web or base package | `{{project}}-package` |
| Tokens, primitives or the theme | `openspec-propose` with `--schema web-ui` |
| A source connector or agent adapter | `{{project}}-connector` |
| A defect | `{{project}}-bugfix` |
| Research, brainstorming, proposing a feature, story, journey or product ADR, or adding, reordering, cutting or parking roadmap items | `{{project}}-product-manager` (notes only; `{{project}}-wave` ships them) |
| Scouting one lens (product, design or QA) in parallel and writing findings | `{{project}}-scout` |
| Grooming the team's findings into ranked roadmap items | `{{project}}-groom` |
| Shipping the roadmap end to end: loop waves until done, parked or an owner decision | `{{project}}-run-roadmap` |
| Continuing the goal, picking the next roadmap item, running a wave from GOAL.md | `{{project}}-wave` |
| Shipping one change, or answering one delegated review or measurement task, as a subagent | `{{project}}-wave-worker` |
| Landing a wave: commit, archive, update the note | `{{project}}-pr` (a PR only when asked) |
| Cutting a release, or deploying an app | `{{project}}-pr` |
| Product notes in `docs/product/` | `{{project}}-docs` |
| Writing or changing a skill | `{{project}}-skill` |

## Rules that always apply

- **Planning boundary.** A propose step writes artifacts only. It does not edit code and does not start
  implementation, even if asked in the same message.
- **Flow first.** Task 1.1 of every change writes the check and pastes the RED into `verification.md`. See
  `{{project}}-tdd`.
- **Always pass `--schema`** (`engine`, `feature`, `connector`, `bugfix`, `core`, `web-ui`, `contract`,
  `dev`) to `openspec new change`.
- **Never hand-edit** `openspec/specs/` (written by archive) or an `openspec-*` skill (written by
  `pnpm sync:openspec-skills`).
- **Never claim it works if you did not run it.** Say which checks did not run.
- **A blocked change goes to the backlog.** Write `blocked.md` in the change directory and a row in
  `docs/engineering/eng-backlog.md`; never archive a blocked change. `pnpm check` `blocked-backlog` holds the two
  in step.

Full procedure: `docs/procedures/proc-change-lifecycle.md`.
