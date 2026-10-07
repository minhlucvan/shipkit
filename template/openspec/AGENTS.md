# openspec — agent instructions

## Read first

- [README.md](README.md) — the layout, the loop and the schema table.
- [../docs/engineering/eng-openspec.md](../docs/engineering/eng-openspec.md) — why the schemas are local and what the
  loop enforces.
- [../docs/procedures/proc-change-lifecycle.md](../docs/procedures/proc-change-lifecycle.md) — the full lifecycle,
  from propose to archive.

## Rules

- **Always pass `--schema`** to `openspec new change` (or use `pnpm wave:start`, which does). An omitted one pins
  the config's default into the change at creation and stays pinned.
- **The planning boundary is absolute**: a propose step writes planning artifacts only and never starts
  implementation in the same response, even if asked.
- **Task 1.1 is the flow barrier**: write the check named in `flows.md`, run it, and paste the RED into
  `verification.md` before any implementation task.
- **Never hand-edit `openspec/specs/`.** It is written by `openspec archive`.
- **Scenarios use exactly four hashes** (`#### Scenario:`); three parses as prose and asserts nothing.
- **`verification.md` holds pasted output**, never a summary of output: the RED, the GREEN, the selection that ran
  and every check that did not.
- **`template-drift` holds the schema templates byte-identical** across the schemas; edit the shared template and
  every copy together.
- The owner skills are `openspec-propose`, `openspec-apply-change` and `openspec-archive-change`.
