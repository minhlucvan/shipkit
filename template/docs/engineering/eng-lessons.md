---
type: engineering
title: "Lessons"
aliases: [Lessons, Learning queue]
status: active
tags: [engineering, engineering/lessons]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Lessons

What the autonomous run learned, held as a short queue of open rows. A lesson is **absorbed, not listed**: once a
cause is understood, the run rewrites the step that should have caught it — a check or a test first, prose last — and
deletes the row. An append-only list is how the same fault comes back with a nicer name.

## The queue

At most 20 open rows; `learning` fails the 21st. A recurrence bumps `Hits` on the existing row rather than adding
one. `Evidence` is a path in this repository: a log, a test, a check, a change id — never a URL or vendor text.
`Root cause` is the closed vocabulary from the verification template: model, prompt, tool, environment, policy,
verification, handoff.

| ID | Symptom | Root cause | Lesson | Evidence | Hits |
|---|---|---|---|---|---|
| | | | | | |

## Absorbing one

1. The cause becomes a row here when the retro finds it.
2. The run rewrites the step that should have caught it, in the same wave: a check ([[proc-add-check]]), a test, or a
   paragraph in a skill or `AGENTS.md`.
3. The row is deleted. `git log --grep 'chore(learn)'` is the record of what the run changed about itself.
4. An instruction-file edit is applied by the lead alone, and the `friction` ratchet must not grow: absorb means
   replace, not append.

## Related
- [[eng-friction]]
- [[eng-backlog]]
- [[eng-gate]]
- [[proc-autonomous-roadmap]]
