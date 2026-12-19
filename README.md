# shipkit

**A software studio in a folder.** You are the client: you bring the idea and the vision. A team of Claude agents
interviews you, researches your users and rivals, proposes how to build it, and then runs on its own. It brings you
finished work and only the few decisions that are yours.

```bash
git clone https://github.com/minhlucvan/shipkit && cd shipkit
node shipkit.mjs ../pipes --name pipes --pack node
```

Open `../pipes` in [Claude Code](https://claude.com/claude-code), then:

```
/ask interview me        # about 15 minutes: your idea, your users, what success looks like
/loop /lead              # in a second session: the team starts, and keeps going
```

---

## The approach

AI coding loops are good at volume: thousands of lines, green tests, and software nobody wants to use. A test written
by the agent that wrote the code passes by construction. What is missing is what a good studio does *around* the
code. shipkit is built on four ideas, each enforced by the kit rather than hoped for:

1. **You are the client, not the manager.** You give the idea, pick between finished options, and say whether the
   result is good. You are never asked about frameworks, files, tests or task order.
2. **The team knows the product better than you do.** You hold the vision. The team holds everything else: a note
   for every kind of user, every rival and every rule of the domain, each with its evidence. Research is not done
   until those notes exist.
3. **Work is judged by someone who did not do it.** A checker plays every build in a real browser as your hardest
   user. It cannot see the code. Nothing reaches you until every dimension scores at your bar (say 9 out of 10).
4. **Every rule is a check.** Gates in `./kit` refuse to move work forward. Every number (spend, scores, how long you
   waited) comes from a ledger. Budgets wind the team down before it overspends.

## The protocol

### 1. Kickoff, once per project

Like a studio engagement: understand the client, research, propose once, then deliver.

```mermaid
flowchart LR
  I["Interview<br/>you, ~15 min"] --> R["Research<br/>users · rivals · domain"]
  R --> D["Directions<br/>2–3, with images<br/>or a prototype"]
  R --> A["Architecture<br/>stack · repos · risks"]
  R --> T["The team<br/>specialists · workflow"]
  D & A & T --> P["One proposal<br/>+ milestone 1 and its cost"]
  P --> S{"You sign off"}
  S -->|go with A| Run["The team runs<br/>on its own"]
  S -->|change: …| P
```

| Phase | What it leaves | Who |
|---|---|---|
| Interview | `product/brief.md`, in your words. "I don't know" becomes a question for the research | you and `/ask` |
| Research | `team/research/kickoff.md`, plus user, rival, domain and source notes in the knowledge base | make, with an analyst |
| Directions | 2–3 directions that differ in kind, each with images or a clickable prototype, and the team's pick | make, with a designer |
| Architecture | the stack (each choice against an alternative), repos, structure, data, risks | make, with an architect |
| The team | `team/operating-model.md`: the specialists *this* product needs, the sessions, the workflow | the lead |
| Proposal | one review pack: directions, the pick, how it is built, the team, **milestone 1: what you get, when, and its cost** | the lead |

Nothing is built before you sign off. `./kit kickoff` shows where the project is.

### 2. Delivery: every ticket, every time

After the sign-off, milestone 1 becomes tickets. Each one passes gates that `./kit bet advance` enforces:

| Stage | Gate to move on |
|---|---|
| idea → researched | scored (reach × impact × confidence ÷ cost) with evidence; for a large idea, you said it is worth exploring |
| → designed | a journey with acceptance examples, every UI state, a metric, a kill line and a check date; for new screens, you picked a direction |
| → building | under the work-in-progress limit; spend over your limit approved by you |
| → reviewed | `./kit check` green, no test skipped or weakened, a reviewer who did not write it passed the diff |
| → judged | the checker played it at your bar, on every dimension, on this exact build |
| → delivered | you tried it and said "good", or "no: …" and it goes back with your words |
| → graded | at its check date: did the metric move? A miss asks you keep, change or drop |

- **Evidence caps confidence.** An opinion (yours too) scores at most 0.3; a measured problem 0.85; a proven one 1.0.
- **A "no" is a test.** Your words become an acceptance example, replayed on every build from then on.
- **Stuck means change.** A ticket sent back three times, or three play rounds without the weakest score rising,
  forces a new approach, a split or a drop. The team never tries the same thing a fourth time.
- **The team proposes too.** Once a week, at most three ideas it found itself, each with evidence.

### 3. What you decide, and nothing else

| You decide | The team decides |
|---|---|
| the kickoff proposal: which direction, milestone 1, its cost | the stack, architecture and file layout |
| whether a large idea is worth exploring | the research behind every choice |
| which direction, from 2–3 options side by side | how to split, sequence and test the work |
| whether a delivered feature is good | which specialists to bring in |
| which of the team's own ideas to explore | fixing what the checker found |
| spend over your limit, and anything that can't be undone | everything else, with the reason written down |

Every question arrives as a one-page **review pack**: the ask, the evidence with links, options side by side, the
team's pick and the cost. You answer in a sentence: *"B, with A's colours"*, *"no: the buttons are too small on my
phone"*. You get a notification, and **the portal** (`./kit portal`) shows everything on one page.

## The loops

```mermaid
flowchart LR
  you([You]) <-->|ideas, answers, feedback| ask["/ask<br/>your assistant"]
  ask <--> lead["/lead<br/>runs the team"]
  lead -->|steers, restarts| make["make · /loop /cycle<br/>research · design · build"]
  lead -->|steers, restarts| play["play · /loop /play<br/>plays every build,<br/>can't see the code"]
  make -- new build --> play
  play -- findings, worst first --> make
  lead -- review packs, deliveries --> you
```

| Loop | Each tick | Never |
|---|---|---|
| **`/ask`** (yours) | answers from the project's ledgers and knowledge base, interviews you, researches and brainstorms with you, carries your words to the team | does the team's work |
| **lead** | runs the kickoff, designs the team, starts make and play, steers each in one line, restarts one that goes quiet, keeps the portal current | builds or scores |
| **make** | takes the top row of `./kit agenda` (research, design, build, fix), bringing in specialists for their stage | scores its own work |
| **play** | plays each new build as the hardest user, scores it against your bar, hands make the findings worst first | sees the code or edits anything |

The loops share no memory, only files: `./kit agenda` picks each loop's next job and says why, the ledgers in
`team/ledger/` record every tick, cost and verdict, and `./kit wait` wakes a loop the moment another one logs.
In the desktop app each loop is its own session; in a terminal they run as subagents, and `./kit run --cycles N`
runs make headless.

**The team learns.** Each verdict becomes a lesson; a mistake made twice becomes a check, a test or a tool. Weekly,
it grades shipped work against its metric and calibrates its estimates. Monthly, it rechecks stale knowledge and
deletes one rule that no longer earns its place. The kit caps itself (nine skills, 200 lines a skill, 150 lines of
constitution), so it cannot grow without bound.

## Inside a project

```
pipes/
  CLAUDE.md          the constitution: roles, rules, who decides what
  kit, .kit/         the command line; every number and protected write goes through it
  .claude/           nine skills (ask, lead, cycle, play, research, design, build, learn, improve) and the specialists
  product/           yours: brief, vision, users, non-goals; how quality is judged; accepted journeys
  team/              the team's: tickets, research, designs, review packs, knowledge base, tools, ledgers
  repos/pipes/       what the team makes, each repo with its own git history
```

A guard hook sits in front of every tool call: it logs it, keeps agents out of your files, the ledgers and your
`.env`, and holds the checker to its role. Paid APIs are used only through tools you grant keys and a spend cap.

## Learn more

1. **[Getting started](docs/getting-started.md)**: install, the interview, the kickoff, your first delivery.
2. **[Working with your team](docs/working-with-the-team.md)**: `/ask`, review packs, steering, budgets.
3. **[How it works](docs/how-it-works.md)**: the kickoff, the gates, quality, evidence, the guardrails.
4. **[Existing projects](docs/existing-projects.md)**: adopt a repository you already have.
5. **[Configuration](docs/configuration.md)**: budgets, models, the quality bar, paid tools and keys.
6. **[Troubleshooting](docs/troubleshooting.md)**: when a loop stalls, stops, or asks for something odd.

## Requirements

- [Node.js](https://nodejs.org) 20 or newer (22 for the headless browser `./kit browse`, which also needs Chrome).
- [Claude Code](https://claude.com/claude-code): the desktop app's Code tab, Cowork, or `claude` in a terminal.
- git. Nothing else: the kit has zero dependencies.

Costs are your Claude usage. In the pilots, a small web feature cost about $2; a game with generated art and
several play rounds spent $40 in its first day. Set a daily budget: the team winds down at 80% and stops at 100%.

## Status

shipkit is young (2.x) and changes quickly; see the [changelog](CHANGELOG.md). It improves itself: the kit has its
own team folder that watches real projects, runs experiments on kit changes and proposes improvements
([contributing](CONTRIBUTING.md)).

Known limits:
- The guardrails are hooks and permissions with an audit trail, not a sandbox. Agents run code as you. For
  untrusted work, run the team in a container or as a separate user.
- The checker is an agent too: its scores are evidence, not truth. Your verdict on a delivery is the one that counts.
- Open sessions are priced from their transcripts with the prices in your config; keep them current.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md): a change is done when `npm test` is
green, the kit stays dependency-free, and it fits under its own caps.

## License

[MIT](LICENSE)
