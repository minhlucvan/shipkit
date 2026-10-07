# Agent instructions

{{project}} is <one line: what this project is, for whom, and what it is not>. Product:
[home](docs/product/home.md). How we build it: [engineering](docs/engineering/engineering.md). How-tos:
[procedures](docs/procedures/procedures.md). The architecture of record:
[architecture](docs/product/architecture/architecture.md).

`docs/` is the product-engineering workspace: research and PRDs, the product vault, the engineering notes and the
procedures. It can be its own git repository; if it is, add `docs/` to `.gitignore` here and commit product work
there.

## Read first

1. [CONTEXT.md](CONTEXT.md): terms that mean one thing in the product and another in our workflow.
2. This file, then the `{{project}}-router` skill for any task: it names the owner skill.
3. Commands print a summary and failures when `{{PROJECT}}_QUIET=1` is set (`--verbose` prints everything).
4. The folder you are changing: its `README.md` and `AGENTS.md`.

## Golden rules

<!-- protected:start -->
1. **Spec first, check first.** Anything user-visible or spanning more than one package gets an OpenSpec
   change before code. Task 1.1 of every change writes the check, runs it, and pastes the RED.
2. **Red, then green, both pasted.** A change is done when `verification.md` holds a real failing run and a
   real passing run, not when its checkboxes are ticked. A killed run is unrun.
3. **Git and code are truth.** If a note disagrees with code or an archived spec, fix the note.
4. **One-way layers.** A package imports only a strictly lower layer; nothing imports an app.
   `pnpm check` enforces it.
5. **A new abstraction earns its place by deleting.** A new package, schema or skill is added by a change
   that needs it, never ahead of one.
<!-- protected:end -->

## The gate

`pnpm verify` runs lint, typecheck, check, test and specs. `pnpm verify:changed` runs only what your uncommitted
files can affect: use it while iterating, and `pnpm verify` once before landing. For a user-visible change also run
its e2e slice (`pnpm test:e2e features/journeys/<name>.feature`). `pnpm check:list` prints every check and **what it
does not prove**. A green gate proves the process and the shape, not the product: do not claim what you did not run,
and name every check that did not. A new repo check is a `dev` change
([proc-add-check](docs/procedures/proc-add-check.md)).

## Roadmap and delegation

Start at [GOAL.md](GOAL.md), read the item's `rm-<change>` and milestone notes in `docs/product/roadmap/`, and run a
wave (`{{project}}-wave`). A wave is a sprint: a small set of related changes that delivers one named milestone exit
criterion and runs its proof. `pnpm build:tracker --wave` plans it from the eligible changes whose declared
`touches` are disjoint, so a plan never puts two changes on one file. The session is the **lead**;
`/{{project}}-run-roadmap` is the whole of it.

- Two or more picked changes go to one worker subagent each, in its own worktree (`{{project}}-wave-worker`,
  [proc-parallel-wave](docs/procedures/proc-parallel-wave.md)); one picked change the lead ships itself. A worker's
  report is a claim until `pnpm verify` agrees on the merged result.
- The lead delegates by default and keeps planning, the merge decision, the retro and the pen: a reviewer proposes,
  the lead applies every change to this file or a skill.
- Only the lead writes `GOAL.md`, `docs/product/roadmap/tracker.*`, this file and `openspec/specs/` (by archive);
  between waves the product owner's groom session writes the other roadmap notes (`rm-*`, milestone listings).
- Never merge a red branch or one whose diff leaves its `Touches`. Stage only your own files: the tree may hold
  another writer's.
- Lessons are not listed here: the run keeps open ones in [eng-lessons](docs/engineering/eng-lessons.md) and rewrites
  the step that should have caught each.

## Specifications

`pnpm openspec new change <id> --schema <feature|connector|bugfix|core|web-ui|contract|dev>`: **always pass
`--schema`** (an omitted one is pinned at creation). Loop, schemas and archive gate:
[openspec/README.md](openspec/README.md). `openspec/specs/` is written only by `openspec archive`. **The planning
boundary is absolute:** a propose step writes planning artifacts only and never starts implementation in the same
response, even if asked.

## Boundaries

<!-- protected:start -->
- Never hand-write into `openspec/specs/`.
- Never hand-edit an `openspec-*` skill; run `pnpm sync:openspec-skills`. `pnpm check` diffs them against the CLI.
- Never commit a credential, a real customer payload, or an unscrubbed vendor fixture. Secrets live in the deploy
  target's secret store and `.dev.vars`, never in git, logs, or error messages.
- Never call a live model or vendor from a default test. Use recorded fixtures; `@live` is manual.
- Never skip a test to get green. A check that cannot pass yet is `it.fails` or `@known-issue`, naming the change
  that fixes it.
- A change that cannot finish is parked in the backlog as a blocker: `blocked.md` in the change directory and a row in
  [docs/engineering/eng-backlog.md](docs/engineering/eng-backlog.md). Never archive a blocked change.
  `pnpm check` `blocked-backlog` holds the record.
- Pin exact dependency versions. A bump is its own `core` change.
<!-- protected:end -->

## Git

<!-- protected:start -->
- Land each wave directly on `main`: commit and push the work first, then archive the change, then update the product
  note and push. No branch and no PR by default.
- Conventional Commits scoped by area: `feat(<area>):`, `fix(<area>):`, `chore(core):`.
- A PR only when asked: branch `feature/<slug>`, `fix/<slug>` or `chore/<slug>`; the required check is the single
  `ci` job.
- CI runs `pnpm verify` on `main` and on any PR.
<!-- protected:end -->
