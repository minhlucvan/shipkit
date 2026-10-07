# packages

## What this is

The product's packages, one layer each: `contracts` and `config` at L0, `infra-*` at L1, `domain-*` and `web-*` at
L2, `feature-core` at L3, `feature-*` at L4, and the repository's own tooling as `dev-*` above the graph. The
authority is [docs/engineering/eng-packages.md](../docs/engineering/eng-packages.md).

## Where to start

- A package is added by the change that needs it, never ahead of one:
  [proc-add-package](../docs/procedures/proc-add-package.md).
- The inventory table in `eng-packages.md` is the list; a package without a row does not exist.
- Each package carries a `README.md` with `## What this is` and `## Where to start` (`pnpm check` `folder-docs`).
