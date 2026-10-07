# shipkit — agent instructions

This repository is a **template**, not a product. Nothing here is built, deployed or gated at the top level; the
useful artifact is `template/`, which is instantiated into other projects.

## Read first

- [README.md](README.md) — what the template contains, how to instantiate it, and what it assumes.
- [template/AGENTS.md](template/AGENTS.md) — the contract that lands in the new project.

## Rules

- **The template must gate green in a fresh instantiation.** Every change here is verified by:

  ```bash
  rm -rf /tmp/shipkit-check
  node create.mjs /tmp/shipkit-check --name scratch-app --no-git
  cd /tmp/shipkit-check && pnpm install && pnpm lint:fix && pnpm build:tracker && pnpm friction --update
  pnpm check && pnpm verify
  ```

  A change that only looks right is not done. `lint:fix` is part of it because the formatter's line breaks depend
  on the name length, and `friction --update` because the ratchet baseline is the tree's own numbers.
- **One placeholder, three cases.** `{{project}}` (scope and skill prefix), `{{Project}}` (capitalised),
  `{{PROJECT}}` (environment variables). Never write a real project name into the template.
- **No product content.** The template carries the process and the scaffold, not one project's features, roadmap or
  domain code. An example that names a real product is a bug.
- **Keep the token in path names.** A directory that carries the project name (`.agents/skills/{{project}}-router/`)
  keeps the placeholder; `create.mjs` renames it.
- **Deleting is a feature.** When a file stops earning its place in the template, delete it and its registry row in
  the same change.
