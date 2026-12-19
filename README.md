# shipkit

**A software studio in a folder.** You are the client: you bring the idea and the vision. A team of Claude agents
interviews you, researches your users and rivals, proposes how to build it, and then runs on its own. It brings you
finished work and only the few decisions that are yours.

<p align="center"><img src="docs/images/how-it-works.svg" alt="How shipkit works: an interview, research and one proposal you sign off; then a maker and a checker loop until the work reaches your bar; you only answer a few big questions" width="900"></p>

## Try it

```bash
git clone https://github.com/minhlucvan/shipkit && cd shipkit
node shipkit.mjs ../pipes --name pipes --pack node
```

Then open the `../pipes` folder in [Claude Code](https://claude.com/claude-code) and use two sessions (two chats in
the same folder):

**1. Your chat with the team.** Start the interview here, and come back to this chat whenever you want to talk to
the team:

```
/ask interview me
```

**2. The team's own session.** Open a second session in the same folder and start the team in it. It keeps running
on its own, so leave it open:

```
/loop /lead
```

Why two? The team's session is busy working around the clock. Your chat stays free for questions, answers and
feedback, without interrupting it.

## How it works

Think of hiring a small software studio. You meet them once to explain your idea. They study your market, come back
with a proposal, and after you say yes, they build it without needing you every day. Before they show you anything,
their own tester tries it and sends it back until it is genuinely good. shipkit is that studio, made of AI agents.

### The roles

| Role | Like… | What they do | What they never do |
|---|---|---|---|
| **You** | the client | share the idea and the vision; pick a direction; try the result and say if it is good | manage the work, or answer technical questions |
| **Your assistant** (`/ask`) | your account manager | interviews you, answers any question about the project, helps you research and brainstorm, passes your words to the team | does the team's work |
| **Team lead** (`/lead`) | the studio's project lead | runs the start, chooses the specialists, keeps the maker and checker going, tells you when something needs you | builds or tests |
| **Maker** | the developers and designers | researches, designs and builds, with specialists for each job (an art director, an architect…) | grades its own work |
| **Checker** | an independent tester | uses every new version like your toughest user and scores it out of 10 | sees the code, or changes anything |

### The way of working

1. **Getting started, once.** Your assistant interviews you (about 15 minutes; "I don't know" is a fine answer).
   The team researches your users, competitors and what already exists, then brings **one proposal**: two or three
   directions with pictures or a prototype, the plan, the team, and the first milestone with what it will cost.
   You answer in a sentence ("go with A"). Nothing is built before that.
2. **The team works on its own.** The maker builds a piece of work; the checker uses it and lists what is wrong,
   worst first; the maker fixes it; again, until every score reaches your bar (say 9 out of 10). The lead keeps
   both going day and night, within your daily budget.
3. **You try the result.** It arrives as "Ready to try". Say "good", or "no" and what is wrong in your own words;
   your words become a test the product must pass from then on.
4. **You are asked only the big questions:** which direction, whether a big idea is worth exploring, whether a
   result is good, spending over your limit, and anything that can't be undone. Each comes as one page with the
   options side by side and the team's pick. You get a notification, and one web page (the portal) shows
   everything: what waits for you, what the team is doing, what it has spent.

### Why you can trust it

- **The team knows the product better than you need to.** It keeps notes on every kind of user, every competitor
  and every rule of your domain, each with its evidence. Ask your assistant anything; it answers from them.
- **Work is judged by someone who did not do it.** The checker cannot see the code, so it judges only what your
  users would see.
- **Rules are enforced, not hoped for.** The kit refuses to move work forward until each check passes, keeps every
  number (spend, scores, waiting time) in a ledger, and winds down before your budget runs out.
- **It learns.** A mistake made twice becomes an automatic check. Every week it compares results with its
  predictions; every month it removes a rule that no longer earns its place.

## Under the hood

For the technically curious. Each piece of work is a ticket that `./kit bet advance` moves only when its gate passes:

| Stage | Gate to move on |
|---|---|
| idea → researched | scored (reach × impact × confidence ÷ cost) with evidence; for a large idea, you said it is worth exploring |
| → designed | a journey with acceptance examples, every UI state, a metric, a kill line and a check date; for new screens, you picked a direction |
| → building | the kickoff is signed off; under the work-in-progress limit; spend over your limit approved by you |
| → reviewed | `./kit check` green, no test skipped or weakened, a reviewer who did not write it passed the diff |
| → judged | the checker played it at your bar, on every dimension, on this exact build |
| → delivered | you tried it and said "good", or "no: …" and it goes back with your words |
| → graded | at its check date: did the metric move? A miss asks you keep, change or drop |

- **Evidence caps confidence:** an opinion (yours too) scores at most 0.3, a measured problem 0.85, a proven one 1.0.
- **Stuck means change:** a ticket sent back three times, or three play rounds without the weakest score rising,
  forces a new approach, a split or a drop.
- **The loops share only files.** `./kit agenda` picks each loop's next job and says why; ledgers in `team/ledger/`
  record every tick, cost and verdict; `./kit wait` wakes a loop when another logs. In the desktop app each loop is
  its own session; in a terminal they run as subagents; `./kit run --cycles N` runs make headless.
- **Slim by rule:** nine skills, 200 lines a skill, 150 lines of constitution, checked by the kit.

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
