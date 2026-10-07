# scripts — agent instructions

## Read first

- [docs/engineering/eng-dev.md](../docs/engineering/eng-dev.md) — how the tooling is laid out and run.
- [docs/engineering/eng-gate.md](../docs/engineering/eng-gate.md) — what `pnpm verify` and
  `pnpm check` run, and what each check does not prove.
- The `{{project}}-dev` skill, before adding or moving a command.

## Rules

- **`scripts-thin` is blocking**: a production file under `scripts/**` is a shim — at most 40 lines,
  importing only `node:*`, relative modules and `@{{project}}/dev-*`. Its baseline is empty and stays
  empty; new logic goes into a `dev-*` package.
- **A test under `scripts/` is allowed** when it exercises more than one package; it is exempt from
  `scripts-thin` and from `file-budget`.
- **Never rename a command** without updating `AGENTS.md`, `GOAL.md`, the skills and the procedures:
  `friction` and the traceability checks read those names.
- **A check belongs to `@{{project}}/dev-checks`**, not to a script ([proc-add-check](../docs/procedures/proc-add-check.md)).
- **The doc ratchets are not advisory**: `friction` caps process-doc lines and boot tokens. Up needs
  `pnpm friction --raise <metric> --reason "<why>"`.
- The owner skill is `{{project}}-dev`.
