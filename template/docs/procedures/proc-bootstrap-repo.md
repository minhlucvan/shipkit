---
type: procedure
title: "Bootstrap a repository"
aliases: [New repo, Scaffold]
status: active
tags: [procedure, bootstrap]
created: 2026-10-07
updated: 2026-10-07
confidence: sourced
skill: {{project}}-router
trigger: "Once, when a project adopts this framework"
---

# Bootstrap a repository

The order this repository was built in on 2026-10-07. Each step leaves something the next one can check. A project
that adopts the framework runs the same steps; a project that already has code starts at step 3.

1. **Git.** `git init -b main` in the code workspace. `.gitignore` for `node_modules/ .turbo/ dist/ .wrangler/
   e2e/reports/ e2e/.features-gen/ coverage/ .dev.vars renders/ reports/roadmap-run/`. The product vault is its own
   repository and is ignored from here: `docs/`.
   *Done when:* `git status` is clean and shows no `docs/`.
2. **Root contract.** `AGENTS.md` (golden rules, the gate, the roadmap, the boundaries), `CLAUDE.md` pointing at
   it, `CONTEXT.md` (the colliding terms), `README.md`, `GOAL.md`.
   *Done when:* a fresh agent can name the gate command and the spec workflow after reading only these.
3. **Workspace.** Root `package.json` (`packageManager`, `engines`, the command surface), `pnpm-workspace.yaml`
   (`apps/* packages/* plugins/* e2e`, with a `catalog:`), `turbo.json`, `tsconfig.base.json`,
   `tsconfig.json`, `biome.json`, `vitest.config.ts` (project `unit`; add `worker` and `contract` with the first
   Worker and connector). Every version exact.
   *Done when:* `pnpm install` succeeds and `pnpm typecheck` passes on an empty tree.
4. **The tooling domain.** `packages/dev-core`, `dev-checks`, `dev-gate`, `dev-openspec`, `dev-tracker`, and the
   `scripts/` shims over them. `pnpm check`, `pnpm verify`, `pnpm build:tracker`, `pnpm run:roadmap`.
   *Done when:* `pnpm check` runs and `pnpm check:list` prints every check with its blind spot.
5. **Specifications.** `openspec/` with `config.yaml`, `README.md`, `AGENTS.md`, `schemas/templates/` and one
   schema per change type this project has ([[eng-openspec]]).
   *Done when:* `pnpm verify:specs` passes and `pnpm openspec new change probe --schema core` creates a change
   directory.
6. **Skills.** `pnpm sync:openspec-skills` copies the lifecycle skills into `.agents/skills/`; write the
   `{{project}}-*` roster, starting with `{{project}}-router` ([[eng-skills]]).
   *Done when:* `pnpm check` `skill-roster` and `skill-routing` pass.
7. **The roadmap.** `docs/product/roadmap/` with the phases, the first milestones and one `rm-` note per change;
   `pnpm build:tracker` writes `tracker.json`, `tracker.md` and the `GOAL.md` todo block
   ([[eng-traceability]]).
   *Done when:* `pnpm build:tracker --done` exits 0 or 2, and `pnpm check` is green.
8. **Friction baseline.** `pnpm friction --update` creates `docs/engineering/friction-baseline.json`.
   *Done when:* `pnpm friction` reports no metric above its baseline.
9. **First change.** Record the bootstrap as a `core` change with its tooling record, then run
   [[proc-change-lifecycle]] once end to end.
   *Done when:* `pnpm verify` is green on a clean tree and the first change is archived.

**Done when:** `pnpm verify`, `pnpm check` and `pnpm build:tracker` are green, and the next change starts from
[[proc-roadmap-wave]] rather than from a human's memory.

## Related
- [[eng-monorepo]]
- [[eng-dev]]
- [[eng-openspec]]
- [[eng-skills]]
