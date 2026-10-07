---
name: {{project}}-feature
description: "Adding a feature-* package or a Worker app: vertical slice anatomy, port injection, features.ts mounting, the thin-host rule. Load when a feat-* note becomes code, a route, screen or queue consumer is added, or a new deployable is needed."
---

# Features and apps

Procedures: `docs/procedures/proc-add-feature.md`, `docs/procedures/proc-add-worker.md`. Reference: `docs/engineering/eng-features.md`, `eng-apps.md`, `eng-packages.md`.

- **One `feat-*` note, one `feature-*` package.** `package.json` carries `shipkit.note` (the note) and `shipkit.mounts` (the apps). Entry points are `./server` and `./web` only.
- **A feature is where domains meet.** A domain declares the port it needs in `contracts`; the feature injects the implementation. A shape that crosses a boundary is defined once in `@{{project}}/contracts` before its consumers; a large feature starts with its contract change and the implementations depend on it (`eng-packages`). Never import another domain, another feature, an `infra-*` binding, or an app.
- **Apps are thin hosts.** Business rules, SQL and screens never live in `apps/*`. `src/features.ts` is the only wiring file.
- **A screen is done when its journey is green and every state is handled.** A green unit test alone is not looks-right.
- **RED first**: a `.feature` journey for what a person does and a worker test per route with a negative case (`{{project}}-tdd`, `{{project}}-e2e`).
- **Group by responsibility before a folder passes 12 files**: one folder per aggregate or screen under `src/server` and `src/web`, never a 21st file beside twenty (`directory-width`).
- Missing logic that two features need is a new `domain-*` package (`{{project}}-package`), landed first.
- Update the inventory row in `eng-packages.md` (or the app row in `eng-apps.md`) in the same change.
- `pnpm check` enforces `feature-note-link` (the note exists) and `feature-exports` (only `./server` and `./web`); `testkit` and the first worker test arrive with the first route.
- The feature's `README.md` names the capability, the apps it mounts and where its screen lives; `folder-docs`
  fails without it, and the group `AGENTS.md` files carry the kind's rules.
- **Declare the module, do not wire the app**: `pages` (`PageRef` per screen), `enabledBy`, `requires`,
  `provides`/`contributes`; `./web` exports `pages: PageModule[]` binding a component to each id; `./server`
  is an adapter over a `domain-*`. The route file is a ≤ 15-line adapter (`page-adapter`), and
  `pnpm modules <id>` prints what you declared.
