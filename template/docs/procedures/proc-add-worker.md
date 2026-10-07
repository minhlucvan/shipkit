---
type: procedure
title: "Add an app"
aliases: [New app, New Worker, Host]
status: active
tags: [procedure, apps]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-feature
trigger: "A new deployable host"
---

# Add an app

An app is a thin host: one deployable with its own bindings and blast radius, that mounts features and owns nothing
else ([[eng-apps]]). **No app exists yet**: platform code is gated behind Probe 1
(`adr-013-no-platform-code-until-probe-1-passes`), so this procedure starts its life as a plan.

1. **Justify the split.** Name the blast radius, the scaling shape or the credential it must not share. "It is tidier"
   is not a reason; a route goes in the app that already mounts the feature.
   *Done when:* the app's row in [[eng-apps]] says why it is separate.
2. **Create it.** `apps/<name>/` with `package.json` (`"shipkit": { "layer": "app" }`), `wrangler.jsonc`
   (bindings only for what the row lists, a compatibility date), `src/index.ts`, `src/features.ts` (the seam, and
   nothing else), `src/env.ts` derived from `config`, and `README.md` with both required headings.
   *Done when:* `pnpm install` links it and `app-thin` reports nothing.
3. **RED.** A worker test that calls one route (or consumes one message) and fails. Add the `worker` project to the
   root `vitest.config.ts` if this is the first Worker.
   *Done when:* the failing output is pasted.
4. **Mount features** by listing them in `features.ts` and calling `register()` per mounted feature. Routes are
   not listed there.
   *Done when:* the app contains no business rule, no SQL and no screen.
5. **Wire the gate.** Add `deploy` and `dry-run` scripts, add `verify:worker` and `deploy:check` to
   `FULL_GATE` in `packages/dev-gate`, and add the app's row to `DEPLOY_SCRIPTS` in `dev-checks`
   (`deploy-ready` fails a config with no deploy script).
   *Done when:* `pnpm verify` runs `wrangler deploy --dry-run` for this app.
6. **Secrets.** Declare each name in the env registry in `config` and generate `.dev.vars.example`; values live in
   Worker secrets and `.dev.vars`, never in git. List them in [[proc-release-and-deploy]].
7. **Gate.** `pnpm verify`.

**Done when:** the app deploys in dry-run, its first route has a worker test with a negative case, and the gate is
green.

## Related
- [[eng-apps]]
- [[eng-packages]]
- [[proc-add-feature]]
- [[proc-release-and-deploy]]
