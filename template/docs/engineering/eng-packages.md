---
type: engineering
title: "Packages"
aliases: [Package graph, Layers]
status: active
tags: [engineering, engineering/monorepo]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Packages

The authority for what packages exist and what each may import. **The inventory table is the list**: a package is
added by adding its row, so no count appears in prose. Apps are in [[eng-apps]], the anatomy of a feature in [[eng-features]]. Reasoning: `arch-monorepo`, `arch-module-architecture`.

## The layer graph

```
apps/*                 thin hosts: derive routes from page modules
  └─ feature-*   L4    a contained vertical slice; where two domains meet
      └─ feature-core L3  the registration seam: descriptors, pagesFor, enabledModules, slotsFor
          ├─ domain-*  L2  one capability each, pure logic over ports
          ├─ web-*     L2  shared browser code
          │     └─ infra-*  L1  the only code that touches Cloudflare bindings
          │           └─ contracts, config  L0  zod schemas, ports, typed config; no I/O

engine/*          beside L0-L2: pure, imports no packages/**; the platform imports it
packages/dev-*    dev   the repository's own tooling: it reads any layer, nothing imports it
```

**One rule: a package may import only from a strictly lower layer.** Two packages in the same layer never import each
other. The one exception is a `web-*` package importing `@{{project}}/web-ui`: `web-ui` is the base of L2's web side
and a component package cannot be built on primitives it may not import. `layer-boundaries` allows that edge and no
other. A domain that needs another domain's behaviour depends on a **port in `contracts`**; the feature passes the
implementation in.

`engine-*` is its own layer: an engine package imports only other `engine-*` packages and npm modules, and any
platform package may import the engine. `dev-*` sits above the graph: a dev package may import any layer but an app,
and nothing in `engine/`, `apps/` or `packages/` may import it.

## Names encode the layer

| Name | Layer |
|---|---|
| `contracts`, `config` | L0 |
| `infra-*` | L1 |
| `domain-*`, `web-*` | L2 |
| `feature-core` | L3 |
| `feature-*` (all others) | L4 |
| `dev-*` | dev |
| `connector-*`, `adapter-*` | plugin |
| `bench`, `e2e` | outside the graph |

Packages are `@{{project}}/<name>`; the directory is `packages/<name>`, except the engine (`engine/<name>` →
`@{{project}}/engine-<name>`) and the benchmark (`bench/` → `@{{project}}/bench`). Banned names: `utils`, `shared`,
`common`, `lib`, `types`. `package.json` declares `"shipkit": { "layer": "..." }`; `package-prefix` makes the
two agree.

## Inventory

Status: **built** (exists and is gated), **scaffold** (exists as a manifest and an entry point; its behaviour is added
by the change that needs it). Phase is when it is first needed ([[roadmap]]).

| Layer | Package | Owns | Phase | Status |
|---|---|---|---|---|
| dev | `dev-core` | the repo tree reader, the `RepoCheck` contract, the ratchets, the report formatter | M0e | built |
| dev | `dev-checks` | the repository's invariants: `pnpm check` | M0e | built |
| dev | `dev-gate` | the gate's step plan and its two runners: `pnpm verify`, `pnpm verify:changed` | M0e | built |
| dev | `dev-openspec` | the OpenSpec lifecycle-skill bridge: `pnpm sync:openspec-skills` | M0e | built |
| dev | `dev-tracker` | the roadmap engine: `pnpm build:tracker`, `tracker:*`, `wave:start|land`, `run:roadmap` | M0e | built |

Nothing under `L0`–`L4` exists yet, and that is the point: `adr-013-no-platform-code-until-probe-1-passes` gates
platform code behind Probe 1. Those rows land with the milestone that earns them, one `feature` or `contract` change
each ([[proc-add-package]]).

## Per layer

| Layer | Owns | May import | Must ship | Forbidden |
|---|---|---|---|---|
| L0 | schemas, ports, config | nothing internal | a unit test per schema (valid, invalid, boundary); no I/O | Cloudflare types, `fetch`, `Date.now()` in schemas |
| L1 `infra-*` | one Cloudflare resource each | L0 | a worker test against local bindings; the only place binding types appear | business rules; importing a domain |
| L2 `domain-*` | one capability | L0 | unit tests; a `contract.md` in its change; ports declared in `contracts` | importing another domain; binding types in public signatures |
| L2 `web-*` | browser code | L0, and `web-*` → `@{{project}}/web-ui` | token-only classes; empty, loading and error states | server code; business rules; any other same-layer import |
| L3 `feature-core` | the registration seam | L0 | descriptor type tests | any feature logic |
| L4 `feature-*` | one vertical slice | L0–L3 | see [[eng-features]] | importing another feature; touching a binding |
| `dev-*` | the repository's own tooling | any layer but an app, and other `dev-*` | unit tests; a `tooling.md` in its change; a shim under `scripts/**` | being imported by anything outside the domain |

## Contracts first

A shape that crosses a package, process or runtime boundary is defined once, in `@{{project}}/contracts`, and every
consumer imports it. The definition is a zod schema, its inferred type and a parse test of a valid and an invalid
example, and it lands before any consumer. A UI-only prop stays local. One file per area; the barrel is append-only,
so parallel changes do not conflict. A change names the shapes it adds under `## Shared shapes` in its
`contract.md`.

## Deliberately absent

`utils`, `shared`, `common`, `lib`, `types`: a name with no layer says nothing about what may import it, and
those five collect everything. A helper that two packages need is either a shape in `contracts`, a domain function,
or evidence that the split is wrong.

## Related
- [[eng-monorepo]]
- [[eng-apps]]
- [[eng-features]]
- `arch-module-architecture`
