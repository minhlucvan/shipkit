---
type: engineering
title: "Traceability"
aliases: [Traceability, wave:start, wave:land]
status: active
tags: [engineering, engineering/traceability]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Traceability

One chain, from the goal to the archived change. Each link is checked, so a break is a red gate rather than a
missing note.

```
GOAL.md ─► milestone-* ─► rm-<change> ─► openspec/changes/<id>/ ─► changes/archive/YYYY-MM-DD-<id>/
 goal        the exit        the backlog      brief, proposal, flows,       the landed change
 and waves   criterion       item             tasks, verification
```

## The commands

- `pnpm build:tracker` reads the roadmap notes, the change directories and the e2e tags and writes `tracker.json`,
  `tracker.md`, the `GOAL.md` todo block and `docs/engineering/journal/index.md`.
- `pnpm tracker:status` prints milestone progress; `pnpm tracker:next` lists what is eligible; `pnpm tracker:wave`
  plans changes whose `touches` are disjoint; `pnpm build:tracker --done` exits 0 (done), 1 (unblock), 2 (stalled).
- `pnpm wave:start <id> --schema <schema>` creates the change and writes `brief.md`, the roadmap context the change is
  scoped by.
- `pnpm wave:land <id> <id> ...` refuses a change until the proof is there, archives it, marks the roadmap done and
  rebuilds the tracker.

## What the checks hold

| Check | Proves |
|---|---|
| `roadmap-format` | every phase, milestone and `rm-` note has the fields, values, sections and paths its format requires |
| `roadmap-coverage` | every phase lists its milestones, every milestone lists its changes, every unshipped feature is delivered by a change |
| `goal-entrypoint` | `GOAL.md` is complete, correct and ordered against the tracker |
| `roadmap-tracker` | the committed tracker output is current with the notes and the change directories |
| `change-traceability` | a change names its roadmap note, and its artifacts are the ones its schema requires |
| `blocked-backlog`, `blocker-routes`, `stale-blockers` | a parked change is recorded, routed and not left parked on a route that has already shipped |

## The brief and the sign-off

`brief.md` is written by `wave:start`: the milestone exit criterion, the `rm-` note, the done-when list and the
journeys. `verification.md` ends with `## Handoff` (what a worker returns) and `## Sign-off` (the reviewer's rows).
`wave:land` refuses a change whose sign-off is empty or whose RED and GREEN are not pasted.

## Related
- [[eng-openspec]]
- [[eng-gate]]
- [[eng-goal-history]]
- [[proc-roadmap-wave]]
- [[proc-autonomous-roadmap]]
