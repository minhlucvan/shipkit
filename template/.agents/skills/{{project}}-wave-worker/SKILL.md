---
name: {{project}}-wave-worker
description: "Shipping one roadmap change, or answering one delegated review, triage or measurement task, as a subagent in its own worktree: stay inside the brief's paths, run the flow to a commit or a report, return a Handoff. The lead integrates and lands."
---

# Wave worker

Procedure: `docs/procedures/proc-parallel-wave.md`. You ship one change, or answer one task; the lead integrates.

1. Confirm you are not the lead: you are a subagent, in your own worktree (`git rev-parse --show-toplevel`,
   `git branch --show-current`). Never work in the main checkout and never spawn a worker.
2. Read the brief: the change id or the task, schema, the paths you own, and the mode. For a change, read
   `docs/product/roadmap/rm-<id>.md`, its milestone note, and the `feat-`/`us-` notes it links.
   Constraints are not negotiable.
3. **Mode ship.** `pnpm wave:start <id> --schema <schema>` (the change plus `brief.md`, your scope); flows first,
   naming every journey of the brief; spec, design, tasks; `validate --strict` (planning only until the
   RED). Then test-first: paste the RED, implement, paste the GREEN (`{{project}}-tdd`). `pnpm verify`, plus your e2e slice
   (`{{project}}-verify`). Commit `feat(<area>): …` on your branch.
4. **Mode propose.** Stop after `validate --strict` and commit the planning artifacts. Use it for an item whose
   dependencies are still in flight.
5. **Mode task.** Answer the brief's one bounded question — a review of a merged result, an investigation, test
   triage, a cost or performance measurement, or the process retrospective. Read what you need, edit
   only the files your brief names (usually none), write no product code, and return findings the lead can act on.
6. Edit only the paths in your brief, your change directory, and your own `rm-` note's `status`. Appending to
   `pnpm-lock.yaml`, `features.ts`, `routes.json`, the `packages/contracts/src/index.ts` barrel or an index note is
   allowed. If you need anything else, stop and say so in the handoff.
7. Do **not** write `GOAL.md`, `docs/product/roadmap/tracker.*`, other roadmap notes, `openspec/specs/`, `AGENTS.md`
   or anything under `.agents/skills/`; do not archive, and do not land. Those are the lead's, and one writer keeps them
   coherent.
8. For a change, fill in `## Handoff` in `verification.md` (at most 15 lines) naming any surprise and any instruction
   that was unclear (leave `## Retro`, the lessons and `## Sign-off` to the lead). For a task, put the same shape in
   your final message. Then end with: status, branch, commit or "no commit", files touched, the gate result, and what
   the lead needs. Blocked, or stalled four rounds: park it with `blocked.md`, say so, do not fake a GREEN.
