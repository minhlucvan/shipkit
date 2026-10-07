---
type: procedure
title: "Write an e2e scenario"
aliases: [Gherkin, Journey]
status: active
tags: [procedure, e2e]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-e2e
trigger: "A change touches a user journey"
---

# Write an e2e scenario

A scenario is a journey a person takes, in their words, and it fails when the journey breaks.

1. **Name the journey**, not the screen: "a founder fills a template and keeps the film".
2. **Write the `.feature` file** under `e2e/features/journeys/`: one `Feature`, one scenario, `Given/When/Then` in
   the user's language. Tag it: `@known-issue(<change>)` while the change that makes it pass is open.
3. **Write the steps**, reusing `steps/` where the wording already exists. A step with no definition and no match is
   a finding, not a pending test.
4. **Seed the data** from `fixtures/`, not from a live vendor. A scenario that needs a model runs against a recorded
   response.
5. **RED.** Run the slice: `pnpm test:e2e features/journeys/<name>.feature`. Paste the failing output into the
   change's `verification.md`.
6. **Make it pass**, then paste the GREEN. The `@known-issue` tag comes off in the change that removes the reason
   for it.
7. **Keep it in the gate.** `pnpm e2e:gen` must generate the file, and the scenario must fail when its step is
   missing.

**Done when:** the slice runs green, the tag (if any) names an open change, and `pnpm e2e:gen` sees the file.

## Related
- [[eng-e2e]]
- [[eng-testing]]
- [[proc-red-green]]
