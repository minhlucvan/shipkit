# shipkit

**An autonomous product team in a folder.** You bring the idea and the taste. A team of Claude agents researches it,
proposes directions, builds it, plays it like your hardest user, and brings you only finished work and the few
decisions that are yours.

```bash
git clone https://github.com/minhlucvan/shipkit && cd shipkit
node shipkit.mjs ../pipes --name pipes --pack node
```

Then open `../pipes` in [Claude Code](https://claude.com/claude-code) and type:

```
/ask interview me
/loop /lead
```

`/ask` interviews you for about fifteen minutes about your idea. The team then researches, comes back with one
proposal (directions, architecture, the team, milestone 1 and its cost), and once you sign it off, runs on its own.

---

## Why

AI coding loops are good at producing volume: thousands of lines, green tests, and software nobody can use.
Tests written by the same agent that wrote the code pass by construction. What is missing is not more code but
the things a good product team does around the code: checking the problem is real, offering real options,
playing the product as a demanding user, and refusing to ship until it is good.

shipkit puts that team in a folder, with rules the kit enforces rather than hopes for:

- **The work is judged by someone who did not do it.** A checker plays every build in a real browser, as the
  product's hardest user, and cannot see the code. Each round scores the product against your bar (say 9 out of 10)
  on dimensions written for *this* product: feel, look, clarity, delight, robustness, and so on.
- **You are the client, not the manager.** You are never asked about frameworks, file layout or tests. You get
  four kinds of question, each as a one-page review pack with options side by side and the team's pick.
- **Every number comes from a ledger.** Spend per day, per role and per feature, play scores per round, how long
  you were waited on. Budgets wind the team down before it overspends.
- **Nothing to install.** Node 20 and Claude Code. The kit itself has zero dependencies.

## How it works

```mermaid
flowchart LR
  you([You]) <-->|ideas, decisions, feedback| ask["/ask<br/>your assistant"]
  ask <--> lead["/lead<br/>runs the team"]
  lead --> make["make<br/>research · design · build"]
  lead --> play["play<br/>plays every build,<br/>scores it, can't see code"]
  make -- new build --> play
  play -- findings, worst first --> make
  lead -- "review packs, deliveries" --> you
```

| Who | Does | Never |
|---|---|---|
| **You** | give ideas, pick between finished options, try deliveries, say what is wrong | manage the work |
| **`/ask`** | your one contact: answers from the project's numbers, researches and brainstorms with you, carries your words to the team | does the team's work |
| **The lead** | designs how *this* project is run (its specialists, sessions and workflow), starts and steers the other loops | builds or scores |
| **Make** | researches, designs and builds, bringing in specialists (an art director, a level designer, an API architect…) for their stage | scores its own work |
| **Play** | plays each new build as the hardest user and scores it against your bar | sees the code or edits anything |

Every project starts the way a good software studio starts an engagement:

```
interview → research → directions + architecture → the team and how it works → one proposal → sign-off → delivery
 └ you, 15 min                                                                   └ you: go with A?
```

You bring the idea and the vision. The team holds everything else: it researches your users, rivals and domain into
a knowledge base, so it knows the product in more detail than you need to, and `/ask` answers your questions from it.
After the sign-off, each piece of work moves through stages, and `./kit` refuses to move it until each gate passes:

```
idea → discovery → concepts → build → play rounds → delivery → after launch
        └ you: worth it?  └ you: which one?     └ you: is it good?  └ you: only if it missed
```

## What you are asked, and what you are not

| You decide | The team decides |
|---|---|
| the kickoff proposal, once: which direction, milestone 1, its cost | the stack, architecture and file layout |
| whether a large idea is worth exploring | the users, rivals and domain research behind every choice |
| which direction, from 2–3 options with images or prototypes | how to split, sequence and test the work |
| whether a delivered feature is good enough | which specialists to bring in |
| which of the team's own proposals to explore (at most 3 a week) | fixing what the checker found |
| spending over your limit, and anything that can't be undone | everything else, with the reason written down |

You answer in a sentence: *"B, with A's colours"*, *"no: the buttons are too small on my phone"*. Your words become
the next acceptance test. When something needs you, you get a notification, and **the portal** (`./kit portal`) shows
everything on one page: what waits for you, every ticket and its scores, spend against budget.

## Get started

1. **[Getting started](docs/getting-started.md)**: install, create a project, give your idea, see your first delivery.
2. **[Working with your team](docs/working-with-the-team.md)**: talking to `/ask`, review packs, steering, budgets.
3. **[How it works](docs/how-it-works.md)**: the loops, the gates, quality, evidence, the guardrails.
4. **[Existing projects](docs/existing-projects.md)**: adopt a repository you already have.
5. **[Configuration](docs/configuration.md)**: budgets, models, the quality bar, paid tools and keys.
6. **[Troubleshooting](docs/troubleshooting.md)**: when a loop stalls, stops, or asks for something odd.

## Requirements

- [Node.js](https://nodejs.org) 20 or newer (22 for the headless browser `./kit browse`, which also needs Chrome).
- [Claude Code](https://claude.com/claude-code): the desktop app's Code tab, Cowork, or `claude` in a terminal.
  The loops start each other as separate sessions in the desktop app; in a terminal they run as subagents.
- git.

Costs are your Claude usage. In the pilots, a small web feature cost about $2; a game with generated art and
several play rounds spent $40 in its first day. Set a daily budget and the team winds down at 80% of it and stops at 100%.

## Status

shipkit is young (2.x) and changes quickly; see the [changelog](CHANGELOG.md). Its author uses it on real projects, and it
improves itself: the kit has its own team folder that watches real projects, runs experiments on kit
changes, and proposes improvements ([contributing](CONTRIBUTING.md)).

Known limits:
- The guardrails are hooks and permissions with an audit trail, not a sandbox. Agents run code as you. For
  untrusted work, run the team in a container or as a separate user.
- The checker is an agent too: its scores are evidence, not truth. Your verdict on a delivery is the one that counts.
- Pricing of open sessions is computed from transcripts with the prices in your config; keep them current.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md): a change is done when `npm test` is
green, the kit stays dependency-free, and it fits under its own caps.

## License

[MIT](LICENSE)
