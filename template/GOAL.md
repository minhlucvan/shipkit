# GOAL — {{project}}

**Status:** active — <what is done, what is open> · **Owner:** the autonomous session
**To ship the roadmap, run `pnpm run:roadmap`** (or one wave at a time with `pnpm build:tracker --wave`). Progress:
`pnpm tracker:status`; finish line: `pnpm build:tracker --done`.
**You are here to complete the project, one wave at a time.** This file is the entry point and the big picture: start
here, run a wave, come back. The detail is in the roadmap, not here.

| Where | What it holds |
|---|---|
| **GOAL.md** (this file) | the objective, how to run a wave, the generated todo, the constraints, the done bar |
| [docs/product/roadmap](docs/product/roadmap/roadmap.md) | per milestone: goal, exit criteria and proofs; per change (`rm-<change-id>`): scope, done-when, constraints |
| `docs/product/roadmap/tracker.md` | generated: every milestone and change, what remains, what is blocked |
| `openspec/` | each wave's change: flows, spec, design, tasks, verification, then the archive and the living specs |
| [docs/product](docs/product/home.md) | the why: features, stories, rules, decisions, architecture |
| [docs/engineering/eng-goal-history.md](docs/engineering/eng-goal-history.md) | the wave log and what this file used to carry |

## Objective

<One paragraph: the outcome, and the boundary — what is deliberately out of scope until the outcome holds.> Every
roadmap item is one OpenSpec change. The project is done when every item is archived (or parked with a named
blocker), every milestone's exit criteria are met, and `pnpm verify` and `pnpm test:e2e` are green on a clean tree.

## Run a wave

A wave is a sprint: a small set of related changes that delivers one named milestone exit criterion and runs its
proof. The session is the **lead** — it plans, briefs a worker subagent per change, integrates, reviews, lands and
improves. `pnpm build:tracker --wave --max <N> [--milestone <m>]` plans it: the eligible changes whose declared
`touches` are disjoint, everything else deferred with a reason. Follow
[proc-roadmap-wave](docs/procedures/proc-roadmap-wave.md) (skill `{{project}}-wave`); with two or more picked,
[proc-parallel-wave](docs/procedures/proc-parallel-wave.md) (skill `{{project}}-wave-worker`).

1. **Orient and name the deliverable.** Read the milestone's exit criteria, then each item's `rm-<id>` note and the
   `feat-*` notes it links. Name the criterion this wave delivers and its proof before you start.
2. **Propose.** `pnpm wave:start <id> --schema <schema>` writes the change and its brief; planning artifacts only.
3. **Apply, test-first.** Task 1.1 is the RED; paste the real failure, then implement to GREEN and paste it.
4. **Verify.** `pnpm verify`, plus the e2e slice the wave touched. Integrate each returned branch first, then sign
   off and land one at a time.
5. **Commit** `feat|fix|chore(<area>): ...` on `main`, then **archive**, set `status: done` in the `rm-` note, run
   `pnpm build:tracker`, and commit `chore(spec): archive <id>`.
6. **Run the proof, log, review.** Report the criterion's proof; log one line under Wave log. Then absorb a recurring
   cause into the step that should have caught it ([eng-lessons](docs/engineering/eng-lessons.md)), open a `bugfix` or
   `core` change for a real defect, or record the optimization you measured.
7. **Next.** Stalled past four apply rounds, or blocked: park it (`blocked.md` plus a row in
   [eng-backlog](docs/engineering/eng-backlog.md)) and take the next eligible item.

## Big picture and todo

Order is dependency order. One item is one OpenSpec change. The boxes are **generated** by `pnpm build:tracker` from
evidence (an archived change is ticked); never tick one by hand.

<!-- tracker:start -->

_Not built yet: run `pnpm build:tracker`._

<!-- tracker:end -->

## Definition of done

- Every milestone's exit criteria are met, each with its proof.
- `pnpm build:tracker --done` exits 0: every change is archived, or parked with a named blocker and a route.
- `pnpm verify` and `pnpm test:e2e` are green on a clean tree, and no journey is `@known-issue`.
- The living specs under `openspec/specs/` describe what the code does.

## Rules of engagement

- **Start from the note.** Read the `rm-` note and its milestone; never work from this file alone.
- **Spec first, check first.** Anything user-visible or spanning more than one package gets a change before code, and
  task 1.1 writes the check and pastes the RED.
- **Keep the ladder honest.** Never tick a todo box by hand, never edit the block between the tracker markers, never
  fake a GREEN, never archive a blocked change.
- **The lead owns the pen.** Workers never write this file, `tracker.*`, other roadmap notes, `openspec/specs/`,
  `AGENTS.md` or `.agents/skills/`.
- **A claim is not evidence.** A claim the gate did not test is named under `## Not run, and why`, not implied.

## Wave log

Newest first. The tracker appends the row from the wave's journal; do not edit by hand.
