---
type: procedure
title: "Add a feature"
aliases: [Feature package, Vertical slice]
status: active
tags: [procedure, feature]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-feature
trigger: "A feat-* note becomes code"
---

# Add a feature

A `feature-*` package is a contained vertical slice: everything one product capability needs, in one place, mounted
by an app ([[eng-features]]). It is where two domains meet, so it is also where ports are injected.

1. **Find the note.** `docs/product/features/feat-<slug>.md`; its `rm-` note and milestone give the scope. If the
   feature is not delivered by an `rm-` note, add one first ([[proc-product-manager]]).
   *Done when:* the descriptor's `id` and the note's name are both known.
2. **Create the package** `feature-<slug>` ([[proc-add-package]]), with `"shipkit": { "layer": "L4",
   "note": "feat-<slug>", "mounts": [...] }`.
3. **Declare the surface** in `descriptor.ts`: `defineFeature({ id, mounts, requires, pages, nav, enabledBy,
   provides, contributes })`. The descriptor is data; it is imported by a Worker, so it holds no React.
   *Done when:* `pnpm modules <id>` prints the surface.
4. **RED.** A worker test per route with a negative case (wrong account, missing credential), or a unit test for pure
   logic, failing and pasted. A shape that crosses a boundary goes into `@{{project}}/contracts` with a parse test before
   any consumer.
   *Done when:* the failing output is in `verification.md`.
5. **Server side.** `./server` wires domains and infra and exports `register(app)` for each runtime it mounts to.
   It is an adapter over a `domain-*` package; past 150 lines `feature-server-thin` warns.
   *Done when:* no binding is imported directly (`infra-monopoly`) and no other feature is imported.
6. **Web side.** `./web` exports the page table and nav entries; each page is a component bound to a `PageRef` by
   id, and the route file is a thin adapter (`page-registry`, `page-adapter`). Empty, loading and error states are
   part of the work.
7. **Journey.** Anything a person does gets a `.feature` file ([[proc-write-e2e-scenario]]).
8. **Gate.** `pnpm verify` and the e2e slice.

**Done when:** `feature-note-link`, `feature-exports`, `page-registry`, `page-adapter` and `layer-boundaries`
pass, the journey is green, and the `rm-` note names the feature.

## Related
- [[eng-features]]
- [[eng-apps]]
- [[eng-packages]]
- [[proc-add-worker]]
