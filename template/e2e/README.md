# @{{project}}/e2e

## What this is

The end-to-end journeys: Gherkin in `features/`, run by playwright-bdd. A journey a person takes, in their words, that
fails when the journey breaks ([[eng-e2e]]). `pnpm e2e:gen` is a gate step; `pnpm test:e2e` runs the suite.

## Where to start

- `features/journeys/<name>.feature` per journey; `steps/` holds the definitions, `fixtures/` the recorded data.
- `missingSteps: 'fail-on-gen'` in `playwright.config.ts`: a sentence with no step fails generation, so a
  scenario written ahead of its code is a RED rather than a skip. Tag it `@known-issue(<change>)` and let its steps
  throw.
- The owner skill is `{{project}}-e2e`; the procedure is `docs/procedures/proc-write-e2e-scenario.md`.
