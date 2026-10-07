---
name: {{project}}-tdd
description: "Test-first development and which test mode answers which claim: RED to GREEN, file suffixes, what verification.md must paste. Load when implementing logic, fixing a bug, or writing a check in flows.md."
---

# Red-green

Procedure: `docs/procedures/proc-red-green.md`. Reference: `docs/engineering/eng-testing.md`.

1. Name the behaviour in one sentence (from `flows.md` or a spec scenario).
2. Pick the cheapest mode that can observe it:
   | About | Mode | File |
   |---|---|---|
   | pure logic, schemas (a `@{{project}}/contracts` shape: a valid and an invalid example), math | unit | `<name>.test.ts` |
   | route, D1, R2, Durable Object, queue | worker | `<name>.worker.test.ts` |
   | vendor payload to our events | contract | `<name>.contract.test.ts` |
   | a person completing a journey | bdd | `.feature` (see `{{project}}-e2e`) |
3. Write the check. Assert observable results, not implementation. Use `@{{project}}/testkit` fixtures; never a live vendor.
4. **Run it and read the failure.** It must fail on the assertion about the missing behaviour. An import error, typo or timeout is not a RED.
5. Paste the RED with its command into `verification.md`.
6. Write the smallest code that passes. Paste the GREEN.
7. Refactor with tests green. Break the code once to confirm the test can fail.

## Never

- `.skip` / `.todo` to get green. A check that cannot pass yet is `it.fails(...)` or `@known-issue`, naming the change that fixes it.
- `index.test.ts` or tests in `__tests__/`: a wrongly named file silently does not run (`pnpm check` `test-naming`).
- Weaken or delete a test to go green without saying so in `verification.md`.
- Add a repo check by importing a symbol that does not exist yet. Land the check as a stub that reports nothing, so the RED is an assertion (`expected '' to match /…/`), not an import error (`proc-add-check`).

A run that was started and killed is unrun.

**A check is not trusted until a broken tree has failed it.** Write the fixture first, make the rule
report nothing (RED), then implement it. A guard that passes on the real tree while parsing nothing looks
identical to a guard that works — `page-registry` did exactly that in `adopt-the-module-architecture`
until a mutation run failed it.
