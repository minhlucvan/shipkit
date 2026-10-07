---
name: {{project}}-e2e
description: "The Gherkin scenarios and e2e suite in e2e/: feature files, tags, steps, page objects, fixtures and the isolated stack. Load when writing or changing a scenario, tagging @known-issue, or choosing an e2e slice."
---

# End-to-end scenarios

Procedure: `docs/procedures/proc-write-e2e-scenario.md`. Reference: `docs/engineering/eng-e2e.md`.

- Journeys are `e2e/features/journeys/*.feature`; cross-cutting behaviour is `features/cross-cutting/`.
- **Start each feature with a paragraph**: what a green run proves, and what it does not (fakes, recorded fixtures).
- `missingSteps: 'fail-on-gen'`: a sentence with no step fails `pnpm e2e:gen` before any browser starts. That is what makes writing the scenario first a real RED.
- Steps are thin: one sentence calls one page-object method. Selectors and DOM assertions live only in `e2e/pom/`. Prefer `getByRole` / `getByLabel`; never `waitForTimeout`.
- Tags: `@journey`, `@smoke`, `@known-issue`, `@live` (real vendor, never default), `@slow`.
- **A scenario that cannot go green yet** is tagged `@known-issue` and its unimplemented steps `throw new Error('pending: <change-id>')`. Never skip. The default run excludes `@known-issue`; run them with `pnpm test:e2e:known-issues`, and drop the tag when the named change lands.
- The suite boots its own stack (own temp state dir, free port, fake vendors). No `reuseExistingServer`. One worker.

```bash
pnpm e2e:gen                                       # sentences resolve to steps
pnpm test:e2e features/journeys/<name>.feature     # one slice; the default run skips @known-issue
pnpm test:e2e:known-issues                         # the known-issue scenarios, which fail until their change lands
```

Paste the RED and GREEN of the slice into `verification.md`.
