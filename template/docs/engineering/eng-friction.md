---
type: engineering
title: "Friction"
aliases: [Friction, Ratchets, Tripwires]
status: active
tags: [engineering, engineering/friction]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Friction

The numbers that grow with the system, ratcheted against a committed baseline, plus the tripwires for what only a run
can measure. The rule is one line: **going up needs a reason and a command; coming down is free.**

## The ratchets

Baseline: `docs/engineering/friction-baseline.json`. `pnpm friction` prints the table and the tripwires;
`pnpm friction --update` lowers a baseline (never raises one); `pnpm friction --raise <metric> --reason "<why>"` is the
only way up, and it demands the reason. The `friction` check fails the gate when a metric is above its baseline plus
headroom.

| Metric | What it counts | Why it matters |
|---|---|---|
| `bootTokens` | the bytes of the files an agent reads before it can act, over four | every session pays it |
| `processDocsLines` | active lines under `docs/engineering` and `docs/procedures` | the process must stay cheap |
| `warnings` | the findings of every warn-mode check | a warning nobody fixes is a check that should block |
| `skillDescTokens` | the description of every skill, over four | the roster is carried in every session |

## The tripwires

Machine-dependent or not yet measured: a value, a limit, and the response agreed in advance. A fired tripwire is
answered in the wave that fired it, not deferred.

| Tripwire | Limit | Response |
|---|---|---|
| unit gate seconds (median) | 60 | add test-impact selection |
| boot tokens | 15000 | split or slim the boot path |
| ceremony lines per change | 400 | take the lighter lane |
| cache hit percent | 70 (below) | keep the prompt prefix stable, run sessions back to back |
| heal and curate cost percent | 40 | consider a smaller model for those sessions |
| e2e slice seconds | 300 | shard it, or run only the changed journeys |
| flake rate percent | 2 | quarantine with an owner and an expiry |

## What this is not

It is not a performance budget for the product: what the product costs to run is a product metric, measured where the
product is. This is the cost of the process itself.

## Related
- [[eng-lessons]]
- [[eng-gate]]
- [[eng-skills]]
