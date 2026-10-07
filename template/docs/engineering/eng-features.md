---
type: engineering
title: "Feature packages"
aliases: [Features, Vertical slices]
status: draft
tags: [engineering, engineering/monorepo]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Feature packages

A `feature-*` package is a **contained vertical slice**: everything one product capability needs, in one place,
mounted by an app. It is where two domains meet. Layer rules are in [[eng-packages]], the app seam in [[eng-apps]],
the module contract in `arch-module-architecture`. Procedure: [[proc-add-feature]].

## Why a package per feature

Apps stay thin, a feature can be deleted by deleting one directory, and an agent working on one `feat-*` note changes
one package. The change-sized unit of work (an OpenSpec `feature` change, [[eng-openspec]]) maps to one feature
package.

## Anatomy

```
packages/feature-gallery/
  package.json        name @{{project}}/feature-gallery, "private": true,
                      "shipkit": { "layer": "L4", "note": "feat-gallery", "mounts": ["web"] }
  src/
    descriptor.ts     defineFeature({ id, note, mounts, pages, nav, enabledBy, requires, provides, contributes })
    server/           route handlers and workflow steps; wires domains and infra
      index.ts        the ./server entry: exports register(app) per runtime it mounts to
    web/              screens and hooks; web-* only
      index.ts        the ./web entry: exports the page table and nav entries
    *.test.ts         unit tests beside the code
    *.worker.test.ts  server behaviour against local bindings
```

- Two entry points only, `./server` and `./web` (package `exports`). Nothing else is importable from outside.
- `shipkit.note` names the product note it implements; `shipkit.mounts` names the apps that mount it.
- A feature is `private: true`; nothing publishes it.

## The descriptor

`defineFeature({ id, mounts, requires, pages, nav, enabledBy, provides, contributes })`. `id` is kebab-case and
equals the package name without `feature-`; `requires` names the ports the host supplies; `enabledBy` names the
setting or env key that turns the module off; `provides` and `contributes` name the slots it opens and fills.
`feature-core` owns the type and the pure joins `pagesFor`, `enabledModules` and `slotsFor`. `pnpm modules <id>`
prints the declared surface.

## Wiring domains: port injection

A domain never imports another domain. When one needs another's behaviour it declares a port in `contracts` and takes
an implementation as a parameter; the feature is the only place that builds the pair. The graph is reached the same
way: a feature receives a store port and never imports `infra-d1`.

## What a feature must ship

| Item | Check |
|---|---|
| a descriptor that names an existing `feat-*` note | `feature-note-link` |
| only `./server` and `./web` exports | `feature-exports` |
| a worker test per route, with a negative case (wrong account, missing credential) | `pnpm test` |
| a `.feature` journey for anything a person does | `pnpm e2e:gen` and the slice ([[eng-e2e]]) |
| empty, loading and error states in the web screen | review |
| no import of another feature, an `infra-*` binding or an app | `layer-boundaries`, `infra-monopoly` |
| a page bound by id in `./web`, with a thin route adapter | `page-registry`, `page-adapter` |

## Naming

`feature-<slug>` with a short slug. It need not equal the note name; `shipkit.note` is the link, so the note is
never guessed from the name.

## Related
- [[eng-packages]]
- [[eng-apps]]
- [[eng-openspec]]
- `arch-module-architecture`
