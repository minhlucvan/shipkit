---
type: procedure
title: "Release and deploy"
aliases: [Release, Deploy]
status: draft
tags: [procedure, release]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-pr
trigger: "Cutting a release, or deploying an app"
---

# Release and deploy

**Nothing is deployed yet.** No app exists ([[eng-apps]]), and platform code is gated behind Probe 1
(`adr-013-no-platform-code-until-probe-1-passes`). This is the order the first deployment follows; it is a draft
until it has been run once.

## A release

1. **Gate.** `pnpm verify` and `pnpm test:e2e` on a clean tree at the commit to release.
   *Done when:* both are green and the commit is pushed.
2. **Tracker.** `pnpm build:tracker --done` exits 0 for the milestone being released, or the release says which
   changes are not in it.
3. **Notes.** The release notes come from the archived changes since the last tag: the change ids, their capabilities
   and their pasted proof. Never hand-written from memory.
4. **Tag** `v<major>.<minor>.<patch>` on the commit the gate ran on, and push the tag.

## A deployment

1. **Log in.** `pnpm exec wrangler login` interactively, or export `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID`. Never commit either.
2. **Resources exist.** Create the D1 database, the R2 bucket and the queues the target app's `wrangler.jsonc`
   names; the deploy does not create them. `pnpm deploy:check` refuses a config whose committed id is still a
   placeholder.
3. **Secrets.** The names live in the env registry in `config`; the values are set per Worker with
   `pnpm exec wrangler secret put <NAME> --config apps/<app>/wrangler.jsonc`. A value never enters git, a log or an
   error message.
4. **Dry run first.** `pnpm deploy:dry-run` bundles every Worker; a Worker that will not bundle fails the gate
   ([[eng-gate]]).
5. **Deploy**, then `pnpm exec wrangler tail <worker>` for the first minutes. A binding that mounts only when its
   secret is set fails **silently**, so watch the log rather than assuming the route is live.
6. **Roll back** with `pnpm exec wrangler rollback <worker>` when the release is wrong. Bindings do not roll back:
   a rollback that needs an older binding is a forward fix.

**Done when:** the tag names the commit the gate ran on, every Worker answers, and the first minutes of its log are
clean.

## Related
- [[eng-apps]]
- [[eng-gate]]
- `arch-cloudflare-primitives`
- [[roadmap]]
