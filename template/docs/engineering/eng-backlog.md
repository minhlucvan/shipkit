---
type: engineering
title: "Backlog and blockers"
aliases: [Backlog, Blockers, Parked]
status: active
tags: [engineering, engineering/backlog]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Backlog and blockers

A change that cannot finish is **parked**, never archived and never faked. Parking is a record: what blocks it, which
kind of blocker it is, and the change that routes it.

## The record

1. `blocked.md` in the change directory: the blocker in one paragraph, the evidence, and the single fact or action
   that clears it. `pnpm wave:land` refuses a change that has one.
2. A row in this file's sibling, the backlog table below, keyed by the change id. `blocked-backlog` holds the two in
   step: every `blocked.md` has a row, and every row names a change that really is blocked.
3. The change's `rm-` note is `status: parked` with `blocked_kind` and the route ([[eng-traceability]]).

## The three kinds

| Kind | Meaning | Route |
|---|---|---|
| owner | only a person can clear it: a credential, money, an irreversible act, a legal call | none: the run stops and asks, once |
| work | the work itself is missing: another change must land first | `unblocks_via: `rm-<change>`` |
| superseded | the change is no longer the right one | `superseded_by: `rm-<change>`` |

`blocker-routes` fails a parked note with no kind or no route where the kind needs one; `stale-blockers` fails one
whose route has already shipped. A stall is not an end: the autonomous driver writes the missing `rm-` backlog item and
ships it in the next wave ([[proc-autonomous-roadmap]]).

## The table

| Change | Kind | Blocked on | Route | Since |
|---|---|---|---|---|
| | | | | |

## Related
- [[eng-traceability]]
- [[eng-lessons]]
- [[proc-autonomous-roadmap]]
