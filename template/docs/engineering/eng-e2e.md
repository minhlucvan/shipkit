---
type: engineering
title: "End-to-end scenarios"
aliases: [E2E, Gherkin, playwright-bdd]
status: active
tags: [engineering, engineering/e2e]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# End-to-end scenarios

Gherkin for the journeys a person takes, run with Playwright. A journey that a change breaks must fail the gate.

## Layout

```
e2e/
  features/journeys/*.feature   one file per user journey
  features/flows/*.feature      one file per supporting flow
  steps/                        the step definitions; a step that matches nothing is a finding
  pom/                          page objects
  fixtures/                     seeded data and recorded responses
```

## Rules

- **A scenario names the journey, not the screen.** "A founder fills a template and keeps the film" beats "the gallery
  page loads".
- **Tags route the run.** `@known-issue(<change>)` marks a scenario written before its change; the change that fixes
  it removes the tag. `scenario-holdout` reads them.
- **The slice runs per journey**: `pnpm test:e2e features/journeys/<name>.feature`.
- **Recorded, never live.** A scenario that needs a model or a vendor runs against a recorded fixture; `@live` is
  manual and never in the gate.
- **A `.feature` file with no matching step is a finding, not a pending test.** `pnpm e2e:gen` fails it.

## When to write one

Anything a user can do in the browser, and any journey the roadmap names under the note's journeys field. A change to a pure library rarely needs one: its evidence is a unit test.

## Related
- [[eng-gate]]
- [[eng-testing]]
- [[proc-write-e2e-scenario]]
