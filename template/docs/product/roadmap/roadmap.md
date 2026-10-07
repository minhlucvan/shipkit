---
type: moc
title: "Roadmap"
aliases: [Roadmap, Phases and milestones]
status: active
tags: [moc, roadmap]
created: 2026-01-01
updated: 2026-01-01
confidence: hypothesis
---

# Roadmap

The phases, the milestones and the changes that deliver the product. `pnpm build:tracker` reads this folder and
writes the tracker, the `GOAL.md` todo and the journal.

## How the folder is written

| Note | Owns |
|---|---|
| `phase-<slug>` | a stretch of the work: its goal, its milestones and its order |
| `milestone-<slug>` | one shippable outcome: its exit criteria, each with a proof, and the changes that deliver it |
| `rm-<change-id>` | one OpenSpec change: its scope, done-when, constraints, dependencies and touches |

Rules the gate holds: every phase lists its milestones, every milestone lists its changes, every unshipped
`feat-*` note is delivered by a change, and the committed tracker matches the notes
([../../engineering/eng-traceability.md](../../engineering/eng-traceability.md)).

## Phases and milestones

Add them here as they are written. A project with none of either passes the gate and ships nothing: the first
product note should arrive with its `rm-` note in the same change.

## Related
- [[home]]
- [[strategy]]
