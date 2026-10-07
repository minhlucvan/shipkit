---
type: engineering
title: "Goal history"
aliases: [Goal history, Wave log]
status: active
tags: [engineering, engineering/traceability]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Goal history

One row per wave the autonomous run shipped: what it picked, what landed, what it parked and what it cost. The
tracker rewrites this file (`pnpm build:tracker`), so it is never hand-edited; the driver appends the row from the
wave's journal ([[proc-autonomous-roadmap]]).

| Wave | Milestone | Changes | Shipped | Parked | Gate | Cost | Ended |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

## How to read it

- **Shipped** is the count of changes archived in the wave; **Parked** is the count that got a `blocked.md`
  ([[eng-backlog]]).
- **Gate** is the `pnpm verify` result on the merged tree, not per change.
- **Cost** comes from the session journal, when the driver has one.
- A wave that shipped nothing and parked nothing is a wave to read the log of, not to repeat.

## Related
- [[eng-traceability]]
- [[eng-backlog]]
- [[proc-autonomous-roadmap]]
