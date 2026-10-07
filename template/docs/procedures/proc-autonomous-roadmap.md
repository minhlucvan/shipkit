---
type: procedure
title: "Run the roadmap autonomously"
aliases: [Autonomous mode, Autopilot]
status: active
tags: [procedure, roadmap]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-run-roadmap
trigger: "You want the whole roadmap shipped without sitting in front of it"
---

# Run the roadmap autonomously

Autonomous mode ships the roadmap sprint by sprint until the tracker says it is done. One driver starts a fresh
headless coding session per wave; each session is the **lead**: it names the milestone exit criterion the wave
delivers, briefs one worker subagent per picked change ([[proc-parallel-wave]]), integrates, reviews, lands and
improves, running [[proc-roadmap-wave]]. It pushes only with `--push`. When nothing is eligible it does not wait for a
human: it routes each blocker, writes the missing backlog item, and ships it in the next wave.

## Before you start

1. You are in the repository root, and your harness is installed and authenticated. The driver starts
   `claude -p` by default; a different harness sets `{{PROJECT}}_AGENT_CMD` to a wrapper that accepts the same flags
   (`-p <prompt>`, `--permission-mode`, `--max-budget-usd`, `--output-format json`).
2. The tree is clean or holds only your own work: `git status`. Another writer's in-flight change makes the gate red
   and the run will stop on it. Finish or park it first.
3. `pnpm check` is green and `pnpm tracker:status` shows what remains. Fix a stale tracker with
   `pnpm build:tracker`.
4. Look first: `pnpm run:roadmap --dry-run` prints the exact command and changes nothing.

## Start it

```bash
pnpm run:roadmap                        # ship until done
pnpm run:roadmap --milestone m0e        # stay inside one milestone
pnpm run:roadmap --push                 # also push the current branch after every commit
pnpm run:roadmap --max 6 --budget-usd 10 --iterations 500
pnpm run:roadmap --max-heals 2 --curate-every 5   # heal a failed wave, curate what it learned (the defaults)
pnpm run:roadmap --max-unblocks 2                 # route and backlog a stall instead of stopping (the default)
pnpm run:roadmap --min-free-mb 2048 --keep-logs-days 3   # the resource floor and the log window (the defaults)
```

`--push` is your standing authorisation to push the current branch after every commit (never forced), so a dead run
loses nothing.

## Resources and cleanup

Each wave is a headless agent that runs `pnpm verify`, so a small host can run out of memory when two of them
overlap. The driver bounds that itself: before it spawns a session it reads free memory, cleans up when it is tight,
and **refuses to spawn** and stops with exit 2 when free memory stays under `--min-free-mb` (default 2048).

Cleanup runs before a tight spawn and after every iteration: it prunes stale worktrees and deletes driver logs older
than `--keep-logs-days` (default 3). If you run agents by hand, do the same: one `pnpm verify` at a time.

## Watch it

- `pnpm tracker:status` for milestone progress; `pnpm build:tracker --done` prints
  `ROADMAP working|unblock|stalled|done` and exits 1, 1, 2 or 0. `pnpm tracker:next` lists what is eligible;
  `pnpm build:tracker --blockers` says what stands in the way and which change routes each blocker.
- Each iteration's output is in `reports/roadmap-run/<time>-<n>.log`; the driver prints its last lines. A finished
  wave ends with a `ROADMAP-RUN waves=... shipped=... parked=... state=...` line.
- `git log --oneline` shows each shipped change as a `feat(...)` commit then a `chore(spec): archive ...` commit,
  and `CHANGELOG.md` and the month's journal gain an entry.

## When it stops

| It printed | Meaning | You do |
|---|---|---|
| `ROADMAP done` | every change is done | `pnpm verify` and `pnpm test:e2e`, then review and push yourself |
| `ROADMAP unblock` | work remains, nothing is eligible, but a blocker has a route | nothing: the driver routes and backlogs it, then ships it next wave |
| `ROADMAP stalled` | every remaining route ends at the owner (a credential, money, an irreversible act) | supply the named fact, or delete `blocked_by`/`blocked_kind` and rerun |
| `two iterations in a row made no progress` | a wave is stuck | read the last two logs, fix or park the item, rerun |
| `session exited <n>` | the session failed (budget, auth, rate limit) | read the log, raise `--budget-usd` or wait, rerun |
| `stopped at the iteration limit` | the cap was hit | rerun; it resumes from git |
| `...heals in a row did not help` | the heal sessions could not repair it | read `reports/roadmap-run/journal.md` and the last logs, fix or park the item, rerun |
| `...unblock sessions in a row did not help` | routing a stall changed nothing | read `pnpm build:tracker --blockers` and the last logs; the route is wrong or owner-only |
| `LEARN-REVERTED <sha> <why>` | not a stop: the driver undid a `chore(learn)` commit that touched a protected region or weakened a check | nothing; read the reason if it repeats |

A rerun is always safe: state lives in git and the tracker, so it picks up where the last wave ended.

## Reflect, review, heal, unblock, curate

The run gets better without getting bigger. Each wave ends with a `## Retro` in the change's `verification.md`; a
cause in this repository becomes a row in [[eng-lessons]] (at most 20) that the run **absorbs**: it rewrites the step
that should have caught it, in place, as a `chore(learn): L-NNN ...` commit (a check or test first, prose last) and
deletes the row. Nothing is appended as a list.

- **Review.** The session is the lead and its default is to delegate. After a wave it reviews the handoffs, the journal
  and the retros, or briefs that review as a worker, then acts: absorb a recurring cause into the step that should have
  caught it, open a `bugfix` or `core` change for a real defect, or record the optimization it measured. A reviewer
  proposes; the lead applies every `AGENTS.md` or skill change itself, because one writer keeps the process coherent.
- **Heal.** A failed or stalled session is followed by one fresh session that reads the log, then repairs, parks or
  states the blocker. At most `--max-heals` in a row; never for auth, rate limit or budget.
- **Unblock.** A stall is not an end. `pnpm build:tracker --blockers` names each outstanding change, its kind
  (`owner`, `work`, `superseded`, `dependency`, `missing`) and the change that routes it. The driver starts an
  `--unblock` session (at most `--max-unblocks`): it writes the route and the missing `rm-` backlog item — one wave
  plans, the next ships — and only an `owner` blocker stops the run.
- **Curate.** Every `--curate-every` waves and at the end, a session dedupes the queue and reviews code, performance
  and the process. It may land its own `bugfix` or `core` change; it may not add net lines to `AGENTS.md` or a
  skill, and it applies every instruction-file change itself.
- **Bounds, cost, time.** Budgets and ratchets are in [[eng-friction]]: a failing `friction` check means remove
  something or `pnpm friction --raise <metric> --reason`. The driver reverts a learn commit that touches a protected
  marker or weakens a check; each iteration's cost, turns, heals and reverts is a line in
  `reports/roadmap-run/journal.md`. `git log --grep 'chore(learn)'` lists what the run changed about itself.

## Inside a session instead

One interactive session works until the roadmap is done or the credit runs out. Its context compacts as it grows and,
if it is ever lost, you re-paste the prompt and it resumes from git and the tracker.

```
Load the {{project}}-run-roadmap skill and ship the whole {{project}} roadmap autonomously with --push, following its
Autonomy rules. Loop waves until `pnpm build:tracker --done` exits 0 (done) or 2 (stalled), or I run out of credit.
Each wave: pnpm build:tracker --wave, read the rm- notes, run the OpenSpec flow for the change it names
(pnpm wave:start), test-first with a pasted RED and GREEN, pnpm verify, commit, pnpm wave:land, pnpm build:tracker,
commit, and push the current branch after every commit. Never wait for me between waves. A red baseline is yours to
repair first as its own change. Decide, record in decision.md, continue: correct wrong data, else ship the owning
change, never exempt, loosen or delete a check. If nothing is eligible but a blocker has a route, run
pnpm build:tracker --blockers, write the route and the missing rm- backlog item, and ship it next wave; only an
owner-only blocker stops the run. Park a change that cannot finish instead of faking a GREEN. Stage only your own
files. End each wave with a retro and absorb its lesson into the step that should have caught it, never a list. Stop
only for a credential, an irreversible action, or a repair that cannot be honest, and say it once.
```

## Guardrails

<!-- protected:start -->
It never forces, skips a test or fakes a GREEN, and pushes only with `--push`; it repairs a red baseline itself,
routes a blocker by writing the `rm-` backlog note that clears it, and stops only for a credential, an irreversible
action or a repair that cannot be honest, and on anything outward-facing beyond an authorised push (a vendor call, a
credential). Only the orchestrator archives and writes `GOAL.md`; the orchestrator, or the product owner's groom
session between waves, writes the roadmap notes. You review the commits (already pushed to the branch with `--push`;
merge the branch if it is not `main`).
<!-- protected:end -->

## Done when

- `pnpm build:tracker --done` exits 0, `pnpm verify` and `pnpm test:e2e` are green on a clean tree, and you have
  reviewed the commits.

## Related
- [[proc-roadmap-wave]]
- [[proc-parallel-wave]]
- [[roadmap]]
- [[eng-gate]]
- [[eng-lessons]]
