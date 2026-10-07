---
type: moc
title: "Architecture"
aliases: [Architecture, System architecture]
status: active
tags: [moc, architecture]
created: 2026-01-01
updated: 2026-01-01
confidence: hypothesis
---

# Architecture

How {{project}} is put together, and why. One note per decision that is not obvious from the code; the layout the
packages follow is here, so a new package can be placed without asking.

## The shape

<Describe the runtime shape: what the pieces are, where data lives, what runs where, and what is deliberately
simple. Link one note per area
 rather than writing it all here.>

## Decisions

Every choice that would be asked again is an ADR under `product/decisions/`: the choice, the alternative it beat and
what would reverse it. List them here as they land.

## Where to start

- The package rules are [../../engineering/eng-packages.md](../../engineering/eng-packages.md).
- The monorepo layout is [../../engineering/eng-monorepo.md](../../engineering/eng-monorepo.md).

## Related
- [[home]]
- [[roadmap]]
