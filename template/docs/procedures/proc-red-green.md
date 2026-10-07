---
type: procedure
title: "Red, then green"
aliases: [TDD, Red-green]
status: active
tags: [procedure, testing]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-tdd
trigger: "Every implementation task"
---

# Red, then green

A check written after the code proves the code passes it, not that it would have caught the code being wrong. So the
failing run comes first and is pasted.

1. **Name the behaviour** in one line, in the words of whoever observes it.
2. **Pick the cheapest selection that can fail on it**: unit, engine (a still, a frame hash, a timing bound),
   worker, contract against a recorded payload, or a Gherkin journey.

   | The change touches | The selection |
   |---|---|
   | pure logic in a package | unit test beside the source |
   | the engine evaluator or kit | unit test with a drawn, hashed or timed assertion |
   | a route, a binding, a queue consumer | worker test in real `workerd` |
   | a recorded vendor payload | contract test |
   | anything a person does in the browser | a `.feature` journey ([[proc-write-e2e-scenario]]) |

3. **Write it and run it.** It must fail for the reason you expect, not on a typo or a missing import.
4. **Paste the RED** into `verification.md` under `## RED`: the command and the real output. A run that was started
   and killed is unrun.
5. **Implement the smallest thing** that makes it pass. No speculative generality, no second refactor in the same
   step.
6. **Run it again and paste the GREEN** under `## GREEN`. If it passed without a change, the check proves nothing:
   go back to step 3.
7. **Run the gate.** `pnpm verify:changed` while iterating, `pnpm verify` before landing.
8. **Write down what did not run** under `## Not run, and why`.

**Done when:** the change's `verification.md` holds a real failing run and a real passing run of the same command.

## Related
- [[eng-testing]]
- [[eng-gate]]
- [[proc-change-lifecycle]]
- [[proc-write-e2e-scenario]]
