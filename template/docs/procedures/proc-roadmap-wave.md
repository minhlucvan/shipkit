---
type: procedure
title: "Run a roadmap wave"
aliases: [Wave, Sprint]
status: active
tags: [procedure, roadmap]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-wave
trigger: "A session ships one wave from GOAL.md"
---

# Run a roadmap wave

A wave is a sprint: a small set of related changes that delivers one named milestone exit criterion and runs its
proof. The session is the **lead**. One picked change the lead ships itself; two or more go to one worker subagent
each ([[proc-parallel-wave]]).

1. **Read the state.** `GOAL.md`, then `pnpm tracker:status` and `pnpm tracker:next`. A red baseline is yours to
   repair first, as its own change, whoever caused it.
   *Done when:* you can name the milestone exit criterion the wave delivers.
2. **Plan it.** `pnpm build:tracker --wave` picks the eligible changes whose declared `touches` are disjoint.
   If it picks nothing while `tracker:next` lists items, that is a tool bug: fix it.
   *Done when:* the wave names its changes and no two of them write the same file.
3. **Start each change.** `pnpm wave:start <id> --schema <schema>`; it writes `brief.md` from the `rm-` note.
   Work from the brief, not from memory ([[eng-traceability]]).
   *Done when:* the proposal's `## Touches` matches the `rm-` note.
4. **Ship each change** through [[proc-change-lifecycle]]: propose, flows, RED, specify, tasks, apply, GREEN, gate.
   A worker stops at its commit and returns the `## Handoff`; the lead keeps planning, the merge decision and the pen.
5. **Verify the merged tree.** `pnpm verify` once, on the merged result — a worker's report is a claim until the gate
   agrees. Run the e2e slice for any journey the wave touched.
   *Done when:* the full gate is green on the merged tree, not per branch.
6. **Land it.** `pnpm openspec archive <id> -y`, update the product note, commit as `chore(spec): archive <id>`, then
   `pnpm wave:land <id>` to mark the roadmap done and rebuild the tracker.
   *Done when:* `pnpm build:tracker` leaves no diff.
7. **Log and push.** Append the wave to [[eng-goal-history]] (the tracker does it), then push the current branch.
   *Done when:* the milestone's exit criterion and its proof are recorded.
8. **Retro.** One row in the change's `## Retro`, then absorb the cause: rewrite the step that should have caught it
   — a check first, prose last — and delete the lesson row ([[eng-lessons]]).

**Done when:** the milestone exit criterion is met with its proof, `pnpm verify` and `pnpm test:e2e` are green on a
clean tree, and the tracker shows the change done.

## Related
- [[proc-parallel-wave]]
- [[proc-autonomous-roadmap]]
- [[eng-traceability]]
- [[eng-lessons]]
