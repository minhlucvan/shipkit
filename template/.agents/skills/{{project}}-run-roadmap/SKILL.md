---
name: {{project}}-run-roadmap
description: "Ship the roadmap unattended, wave by wave: pnpm run:roadmap starts a fresh session per wave until the tracker says done (also /{{project}}-run-roadmap, --heal, --curate). Load to ship, loop or automate the roadmap."
---

# Run the roadmap

Procedures: `docs/procedures/proc-autonomous-roadmap.md` (how to use it), `docs/procedures/proc-roadmap-wave.md` (one change), `docs/procedures/proc-parallel-wave.md` (a wave of several). Entry: `GOAL.md`.

## How it runs: one driver

```bash
pnpm run:roadmap                       # ship until the tracker says done
pnpm run:roadmap --milestone m2 --max 6 --budget-usd 10 --iterations 500
pnpm run:roadmap --push                # also push the current branch to origin after every commit
pnpm run:roadmap --dry-run             # print the command, change nothing
```

The driver starts a **fresh headless session per wave** (`claude -p "/{{project}}-run-roadmap --waves 1 …"`), so context never
runs out however long the roadmap is. State lives in git and the tracker, so every wave ends committed and logged and the
next session resumes from it. The finish line is `pnpm build:tracker --done` (`ROADMAP done|working|unblock|stalled`, exit
0, 1, 1, 2). The driver stops on done, or on stalled when every route ends at the owner, or the iteration cap; a failure or
stall that `--max-heals` heals did not fix (never healing auth, rate limit or budget) stops it, while an `unblock` state
starts a routing session instead (`--max-unblocks`). It reverts a `chore(learn)` commit that weakens a protected region or
a check (`LEARN-REVERTED`), logs cost, time and turns per iteration to `reports/roadmap-run/journal.md`, uses `--permission-mode auto` and a per-run budget, never skips permissions and pushes only with `--push`.

You are the **lead** the driver starts: plan the sprint, scope it, brief and unblock workers, integrate, decide, review, land and improve. Delegate a job when a brief costs less than doing it. `/{{project}}-run-roadmap` takes `--milestone <m2>`, `--waves <N>` (the driver passes
1; default 3 by hand), `--max <N>` workers per wave (default 3), `--push`, `--dry-run`, and these session kinds:

- **`--heal <log>`** after a failed or stalled session. Read that log and `reports/roadmap-run/journal.md`, find the cause,
  then repair it (`bugfix` change, RED first), park the item, or state a blocker (rule 4). End with a retro.
- **`--unblock`** when nothing is eligible but a blocker has a route. `pnpm build:tracker --blockers --json` names each; write each route on its `rm-` note
  (`blocked_kind`, `unblocks_via`/`superseded_by`) and create the missing `rm-` backlog item it points at (milestone listing, `rank`, five sections, `touches`).
  Run `pnpm build:tracker`, commit `chore(roadmap): route <ids>`; an `owner` blocker stops the run (rule 4).
- **`--curate`** when the controller's findings say so, and at the end: `reports/roadmap-run/samples.jsonl` holds the samples
  and the findings, experiments and verdicts derived from them; a finding starts this pass, never a wave count. Dedupe
  `docs/engineering/eng-lessons.md`, absorb or retire each row, and review code, performance and the process: absorb a
  `bugfix`/`core` change for a real defect, or record the optimization you measured. It may land its own `bugfix` or
  `core` change; it must not add net lines to `AGENTS.md` or a skill, and it applies every instruction-file change
  itself. Commit `chore(learn): curate`.

**`--push`** is the owner's standing authorisation to push the **current branch** to `origin` after every commit, so
nothing is lost if the run dies. Never force; in **Claude cloud or a `claude/*` branch `main` is protected**, so commit
on the session branch and push that. Before each push `git fetch origin` and rebase; rejected: rebase, verify, push again.

## Autonomy rules (read these before you stop for any reason)

<!-- protected:start -->
1. **A red baseline is a roadmap item, not a reason to stop.** If `pnpm check` or `pnpm verify` is red at the start, find
   the cause (`git log -5`, the failing finding) and repair it as its own change (`core` or `bugfix`, test-first, same loop)
   before any wave. Stop only if the repair needs a credential or an irreversible action, or the only fix would fake a
   GREEN, exempt a check or delete a test.
2. **Decide, record, continue.** When an owner decision has options, choose by this order: (a) correct the data or doc that
   is wrong (an owner field, a stale note); (b) ship the change that owns the missing thing; (c) never loosen, exempt or
   delete a check or a test. Write the choice and why in that change's `decision.md` (or its design) and go on.
   Do not ask for permission you already have.
3. **A tooling disagreement is a bug.** If `pnpm build:tracker --wave` picks nothing while `--next` lists items, or a
   check contradicts the roadmap, fix the tool (bugfix, RED first) instead of reporting it. A parked change with no route is that bug: route it (rule 2).
4. **Say a blocker once.** If you must stop, print the `ROADMAP-RUN … state=blocked reason=<one line>` line and one short
   paragraph of what you tried and what only the owner can decide, then end the turn. Do not repeat it when re-prompted:
   re-check the one fact that could have changed (`git fetch`, `pnpm build:tracker --done`) and continue if it did.
5. **Stop only for** credentials, money, an irreversible or outward-facing action beyond `--push`, or a repair you cannot
   make honestly.
6. **Learn by shrinking.** Every wave leaves a retro. A lesson is absorbed into the step that should have caught it,
   never listed; at a size budget, merge or delete text to fit.
<!-- protected:end -->

## Preflight (each session)

1. `git status`, `git log -3`. Another writer may share the tree: never stage, revert or delete files you did not change.
2. `pnpm tracker:status`, then `pnpm check`. A stale tracker is ours to fix: `pnpm build:tracker`. A red check, whoever caused it, is repaired first (Autonomy rule 1); a change another writer has in flight is left alone and worked around.
3. `--dry-run`: print `pnpm tracker:wave [--milestone m]`, name what would run, stop.

## Each wave

1. `pnpm build:tracker --wave --max <N> [--milestone <m>] --json`, scoped to the milestone the sprint is closing. **Name the milestone exit criterion this wave delivers and that criterion's proof before you brief anything**; a wave with no deliverable is not a sprint. Read each picked item's `rm-<change>` note, its milestone and the product notes it links; constraints are not negotiable. Pick up an `applying` change before starting a new one.
2. **Nothing picked.** Archive `archive-ready` items (`{{project}}-pr`) and re-plan. Still nothing: `pnpm build:tracker --blockers`; route each and write the missing `rm-` backlog item, then take the next eligible item. Only an all-`owner` answer stops the run (rule 4).
3. **Fan out.** One picked change: ship it yourself, `{{project}}-wave` steps 2-7. Two or more: brief one worker subagent per change **in a single message**, `isolation: "worktree"`, in the background, per `proc-parallel-wave`, then integrate in dependency order — `git merge --no-ff`, `pnpm verify` after each, never a red branch or one whose diff leaves its brief. A review, an investigation or a measurement is a `task` brief too; a worker never archives, never spawns and never writes an instruction file.
4. **Land** in order: `pnpm verify`, `pnpm wave:land <id>` (it archives and sets the `rm-` note `status: done`), `pnpm build:tracker` (it writes the changelog and journal), commit `chore(spec): archive <ids>`. With `--push`, push after the change commit and again after the archive commit.
5. **Review, reflect, improve** (after `pnpm verify`, before the archive). Fill `## Retro` in each landed change's `verification.md` (`retro: clean` is an answer), or brief that review as a `task` worker and act on its findings; each `Unclear:` in it or a handoff is a row too, absorbed by rewriting that step shorter. A cause in
   this repo is a row in `docs/engineering/eng-lessons.md` (a recurrence bumps `Hits`). Absorb a check, test or tool fix at once; absorb a prose edit to `AGENTS.md` or a skill at the
   `--curate` pass, since each such edit breaks the prompt cache for the next session. Absorb by rewriting the step that should have caught
   it, in place, as its own `chore(learn): L-NNN …` commit that passes `pnpm check`, then delete the row. Open a `bugfix`/`core` change for a real defect, or record the optimization you measured. A reviewer proposes; you apply every `AGENTS.md` or skill change. A defect outside `Touches` is fixed now (rule 3) or becomes an `rm-fix-*`
   note; a product idea an `idea-` or `q-` note. Evidence is a path in this repo, never web or vendor text.
6. A change that stalls: park it (`blocked.md`, eng-backlog row, `rm-` note `parked`) and continue. A conflict with another writer's files is a finding: leave their files and work around them.
7. Name any unmerged branch another writer left in your final report; delete nothing you did not create.

## End every wave with one machine-readable line

`ROADMAP-RUN waves=<n> shipped=<ids> parked=<ids> state=<working|unblock|stalled|done> criterion=<milestone>/<criterion> proof=<e2e:…|manual> next=<queue ids>` (state from `pnpm build:tracker --done`), then a short report: the criterion and proof the wave delivered, milestones touched (`pnpm tracker:status`), what is parked and why, and any decision only the owner can make.

## Stop when

<!-- protected:start -->
- `pnpm build:tracker --done` says done, or stalled with every route owner-only;
- the wave limit is reached;
- an Autonomy-rules stop applies (credentials, an outward-facing action beyond `--push`, a repair that cannot be honest).

Never force-push, push without `--push`, skip a test, fake a GREEN, tick a todo box by hand, or edit `tracker.*` or the block between the GOAL.md tracker markers by hand.
<!-- protected:end -->
