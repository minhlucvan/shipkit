---
type: procedure
title: "Parallel wave and delegation"
aliases: [Subagents, Worktrees, Worker]
status: active
tags: [procedure, roadmap]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-wave-worker
trigger: "A wave picks several changes, or review and measurement are delegated"
---

# Parallel wave and delegation

The lead delegates by default and keeps planning, the merge decision, the retro and the pen. A worker's report is a
claim until `pnpm verify` agrees on the merged result.

## What goes to a worker

- **One change** per worker, in its own worktree, when the wave picked two or more. One picked change the lead ships
  itself.
- **A self-contained question**: an investigation, test triage, a cost or performance measurement, a review of what
  the wave produced.
- **Never** a task that needs the lead's judgement mid-flight: a merge, an archive, a roadmap edit, an `AGENTS.md`
  or skill change.

## Briefing a worker

1. Give it the change id, the `rm-` note path, the milestone note and the constraints (the rules and ADRs) it must
   not negotiate. It does not read the whole tree: give it the reading list.
2. Tell it the exact `## Touches` list. It edits nothing outside those paths.
3. Tell it to stop at its commit and return the `## Handoff`: status, files touched, gate, surprises, what the
   integrator needs.
4. Tell it what it may not write: `GOAL.md`, the tracker output, other roadmap notes, `openspec/specs/`,
   `AGENTS.md`, and any skill. The orchestrator owns those.
5. Require the RED and GREEN pasted into `verification.md`. A worker that returns a summary of a test run has
   returned nothing.

## Integrating

1. Read each handoff, then the diff. A diff that leaves its `Touches` is rejected, not merged.
2. Merge one at a time into the lead's worktree, running `pnpm verify:changed` after each.
3. Run `pnpm verify` and the e2e slice once on the merged tree.
4. Archive, rebuild the tracker and write `GOAL.md` yourself. Never merge a red branch.
5. Write the retro from the handoffs, and absorb the cause ([[eng-lessons]]).

## Lanes

A review lane may read everything and writes nothing. A measurement lane writes only under its own report path. A
worker that wants to write outside its lane stops and says so in the handoff.

**Done when:** every landed change has a handoff, the merged tree is green, and no worker wrote a file the lead owns.

## Related
- [[proc-roadmap-wave]]
- [[proc-autonomous-roadmap]]
- [[eng-traceability]]
