# How it works

What the team does between your check-ins, and why you can trust the result.


![How shipkit works](images/how-it-works.svg)

## The pieces

A project is a **team folder**, the process, plus **repos**, the product:

```
CLAUDE.md          the constitution (capped at 150 lines): roles, rules, who decides what
kit, .kit/         the command line and the kit itself; every number and every protected write goes through it
.claude/skills/    nine skills: ask, lead, cycle, play, research, design, build, learn, improve
.claude/agents/    the project's specialists, created by the lead
product/           the owner's: vision, users, non-goals, quality gate, taste, journeys
team/              the team's: bets (tickets), research, design, packs, judge notes, knowledge, tools, ledgers
repos/<name>/      what the team makes, one git repository each: code, prototype, design or doc
```

Each repo keeps its own history, so the product's commits never mix with the team's bookkeeping. An existing
repository is linked, not moved.

## The loops

| Loop | Runs | Each tick |
|---|---|---|
| **lead** (`/loop /lead`) | always | reads both loops and the ledgers, steers each in one line, restarts one that went quiet, keeps the portal current, tells you what is new |
| **make** (`/loop /cycle`) | its own session | works `./kit agenda` top-down: research, design, build, fix, bringing in specialists as subagents |
| **play** (`/loop /play`) | its own session | plays every new build as the hardest user, scores it, hands make the findings worst first |

Between ticks the loops sleep on `./kit wait`, which wakes them the moment another loop logs a tick or you write.
In the desktop app they are separate sessions. Elsewhere the lead runs them as subagents, and `./kit run --cycles N`
runs make headless.

**The agenda picks the work.** `./kit agenda` lists what to do next, in order, with the reason and the command for
each row: health first (budget, a red check), then your feedback, then the work in progress, then new work, then
the weekly and monthly passes. A loop that skips a row writes down why.

## The kickoff

Every project starts like a studio engagement, and `./kit kickoff` tracks it. Nothing reaches building before the
owner signs off (`./kit bet advance` refuses):

| Phase | Leaves | Done when |
|---|---|---|
| interview | `product/brief.md`, in the owner's words (`/ask interview me`) | every section answered, or marked as an open question |
| research | `team/research/kickoff.md` and the knowledge base | users, rivals, what to build on, risks, the open questions answered, and at least 2 user, 3 rival, 1 domain and 5 source notes in the vault |
| directions | `team/design/directions.md` | two or three directions that differ in kind, with images or a prototype, and the team's pick |
| architecture | `team/design/architecture.md` | stack, repos, structure, data and services, risks; big choices as decision notes |
| team | `team/operating-model.md` | the specialists (`./kit agent new`), sessions, workflow, what the owner is asked |
| proposal | `team/packs/kickoff.md` | a review pack with milestone 1: what the owner gets, when, and its cost |

**The team knows the product better than the owner.** The owner brings the idea and the vision. The team keeps
everything else in the vault (`team/knowledge/`): a note per kind of user, per rival, per domain rule and per
source, each linked to its evidence and rechecked monthly. `/ask` answers the owner's product questions from it.

**The operating model.** The lead writes it for this project, not a generic one. A game is not run like an API.
After the sign-off, the lead adapts it as the work teaches it, and logs why.

## A ticket's life

Every piece of work is a **bet**: a card with a problem, a score, and a gate at every stage that `./kit bet advance`
enforces.

| Stage | Gate |
|---|---|
| idea → researched | scored (reach × impact × confidence ÷ cost), each number with its source and an **evidence** rating; `team/research/<bet>.md` |
| → designed | for a large bet, you said it is worth exploring; for a large bet or new screens, you picked a direction from a review pack; a metric, a kill line, a check date, journey examples (Given/When/Then), an architecture, a UI with every state |
| → building | under the work-in-progress limit; spend over `askAboveUsd` approved by you |
| → reviewed | `./kit check` green, `./kit floor` held, a code reviewer's pass on the diff, the bet's done-when command passes |
| → judged | the checker's pass at your bar on every dimension, with evidence, on this exact build |
| → delivered | you accepted it. A "no" sends it back to building with your words as a new acceptance example |
| → graded | at the check date: did the metric move? A miss asks you keep, change or drop |

Work is sized. A small fix (**S**) skips research and design documents but keeps every check. A bet sent back three
times is marked stuck: the team must change approach, split it or drop it, never try the same thing a fourth time.

### Evidence

A bet's confidence is capped by how strong its evidence is, so one person's enthusiasm, yours included, cannot
outrank a measured problem:

| Evidence | Means | Confidence at most |
|---|---|---|
| opinion | one person said it | 0.3 |
| repeated | several users, unprompted | 0.5 |
| observed | users seen struggling, here or in rivals | 0.7 |
| measured | a number shows it | 0.85 |
| proven | a test showed the change moved the number | 1.0 |

### The team's own ideas

Once a week the agenda asks for an **opportunities pack**: up to three ideas that fit your vision, found in gaps
between the vision and the product, the checker's findings, users' words, rivals and new capabilities. Each comes
with evidence. Ideas you pass on come back only with new evidence.

## Quality: two gates, kept by others

**The code** must pass `./kit check`: each repo's layers (contracts ← core ← adapters ← surfaces), purity, file
sizes, links, and the stack's own lint, types and tests. It must also pass `./kit floor`, which fails a change that
skips or deletes a test, weakens an assertion, silences a linter or loosens a rule. A reviewer that did not write
the code reads the diff against the design.

**The product** is played. `product/quality.md` says how *this* product is judged: who its hardest user is, how they
test it, and four to eight dimensions, each with what a 10 looks like. The checker plays each build in a real
browser through that method (every device, first run and return, wrong input, offline) and scores each dimension.
Rules that keep the rounds honest:

- The checker cannot read `repos/`, the designs or git. A guard hook refuses it, and the refusal is logged.
- A round scores one build. If the build changes mid-round the round is void. A round cut off by the budget resumes.
- A pass needs evidence: notes and screenshots under `team/judge/<bet>/`.
- Three rounds without the weakest score rising is "stuck", and the lead makes the team change approach.
- When you accept a delivery, its play-through joins `product/journeys/accepted/` and is replayed on every check,
  so what you accepted cannot quietly break.

## Learning

| Loop | When | What changes |
|---|---|---|
| inner | every step | gates refuse: red check, lowered floor, no reviewer or checker pass |
| outcome | every delivery | your verdict becomes a lesson and an acceptance example |
| weekly | `/improve` | grade bets at their check date, calibrate confidence and cost, absorb lessons |
| monthly | `/improve` | recheck stale knowledge, remove one rule, skill or document that no longer earns its place |

A repeated mistake becomes, in order of preference, a check, an acceptance example, a tool (`team/tools/`, each
with a test), a project rule (`team/skills/<skill>.md`), and only last a sentence. The folder has caps (nine
skills, 200 lines a skill, 150 lines of constitution), so it cannot grow without bound.

## Guardrails

- **A guard hook** runs before every tool call. It logs the call to `team/ledger/tools.jsonl` and refuses writes to
  the ledgers, the tickets, the kit, the config and your files. It refuses any access to `.env`, and it holds the
  checker to its role.
- **Secrets** live in the team folder's `.env`, which no agent reads. A paid API is used only through a team tool
  that you granted specific keys and a spend cap.
- **Decisions are yours.** No agent can approve, deny or answer a request. From chat, only your own words count:
  `/ask` records them with your exact quote.
- **Spend** is counted from every session's transcript, priced per model, and tagged with the role and the bet.
- These are guardrails with an audit trail, not a sandbox. The agents run code as you. For untrusted work, run the
  team in a container or as a separate user.

## Commands

`./kit help` lists them all. The ones you might type yourself:

```bash
./kit portal            # the owner's page
./kit brief             # deliveries to try, track record, spend
./kit agenda            # what the team will do next, and why
./kit cost --by role    # spend by stage | bet | role | model | day
./kit outbox list       # what waits for you
./kit loop status       # each loop's last tick
./kit check             # is the code healthy
./kit models            # which model each role runs on
```
