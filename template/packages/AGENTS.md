# packages — agent instructions

## Read first

- [docs/engineering/eng-packages.md](../docs/engineering/eng-packages.md) — the layer table, the inventory and each
  check's blind spot.
- [docs/engineering/eng-features.md](../docs/engineering/eng-features.md) — the anatomy of a `feature-*` package.
- The package's own `README.md`. If it is missing or hollow, that is part of the work.

## Rules

- **The layer rule is absolute**: `layer-boundaries` fails an import that points at the same layer or above.
- **Names encode the layer**: `package-prefix` fails a package whose name and `shipkit.layer` disagree.
- **A shape that crosses a boundary is defined once** in `@{{project}}/contracts`, as a zod schema with its inferred
  type and a parse test.
- **Infrastructure appears only in `infra-*` and apps**: `infra-monopoly`, `infra-packages`.
- **The budgets bind**: `file-budget` (400 lines, 12 exports), `directory-width` (20 files at one level).
- **Every package ships a `README.md`** with `## What this is` and `## Where to start`; `folder-docs` fails without
  it.
- The owner skill is `{{project}}-package`; a `feature-*` package is `{{project}}-feature`.
