---
type: procedure
title: "Add a package"
aliases: [New package, Layer]
status: active
tags: [procedure, dev]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-package
trigger: "A change needs a new package"
---

# Add a package

A package is added by the change that needs it, never ahead of one, and its name says which layer it is in
([[eng-packages]]).

1. **Name it.** `contracts`, `config`, `infra-<primitive>`, `domain-<capability>`, `web-<area>`,
   `feature-core`, `feature-<slug>`, `engine-<part>`, `dev-<concern>`. No `utils`, `shared`, `common`,
   `lib` or `types`, ever.
   *Done when:* the prefix and the layer agree (`package-prefix` checks it).
2. **Create the manifest.** `packages/<name>`, `package.json` with the exact version pins,
   `"private": true`, `"shipkit": { "layer": "<L0|L1|L2|L3|L4|dev>" }`, the `exports` map, a `typecheck`
   script and `tsconfig.json` extending `tsconfig.base.json`. `README.md` with `## What this is` and
   `## Where to start` (`folder-docs` requires both headings).
   *Done when:* `pnpm install` links it and `pnpm turbo run typecheck` passes.
3. **Add the row** to [[eng-packages]]: layer, what it owns, what it may import, its phase and its status.
   *Done when:* the inventory and the tree agree.
4. **RED.** The package's first behaviour, failing, pasted into `verification.md` ([[proc-red-green]]).
   *Done when:* the check fails on the empty package.
5. **Implement the smallest surface** the caller needs. Declare a port in `contracts` when the shape crosses a
   package, process or runtime boundary.
   *Done when:* `pnpm check` reports no new finding for `layer-boundaries`, `package-prefix` or
   `layer-boundaries`.
6. **Create the change** with `--schema dev` for tooling, `--schema engine` for the SDK, otherwise `feature`
   or `contract`, and record the package in its `tooling.md` or `contract.md`.
7. **Gate.** `pnpm verify`.

**Done when:** the package exists, its row is in the inventory, its README carries both headings, and the gate is
green.

## Related
- [[eng-packages]]
- [[eng-monorepo]]
- [[proc-add-feature]]
- [[proc-change-lifecycle]]
