---
type: engineering
title: "Monorepo"
aliases: [Workspace, Repository layout]
status: active
tags: [engineering, engineering/monorepo]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Monorepo

One pnpm workspace at the repository root, built with turbo, with `engine/` as a self-contained sub-graph and the
platform beside it. `docs/` is a separate git repository. A package may import only from a strictly lower layer.

## Toolchain

| Tool | Version (pinned) | Why |
|---|---|---|
| Node | 24 LTS (`engines: >=24`) | Matches the machine and the Workers Node compat |
| pnpm | 12.x, set in `packageManager` | Workspaces, strict deps, `catalog:` for shared versions |
| turbo | 2.x | Task graph and caching for `build` and `typecheck` |
| TypeScript | 5.9, `strict`, project references off | One `tsconfig.base.json`; each package extends it |
| Vitest | 4.1 | Unit tests in Node; a `worker` project arrives with the first binding |
| Biome | 2.5 | Lint and format in one fast tool |
| OpenSpec | `@fission-ai/openspec` 1.14.0, pinned devDependency | See [[eng-openspec]] |
| Playwright + playwright-bdd | pinned in `e2e/` | See [[eng-e2e]] |
| wrangler | arrives with the first Worker | See [[eng-apps]] |

Every version is exact — no `^`. A dependency bump is its own `core` change.

## Layout

```
{{project}}/                       the code workspace (the repository root)
  AGENTS.md  CLAUDE.md  CONTEXT.md  README.md  GOAL.md    the contract; nothing else at the root
  apps/           thin hosts: web, api, studio, render, mcp                             -> eng-apps
  packages/       contracts, config, infra-*, domain-*, web-*, feature-core, feature-*, dev-*  -> eng-packages
  plugins/        connector-*, adapter-*
  images/         sandbox (a harness + vibe) and render (Chromium + ffmpeg) container images
  e2e/            Gherkin + playwright-bdd                                              -> eng-e2e
  openspec/       schemas, changes, living specs                                        -> eng-openspec
  .agents/skills/ developer skills                                                      -> eng-skills
  scripts/        entry shims over packages/dev-*                                       -> eng-dev
  docs/           this vault, its own git repository
```

The detail is not repeated here: [[eng-packages]] is the authority for packages and the layer rule, [[eng-apps]] for the
hosts, [[eng-features]] for a feature slice.

## The layer rule
A package imports only a strictly lower layer, and `pnpm check` `layer-boundaries` holds it.

## Why turbo and pnpm

`catalog:` keeps one version per shared dependency in `pnpm-workspace.yaml`; turbo caches `typecheck` per package so
the gate stays cheap as the tree grows. Neither is load-bearing for the engine, so either can be replaced without
touching `engine/*`.

## Related
- [[eng-packages]]
- [[eng-dev]]
- [[eng-gate]]
- `arch-monorepo`
