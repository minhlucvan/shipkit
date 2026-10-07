---
name: {{project}}-package
description: "Adding or changing a workspace package and keeping the one-way layer rule. Load when a change needs a new package under packages/ or apps/, an import crosses layers, or layer-boundaries or package-prefix fails."
---

# Workspace packages

Procedure: `docs/procedures/proc-add-package.md`. Layout and layers: `docs/engineering/eng-monorepo.md`.

- Add a package only when this change needs it and it has a real consumer. Say why in `design.md`.
- **The prefix is the layer** (`docs/engineering/eng-packages.md`): `contracts`/`config` L0, `infra-*` L1, `domain-*` and `web-*` L2, `feature-core` L3, `feature-*` L4 (use `{{project}}-feature`).
- `package.json`: `name: @{{project}}/<name>`, `"type": "module"`, `"shipkit": { "layer": "..." }`, exact versions, `workspace:*` for internal deps, scripts `typecheck` (and `build` if it emits).
- `tsconfig.json` extends `../../tsconfig.base.json`. Public surface is `src/index.ts`; tests beside code. **Group by responsibility before a folder passes 12 files**: one folder per component, aggregate or domain, with its own `index.ts`; never add a 21st file beside twenty.
- **A package imports only a strictly lower layer.** L0 types only; L1 storage/fixtures; L2 domain/UI; apps wire. Nothing imports an app.
- RED first: one failing test for the first behaviour (`{{project}}-tdd`), then `pnpm install`, then `pnpm check`.
- A domain never imports a domain: declare the port, and any shape two packages share, once in `contracts` (`eng-packages`); the feature injects it.
- `pnpm check` enforces this: `layer-boundaries` (imports), `package-prefix` (name vs `shipkit.layer`), `contracts-purity` (L0 imports only `zod`), `directory-width` (no `src` directory over 20 files; `scripts/directory-width-baseline.json` only shrinks).
- Add or update the row in the `eng-packages.md` inventory in the same PR.
- Write the package's `README.md` (`## What this is`, `## Where to start`) in the same change: `folder-docs`
  is blocking, and `pnpm folders` writes the skeleton you then fill in.
- A `domain-*` package is a capability, not a file: one folder per capability, `src/index.ts` the only
  surface, the clock and the ids as parameters, ports from `contracts`, a test beside each file
  (`domain-anatomy`, `domain-purity`, `domain-has-test`).
