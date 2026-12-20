# Working with your team

You are the client of a small agency. This guide covers everything you can say to it, what it brings you, and how
to steer it without managing it.

## One contact: `/ask`

Everything goes through `/ask`. Keep it in its own session, separate from `/loop /lead`. It answers from the
project's own files and ledgers, always with the source. It never guesses a number, and it never does the team's
work.

| You want to | Say |
|---|---|
| start a project | `/ask kickoff` |
| give an idea or a change | `/ask here is my idea: …`, `/ask note this: …` |
| report something broken | `/ask this is broken: on my phone the menu covers the board` |
| know where things stand | `/ask brief me`, `/ask what's waiting for me?`, `/ask what did it cost this week?` |
| think something through | `/ask research …`, `/ask brainstorm with me: …`, `/ask compare these two approaches` |
| answer a request | `/ask B`, `/ask it's good`, `/ask no: <what is wrong>` (no request numbers: `/ask` knows which one you mean) |
| steer the team | `/ask tell the team to make the art warmer`, `/ask tell the checker to be harsher on load time` |

Research and brainstorming stay with you until you say otherwise. On your yes, `/ask` keeps the result as a sourced
note in `product/notes/` and sends the idea to the team.

## What the team brings you

Every request arrives in the same shape, a **review pack**: one page with the ask first, then the problem, the
evidence with links, two or three options side by side, the team's recommendation and why, and the cost. Open it
in the portal, or ask `/ask show me the proposal`.

| Request | When | Good answers |
|---|---|---|
| **Kickoff** | once, after your interview and the team's research | "go with A", "B, but milestone 1 is phones only", "change: no level designer, I'll write the levels" |
| **Worth exploring?** | a large idea, after research | "yes", "no", "yes, but only for phones" |
| **Which direction?** | a large idea or new screens, before design settles | "B", "B with A's look", "none: all three feel corporate" |
| **Ready to try** | a feature reached your quality bar | "good", "no: …" in your own words |
| **Opportunities** | weekly, ideas the team found itself | "explore 1 and 3", "not now", "more like 2" |
| **After launch** | only when a feature missed its goal | "keep", "change", "drop" |
| **Spend / outside** | over your spend limit, or anything irreversible (a release, payments, real users) | "go", "no" |

The team keeps working on everything that does not depend on your answer. A request you leave alone blocks only the
work that needs it.

### Saying no well

A rejection is the most valuable thing you give the team. Be concrete about what you saw, not about the fix:

- ✗ "make it better"
- ✓ "I tapped the wrong tile three times on level 2. They are too small, and nothing shows which one I touched."

Your words are added to the product's acceptance tests, so the same problem cannot quietly come back.

## The portal

```bash
./kit portal && open .kit/state/portal/index.html
```

It shows what waits for you (each request opens as its pack), what each loop last did, every ticket with its stage,
evidence and latest scores (below your bar in orange), your recent decisions, and results after launch. It is
rebuilt on every loop tick, so reload the page to see the latest.

## Notifications

When something new waits for you (a delivery to try, screens to look at, a call to make) or the team stops (its
budget is spent, a file of yours has an uncommitted edit, or a run failed, e.g. the provider is out of credit),
macOS shows one notification, once per thing. It rings when a cycle ends, once for everything filed in it ("2
things wait for you: 1 to try (…), 1 to decide (…)"); a stop rings at once. A macOS
notification cannot carry a link, so it names a page in `.kit/state/portal/` (`bell-<what>.html`, one per
notification): open it and the portal opens at that thing. The lead also pushes it to your phone if Claude's notifications are on. Turn the desktop one off with `"notify": { "desktop": false }` in
`team/config.json`.

## Your files

`product/` is yours. The team reads it and never edits `vision.md`, `users.md` or `non-goals.md`.

| File | What it holds |
|---|---|
| `product/brief.md` | your interview: the idea, users, success, constraints, taste, what you decide |
| `product/vision.md` | the problem, what you are building, what good looks like |
| `product/users.md` | who it is for, in your words |
| `product/non-goals.md` | what it must never become. The team never proposes past this line |
| `product/quality.md` | how this product is judged: the hardest user, the method, the dimensions. The team writes it, you can sharpen it |
| `product/taste/` | the look you picked, which the checker compares against |
| `product/journeys/` | what users do, as examples. `accepted/` holds the ones you accepted, replayed on every check |

Edit them any time and commit the change. The team stops at an uncommitted edit to your files, so it never builds on
a half-finished thought.

## Budgets and spend

```
/ask what did it cost?            # by stage, bet, role or day, from the ledger
```

- `team/config.json` → `budget.perDayUsd`: the team winds down at 80% and pauses at 100%.
- `askAboveUsd`: any single piece of work estimated above this comes to you first.
- Paid services (image generation, a second-opinion model) get their own capped grant. See
  [configuration](configuration.md#paid-tools-and-keys).

## Raising the bar

`quality.bar` in `team/config.json` is the score every dimension must reach before you see the work. 8 means a good
release, 9 means as good as the best in its class, and 10 means the reference itself. A higher bar means more play
rounds and more spend, and products you are happier with. The game pilot runs at 9.

## What you never need to do

- Read code, plans or logs.
- Answer questions about frameworks, files, tests or task order.
- Restart loops. The lead does it.
- Merge kit updates. When you run `node shipkit.mjs --update <folder>`, the kit's skills are replaced, and the team
  keeps its own rules in `team/skills/`.
