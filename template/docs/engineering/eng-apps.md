---
type: engineering
title: "Apps"
aliases: [Workers, Hosts, Deployables]
status: draft
tags: [engineering, engineering/monorepo]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Apps

An app is a **thin host**: one deployable with its own bindings and blast radius, that mounts features and owns
nothing else. Packages are in [[eng-packages]], features in [[eng-features]]. Decision:
`adr-030-cloudflare-native-platform`.

## The apps

| App | Runtime | Bindings | Mounts | Phase | Why separate |
|---|---|---|---|---|---|
| `web` | Worker + static assets | none; reaches `api` over its own routes | every feature's `./web`, plus `web-player-embed` | M1 | the UI deploys without touching data paths |
| `api` | Worker (Hono) | D1, R2, Queues, AI Gateway | features' `./server` with `mounts: ["api"]` | M1 | projects, credits, brand intake and the export API |
| `studio` | Worker + Durable Object + Sandbox | DO, Sandbox, R2, AI Gateway | the session feature | M2 | one coordinator per project session, with the director in a sandbox behind it (`arch-studio-runtime`) |
| `render` | Worker + Workflows + Containers | Workflows, R2, Queues | the render-plan feature | M3 | fan-out and long-running capture must not starve the API (`arch-render-farm`) |
| `mcp` | Worker | read-only bindings | the MCP surface | later | mirrors `vibe` one-to-one for harnesses that prefer MCP |

**Nothing here exists yet.** `adr-013-no-platform-code-until-probe-1-passes` gates the platform behind Probe 1, so
the first column is a plan, not an inventory. An app is added by the change that needs it, and that change adds its
`wrangler.jsonc`, its `deploy` script and its first route together (`deploy-ready` fails an app that has a config
and no deploy script).

## The thin-host rule

```
apps/api/
  wrangler.jsonc     bindings, routes, DO and Workflow classes, compatibility date
  src/index.ts       builds the app and calls register() for each mounted feature
  src/features.ts    THE seam: the list of features this app mounts, and nothing else
  src/env.ts         the typed Env, derived from @{{project}}/config
  package.json       "shipkit": { "layer": "app" }
```

- Routes are not listed in `features.ts`; mixing routes and the registry is how that file becomes the place
  everything is wired.
- An app holds no business rules, no SQL and no screens. A host file that needs logic means the logic belongs in a
  feature or a domain.
- `app-thin` warns when a host's `src` passes a line budget. The number is a heuristic.
- An app imports packages freely, never another app.

## Gate

`pnpm verify` runs `pnpm verify:specs` and `pnpm e2e:gen`. When the first Worker lands, `deploy:check` (which refuses
a deploy while a committed resource id is still a placeholder) and `verify:worker` (`wrangler deploy --dry-run` for
every app that has a `wrangler.jsonc`) join `FULL_GATE` in `packages/dev-gate`. Each Worker carries a worker test
per route ([[eng-testing]]).

## Related
- [[eng-packages]]
- [[eng-features]]
- [[eng-monorepo]]
- [[eng-gate]]
- `arch-cloudflare-primitives`
- [[proc-release-and-deploy]]
