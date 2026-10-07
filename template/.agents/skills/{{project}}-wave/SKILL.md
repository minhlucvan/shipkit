---
name: {{project}}-wave
description: "Running one roadmap wave as its lead: name the milestone exit criterion it delivers, brief a worker subagent per picked change, integrate, review, land and improve. Load to continue the goal or pick the next change."
---

# A roadmap wave

Procedures: `docs/procedures/proc-roadmap-wave.md` (one change), `docs/procedures/proc-parallel-wave.md` (a wave of
several). Entry: `GOAL.md`.

You are the **lead**, not a worker: you plan, scope, brief, decide, integrate, review, land and improve. Delegate a job
when a brief costs less than doing it.

1. `git status`, then `pnpm build:tracker --wave --max <N> [--milestone <m>] --json`. **Name the milestone exit criterion
   this wave delivers and that criterion's proof before you start**; a wave with no deliverable is not a sprint. Read
   each picked item's `rm-<change>` note, its milestone and the product notes it links; constraints are not negotiable.
   Another writer may share the tree: stage only your files.
2. **One picked change:** run it yourself, steps 3–6. **Two or more:** brief one worker subagent per change **in a single
   message**, `isolation: "worktree"`, in the background (`proc-parallel-wave`, `{{project}}-wave-worker`), then go to 6.
3. Propose with `openspec-propose` and the owner skill (`{{project}}-router` picks it): `pnpm wave:start <id> --schema <schema>` (creates the change and its `brief.md`), flows naming every journey of the brief, validate `--strict`. The chain: `docs/engineering/eng-traceability.md`.
4. Apply test-first with `{{project}}-tdd`: paste the RED, implement, paste the GREEN. Iterate with `pnpm verify:changed`, not the full gate.
5. Verify once with `{{project}}-verify`: the full `pnpm verify`, the e2e slice.
6. **Integrate, land, review.** Merge each returned branch in dependency order, `pnpm verify` after each, never a red one or one whose diff leaves its brief; review each `## Handoff` against the change's `brief.md`; fill `## Retro`
   (`retro: clean` is an answer) and `## Sign-off` in `verification.md`; commit, then `pnpm wave:land <id>` (archives,
   sets the `rm-` and `feat-*` status, rebuilds the tracker; refuses anything unfinished). Run the wave's proof and
   report the criterion it met.
7. The changelog and journal write themselves (`pnpm build:tracker`). Close the milestone when `pnpm build:tracker --milestone <id>` shows all changes done and all exit criteria met.
8. Stalled four rounds or missing a foundation: park it (`blocked.md`, eng-backlog row, `rm-` note `parked` with `blocked_kind`; `work` also gets the `rm-` backlog item it points at with `unblocks_via`, `superseded` gets `superseded_by`) and take the next item.

## Several changes at once

`pnpm build:tracker --wave` (`--max N`, `--json`) picks the eligible changes whose declared `touches` are disjoint and
defers the rest with a reason. A wave is a sprint of three to five related changes that delivers one exit criterion.
With two or more: spawn one worker per change **in a single message**, each Agent call with `isolation: "worktree"`, in
the background, briefed to load `{{project}}-wave-worker` (brief in `proc-parallel-wave`). You alone integrate: merge
branches in dependency order, `pnpm verify` after each, never merge a red or out-of-bounds branch, then sign off each
change and `pnpm wave:land <id>`. A task worker needs no worktree: review, triage and measurement are briefs too, and
they return findings for you to act on.

## The lead's own jobs

Planning, scoping the sprint, the merge decision, the retro and the pen are yours. Review what the wave produced — or
brief that review as a `task` worker — then absorb a recurring cause into the step that should have caught it, open a
`bugfix`/`core` change for a real defect, or record the optimization you measured. One writer keeps the process
coherent: a reviewer proposes, you apply every `AGENTS.md` or skill change. Workers never write GOAL.md, `tracker.*`,
other roadmap notes, `openspec/specs/`, `AGENTS.md` or `.agents/skills/`.

Never tick a todo box by hand, edit `tracker.*` or the block between the GOAL.md tracker markers, or fake a GREEN.
