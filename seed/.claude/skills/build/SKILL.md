---
name: build
description: Build a designed bet to code that passes kit check, the code reviewer and the judge, then deliver it to the owner. Alone for a small bet; as the team lead for a large one (contracts first, then parts in waves). Use when the agenda says "/build B-...", "build B-...", or a delivery came back rejected.
---

# /build: from design to a delivered feature

**This project's own rules** for this skill are in `team/skills/build.md`, if it exists: read it first, and where
it differs from this file, it wins. The team improves the skill there; this file is the kit's and is replaced on update.

Done is not "the code exists". Done is: the owner can try it, and the judge already did. CLAUDE.md applies.

## 1. Start

```bash
./kit bet show B-...      # the card, and the reworks with the owner's or reviewer's words
./kit bet advance B-...   # designed → building; records the base commit of this folder and each repo
```

Read `team/design/B-....md` and the journey. If the design is wrong, fix the design first, then the code.
Aim for the simplest thing that passes the done-when command (`./kit bet show`); no placeholders, no TODOs.
Two failed attempts at the same step: stop, write down why in the loop log, and change the approach, not the
effort.

## 2. Build, test first, in layer order

1. Contracts in the repo's contracts layer (`repos/<repo>/.../contracts`), then commit them.
2. For each rule: a failing test against the contract, run it red, write the rule in core, run it green.
3. Adapters, then surfaces (thin: they compose, never decide).
4. `./kit check` until green. Fix the finding, never the check. Specialists write files with Write/Edit and run
   tests with `./kit test --repo R` (the repo's declared test command; a headless cycle runs no node or npm).
5. The pack's example files (greeting) exist only to be copied: once real code of a kind exists, point
   `team/rules/<repo>.json` "exemplars" at it and delete the example. Keep "app" (how to start it, its URL) current.
6. A bet that needs a new output (an API beside the web app, a prototype, a design) gets its own repo:
   `./kit repo new NAME --kind code|prototype|design|doc`, then its rules in `team/rules/NAME.json`.

## 3. A large bet: lead the team

When the plan says team, you are the lead. You write and commit the contracts yourself, then:

```bash
./kit swarm plan B-... --part "api:repos/app/app/core/x,repos/app/app/adapters/x;usd=2" --part "ui:repos/app/app/surfaces/x;after=api;usd=2"
./kit swarm lead B-...    # waves, folder or worktrees, ports and databases, cost against today's budget
./kit swarm run B-...
```

Before you run it, check what `swarm lead` says: the order is right, nothing shared is owned twice, the stack's
setup works in a fresh worktree, tests use `$PORT` and `$KIT_DB`, and the cost fits. A part that fails stops
the team; read its reason, fix the plan or the contract, and run again.

## 4. Quality, then delivery

```bash
./kit commit -m "B-...: <what changed>"   # each repo after its check, then this folder; the reviewer judges committed code
./kit judge run B-... --kind code      # another agent reviews the diff
./kit bet advance B-...                # building → reviewed (needs kit check green and the code pass)
./kit judge run B-... --kind product   # another agent uses the product like the user
./kit bet advance B-...                # reviewed → judged
./kit deliver B-...                    # the owner tries it
```

**The play loop.** The product judge is a player who scores each dimension of "quality" from 1 to 10; it passes
only at the bar on every one. Below it, its notes are your next work, worst first: fix those, commit, and it plays
again (`./kit judge rounds B-...` shows the trend). Under `/lead` the lead runs the player; never score your own build.

Under `kit run` (unattended), the product round is not yours to start: once the bet is reviewed, `kit run` judges it
itself between cycles, in its own process (a cycle cannot record a verdict, and a round in your Bash call would die
at its timeout), one round per run; the agenda row says to log the cycle as quiet. The next cycle finds the verdict
and advances or reworks. In an open session with browser tools (`/loop /lead`), use them instead:
`./kit judge start B-... --kind product` prints the judge's prompt; give it word for word to a fresh subagent
(Agent tool) and wait.

A fail comes with file:line or the step that broke: `./kit bet rework B-... --note "<their words>"` and go
back to step 2. Never record a verdict yourself.

## 5. When the owner answers

- Accepted: `./kit bet advance B-...`, then close the outbox item.
- Rejected: their note becomes a new `Given … When … Then …` in the journey, then `./kit bet rework` with
  their words. The judge plays it next time.
