# e2e — agent instructions

## Read first

- [README.md](README.md) — the layout and the two commands.
- [../docs/engineering/eng-e2e.md](../docs/engineering/eng-e2e.md) — the rules a scenario follows.
- [../docs/procedures/proc-write-e2e-scenario.md](../docs/procedures/proc-write-e2e-scenario.md) — the procedure.

## Rules

- **`missingSteps: 'fail-on-gen'` is the point**: a sentence with no step fails generation. Never loosen it.
- **A scenario names the journey, not the screen.**
- **A scenario that cannot pass yet** is tagged `@known-issue(<change>)` and its steps throw, naming that change.
- **Recorded, never live**: no scenario needs a model or a vendor in the default run.
- The owner skill is `{{project}}-e2e`.
