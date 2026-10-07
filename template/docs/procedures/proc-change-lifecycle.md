---
type: procedure
title: "Change lifecycle"
aliases: [Lifecycle, Propose to archive]
status: active
tags: [procedure, openspec]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-router
trigger: "Any feature or behaviour change, from the idea to the archive"
---

# Change lifecycle

Idea to archived spec. One change owns one capability and carries the proof it works. An engine change adds
a defect whose cause is obvious goes straight to a commit with a test.

1. **Pick the schema.** `feature` (user-visible or cross-package),
   `connector` (`plugins/**`), `bugfix` (a non-obvious defect), `web-ui` (tokens and primitives), `contract`
   (shapes and ports a large feature is built against), `core` (CI, deps, infra, docs), `dev` (the repository's own
   tooling). Always pass it: an omitted one is pinned at creation.
   *Done when:* you can say in one sentence what the change owns.
2. **Create it.** `pnpm wave:start <id> --schema <schema>` for a roadmap change (it writes `brief.md` from the
   `rm-` note), or `pnpm openspec new change <id> --schema <schema>` for one nobody planned.
   *Done when:* `pnpm openspec status --change <id>` shows the artifact graph.
3. **Propose.** `proposal.md`: why, what changes, the capability, the product note it implements, its siblings, and
   `## Touches`. **Planning artifacts only** — no implementation in this step.
   *Done when:* every path the change will edit is listed under `## Touches`.
4. **Flows.** `flows.md`: the behaviour map and the exact check that proves each behaviour. Sibling changes that
   turn a pending check green are named.
   *Done when:* the `specs` and `tasks` artifacts are unblocked in the graph.
5. **RED.** Task 1.1: write the check, run it, paste the real failing output into `verification.md` under `## RED`.
   *Done when:* the pasted output shows the failure, not a description of one.
6. **Specify, design, task.** `specs/<capability>/spec.md` as a DELTA (`## ADDED Requirements`, four-hash
   scenarios). `design.md` only when a real choice exists. `tasks.md` as ordered checkboxes, 1.1 first.
   *Done when:* `pnpm verify:specs` passes.
7. **Apply.** Work the tasks in order ([[proc-red-green]]). A task that contradicts the plan: fix code in code, fix a
   wrong scenario in the artifacts first, new scope is a new change, an unforeseen blocker parks the change
   ([[eng-backlog]]).
   *Done when:* every task is ticked and its mark is true.
8. **GREEN and gate.** Paste the passing run under `## GREEN`, then `pnpm verify`.
   *Done when:* `verification.md` records the RED, the GREEN, the selection that ran, and every check that did not.
9. **Commit, then archive.** Commit the work; then `pnpm openspec archive <id> -y`; then update the product note's
   status; then commit the archive and the note together as `chore(spec): archive <id>`.
   *Done when:* `pnpm verify` is green on a clean tree and the change sits under `openspec/changes/archive/`.
10. **Land the roadmap.** `pnpm wave:land <id>` archives, marks the roadmap done and rebuilds the tracker.
    *Done when:* `pnpm build:tracker` leaves no diff.

**Done when:** the living spec reflects the shipped behaviour, the tracker is current, and the commit message names
the change.

## Related
- [[eng-openspec]]
- [[eng-traceability]]
- [[proc-red-green]]
- [[proc-roadmap-wave]]
