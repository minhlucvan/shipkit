---
type: engineering
title: "Testing"
aliases: [Tests, Vitest]
status: active
tags: [engineering, engineering/testing]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Testing

Red before green, both pasted. A test is the evidence a change carries; a change nobody can rerun is a claim.

## The projects

```
unit       Node                                apps/*/src, engine/*/src, packages/*/src, scripts/**
worker     real workerd with the bindings      arrives with the first Worker binding
contract   recorded vendor payloads            arrives with the first connector
```

A test file whose name matches no pattern does not run, and `test-naming` fails it. A test beside its subject lives in
the package; a test that exercises more than one package may live under `scripts/`.

## What a change must show

- **The RED.** Task 1.1 writes the failing assertion and pastes the real output into `verification.md`. A run that was
  started and killed is unrun.
- **The GREEN.** The same command, passing, pasted.
- **What did not run.** Every gate check the change skips, named with the reason.
- **A non-obvious defect** gets a `bugfix` change: the reproduction is the flow, failing first.

## Rules

- No live model or vendor call in a default test. Recorded fixtures; `@live` is manual.
- `it.fails` or `@known-issue` names the change that turns a written-but-not-yet-green check green. Never skip a test
  to get green.
- A test asserts shape, not vibes: a hash, a pixel, a timing bound, a schema rejection.
- An aggregation that hides a failure is worse than no aggregation: a timeout that is retried is a finding, not a flake
  ([[eng-friction]]).

## Related
- [[eng-gate]]
- [[eng-e2e]]
- [[proc-red-green]]
