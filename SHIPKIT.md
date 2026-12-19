# shipkit: an autonomous software team in a folder

`seed/` is the project folder `shipkit.mjs` copies: a folder that already knows how to run an autonomous team with the owner as product owner.
The owner gives the idea and judges what is delivered; the team does research, architecture, UI, code, tests and
review. It needs Node 20+ for `./kit` and nothing else. The stack comes from a pack, or from the code a project
already has.

```bash
node shipkit.mjs ../tip-split --name tip-split --pack node      # new team folder + repos/app (packs: node, python; or none)
node shipkit.mjs ../crm --name crm --link ../crm-web --link ../crm-api   # a team for repos that already exist
node shipkit.mjs --adopt ../legacy-app                          # ../legacy-app-team, with the repo linked, unchanged
node shipkit.mjs --update ../tip-split                          # take kit fixes; your own changes are listed, not touched
```

Then open the project folder in Claude Code (the desktop Code tab or `claude` in a terminal) and run two loops,
as on the desk:

| Loop | Type | What it does |
|---|---|---|
| the team | `/loop /lead` | the lead starts two sessions and steers them: make (`/loop /cycle`, implements) and play (`/loop /play`, quality control: the product's hardest user scores every build by `product/quality.md`, and cannot see the code); work reaches you only at your quality bar |
| you | `/ask` | your communicator and assistant: "here is my idea…", "research X", "brainstorm Y with me", "brief me", "tell the team…", "R-… is good" or "R-… no: …" |

Without an open window, `./kit run --cycles 8` (or a cron entry) runs the same cycles headless; that is also
the way to get each cycle's exact cost in the ledger, since an interactive session cannot read its own bill. It
stops by itself after a quiet cycle, on a spent budget, or when an owner file has an uncommitted edit.

It follows [the agent folder pattern](../blog/linkedin/contents/ai-agent-folder-pattern/post.md): five parts, and four loops at their speeds.

| Part | Here |
|---|---|
| Constitution | `CLAUDE.md`, capped at 150 lines (113 now), a protected rules block, a friction ratchet |
| Skills | seven, each step a command; the code reviewer and the judge are the adversaries |
| Tools | `./kit` owns every number and every write; `team/tools/` grows the project's own, each with a test |
| Knowledge vault | `team/knowledge/`: five note types with templates, typed frontmatter, `[[links]]`, an index, rechecks |
| Learning loops | below |

| Loop | Cadence | Here |
|---|---|---|
| inner | every step | gates refuse: check red, floor lowered, no pass from the reviewer or the judge |
| outcome | every delivery | the owner accepts or rejects; a rejection becomes a lesson and an acceptance example |
| improve | weekly | grade bets at their check date; absorb lessons (a check, then a tool, then a skill step, prose last) |
| structure | monthly | recheck or delete stale notes, rebuild the index, remove one rule, skill or document, delete dead code |

Lessons are a queue, not an archive (`./kit lesson`, at most 20 open): one leaves only by naming the step it
changed and the commit that changed it, and the scorecard shows the absorption rate.

## A project at a glance

```
CLAUDE.md   the constitution          product/   yours: vision, users, non-goals; the team's journeys
kit         the team's command        team/      the team's work: bets, research, design, judge, knowledge,
                                                 tools, ledger, config, repos.json, rules/<repo>.json
repos/      what the team makes, one git repository each:                 (.kit/: the kit itself)
  app/        kind code: four layers, the stack's commands, checked, reviewed and judged
  proto/      kind prototype: clickable, served by ./kit serve, previewed to the owner
  design/     kind design: screens and the design system
  docs/       kind doc
```

The team folder is the process and the repos are the output. Each repo keeps its own history, so the team's
bets, verdicts and lessons never mix with the product's commits, and a repo can be shipped, shared or reviewed
like any other. One that already exists is linked, not moved: `repos/<name>` points at it and nothing inside it
changes. The team adds a repo when a bet needs one (`./kit repo new web --kind code`). Every gate works per repo:
`./kit check` runs each repo's rules and commands in that repo, `./kit commit` commits each repo after its own
check and then the team folder, `./kit floor B-...` and `./kit diff B-...` read every repo since the bet's bases,
and the judge starts every repo with an "app" and uses them together. Deny rules are anchored to the team folder
(`Edit(/.kit/**)`), so they protect the running kit and nothing else: a repo that develops a kit is not blocked.

## Passing tests is not the bar

Agent-written software can define its own tests, pass them, and still be unusable. So the product judge, an agent
that cannot read the code, starts from the owner's goal: it does the real job a first-time user comes to do,
from the vision and users only, then plays the journey's examples, then tries to break it (reload, back, phone,
bad input, offline). Its play-through is saved as a browser script with what the user must see. When the owner
accepts a delivery, that script joins `product/journeys/accepted/`, and `./kit replay` runs all of them, plus a
clean-load smoke test, against a fresh start of the app in every `./kit check`. What the owner accepted cannot
quietly break, and an app that loads broken never passes.

## The kit develops itself

The kit is a code repo of its own team folder (`shipkit-team/`, with `repos/shipkit` linked to this repository).
The team folder runs the last release (`.kit/`, `./kit`) with the kit's vision (`product/vision.md`, from the
owner's words) and checks (`npm test`: the kit's tests, then fresh projects per pack, adopt and update). The team
changes `repos/shipkit/seed/`, never the kit it runs under: a loop does not edit its own guardrails, and because
the guardrails live in the team folder, not in this repository, they cannot block the next version either. A new
version goes live only when the owner runs `node shipkit.mjs --update <team folder>`.

## How a feature reaches the owner

| Stage | Who | Gate (`./kit bet advance` refuses until it holds) |
|---|---|---|
| idea → researched | `/research` | scored: reach, impact, confidence, cost, each with its source; `team/research/<bet>.md` |
| → designed | `/design` | metric, kill line, check date; journey with Given/When/Then; `team/design/<bet>.md` with Journey changes, Architecture (contracts and layers) and UI (every state, on `team/design/system.md`) |
| → building | `/build` | work in progress under its limit; new screens previewed by the owner; spend over `askAboveUsd` approved |
| → reviewed | another agent | `kit check` green, `kit floor` held, the code reviewer's pass, the added scenarios are in the journey |
| → judged | another agent | the judge's pass, using the product like the user, blind to the code |
| → delivered | the owner | accepted in the outbox; a rejection goes back to building with the owner's words as a new scenario |
| → graded | `/improve` | at the check date: did the metric move; calibrates future confidence and cost |

Score = reach × impact × confidence ÷ (model cost + owner minutes × owner rate). The agenda builds the
highest score first and finishes the bet in progress before starting another.

Work is sized. An **S** bet (a fix, a small change) skips the research and design documents and, with no UI
change, the product judge; it keeps every check. Every bet names a **done-when** command that passes only when it
works, and the review gate runs it. A bet sent back to building three times goes to the top of the agenda as
stuck: redesign, split or drop it, never a fourth attempt at the same approach.

## What the owner is asked, and nothing else

`./kit outbox policy`: a delivered feature to try; the screens of a new journey; a product direction the
vision does not settle (with options and a recommendation); a spend above `askAboveUsd`; anything outside the
repo that cannot be undone. Architecture, stack, plans and code are recorded in `team/design/` and
`team/knowledge/decisions/`, never asked. `/ask brief me` leads with what is ready to try and the track record:
deliveries, accepted first try, reworks, cost per accepted feature, hit rate.

## Quality: code and output

- **Code.** A code repo has four layers in `team/rules/<repo>.json` (contracts ← core, pure ← adapters ← surfaces, thin);
  `kit check` enforces imports, purity, size, doc links, sourced knowledge notes and tested tools, then runs the
  stack's lint, types and tests, in the repo. Debt may only shrink. `kit floor B-...` fails a diff that skips or deletes a
  test, drops assertions, silences a linter, leaves a TODO or placeholder, or loosens a rule. A code reviewer that did not write the code
  reads the diff against the design, blind to the author's claims, and fails any changed scenario without a test.
- **Output.** A judge that cannot read the code uses the running product through the journey's scenarios.
  Verdicts count only from runs `kit judge run` started (a one-time token); nobody judges their own work. A
  pass without evidence under `team/judge/<bet>/` (the steps and what was seen, screenshots when it has a browser)
  does not open the gate.

### What keeps the gates honest, and what does not

A guard hook (`.kit/hooks/guard.mjs`) runs before every edit and shell command, headless or not: it writes each
call to `team/ledger/tools.jsonl` and refuses, failing closed, writes into `team/ledger/`, `team/bets/`, `.kit/`, the
config, `team/repos.json` and the owner's files. The loop commits through one door (`./kit commit`: check first, secrets refused),
and the reviewer judges committed code.

A verdict counts only from the run `kit judge run` started, for that bet and kind, and only for the code it saw:
a commit after the pass sends it back. The floor sees renamed and new untracked tests. Owner decisions in an open
session go through Claude's own permission prompt, so you approve them, not the loop; the loop cannot edit
`team/bets/`, `team/ledger/`, `.kit/` or the config, and a cycle cannot start another cycle or raise its budget. These are
guardrails with an audit trail, not a sandbox: an agent that can run arbitrary code as you can write any file.
For that, run the loop in a container or a separate user, and read the outbox log in `/ask brief me`.

## A large bet: the team lead

`kit swarm plan` splits a bet into parts that each own their paths and carry a cost estimate; `kit swarm lead`
shows the plan before anyone starts: waves from dependencies, each part in one repo (its paths are
`repos/<repo>/...`), the repo itself for a wave of one and git worktrees of that repo for parallel parts, dependencies linked and the pack's setup run per worktree, a port range and a
database name per worker, a lock for shared test resources (`kit lock`), and the cost against today's budget.
Parallel work is earned: until the last three deliveries were each accepted first try, the parts run one at a
time (one agent costs a few times a chat; a team many times that). `kit swarm run` builds wave by wave, accepts a part only if it changed nothing outside its paths, merges, checks
the whole, and the bet goes through review, judge and delivery as one.

## Existing projects and knowledge

`--adopt` makes a team folder beside the repo and links it: the stack's commands and source folders are
detected into `team/rules/<repo>.json`; nothing in the repo is written, moved or committed. The first cycles run
`/learn`: map the code into layers, baseline the debt (`./kit check --adopt --repo R`, once, the owner confirming),
write `team/knowledge/map.md`. Specs grow only where work
happens: a bet records the current behaviour of the flow it touches, then its change. Tickets, chats and email
are read through the session's connectors and distilled into typed notes (`./kit kb new source|domain|decision|area`),
each with its source and a `checked:` date. The code is the record, so the vault holds only what the code cannot say.

## It grows with the project

Seven skills ship (`ask`, `cycle`, `learn`, `research`, `design`, `build`, `improve`) under a cap of nine and
200 lines each, and a constitution capped at 150 lines (104 now). `/improve` turns a repeated mistake into, in
order: a check, an acceptance example, a tool (`team/tools/NAME` with its test, `./kit tool NAME`), a project skill
(`./kit skill new`, with the excuses that failed and the evidence that means done), and only then a sentence.

## What it takes from practitioners

Kept, in their smallest form: OpenSpec's specs that grow only where a change happens (journey changes);
agent-skills' guard against weakening tests (`kit floor`) and blind review; Anthropic's harness advice (a
checkable finish condition per feature, tests that may not be edited, budgets and turn caps, fresh context per
task); Lauren Tan's "trust before loops" and "fix it at the strongest layer" (earned parallelism, the
`/improve` order: make it impossible, then a check, then a tool, then a skill); Huntley's one item per loop and no
placeholders; Hashimoto's one rule per observed mistake. Left out: their CLIs, generic skill libraries,
per-vendor copies, and reviews at every phase.

## Cost

Every agent the kit starts (cycle, reviewer, judge, worker) runs through one runner with a budget and writes its
real cost, from the agent's own report, to `team/ledger/cost.jsonl` against the bet and stage. A cycle stops at
`budget.perCycleUsd`, the day at `budget.perDayUsd`, and a bet past `killCostMultiple` × its estimate goes to the
top of the agenda.

## Tests

```bash
npm test     # 49 tests: gates, sizes, judge tokens, the team in real git worktrees, the floor per repo, guards, fresh team folders
```

## Pilot (2026-12-19)

A Node project, "Tip Split", from a five-line vision to a delivered feature in four unattended cycles, $2.21:
research and score ($0.16), journey with five scenarios plus design, design system and an HTML preview, the build
(contract, rule with tests, surface), the code review, two failed judge runs fixed, then delivery to the owner.
Fixed in the kit from what it showed: the team owns how the app starts (the repo's rules, "app"); the agenda no
longer offers to re-deliver what waits on the owner; pack examples are retired once real code exists.

## Not yet

- Run from Claude, the judge is a fresh subagent with the session's browser (`./kit judge start`); headless,
  it drives the machine's Chrome through `./kit browse` (no dependencies). The in-session path is weaker: the
  session that built the work can see the run id, so the brief shows which way each verdict came.
- The first estimate was low ($1 estimated, $1.89 spent); calibration needs five graded bets before it acts.
