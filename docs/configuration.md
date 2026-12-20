# Configuration

Everything you can set lives in `team/config.json` in the team folder. It is your file: the team cannot edit it,
and it stops working when the file has an uncommitted change, so commit each edit (`git commit -am "owner: …"`).
Keys you leave out take the defaults below.

## Budget

```json
"budget": { "perDayUsd": 20, "perCycleUsd": 2, "windDownPct": 0.8 },
"askAboveUsd": 30,
"killCostMultiple": 2
```

| Key | Default | Meaning |
|---|---|---|
| `budget.perDayUsd` | 20 | the day's spend across every session. At 100% the loops pause until the next day or a higher budget |
| `budget.windDownPct` | 0.8 | past this share of the day, the loops finish what is in hand and start nothing new |
| `budget.perCycleUsd` | 2 | the most one headless cycle (`./kit run`) may spend |
| `askAboveUsd` | 30 | a piece of work estimated above this needs your go-ahead |
| `killCostMultiple` | 2 | a piece of work that spends this many times its estimate goes to the top of the agenda to cut or drop |

Spend comes from every open session's transcript, priced with `prices` (USD per million tokens: input, output, cache
read, and optionally cache write; without it, writes cost Claude's 1.25x or 2x input). A `./kit run` on a non-Claude
model (DeepSeek through an Anthropic-compatible endpoint) is priced from the same table, not from the figure Claude
Code reports; a model missing from it is logged at that figure with a note. Update them when model prices change.
With several bets in progress, open-session spend is booked to no bet. `./kit cost --by role|bet|stage|model|day`
shows where it went.

## Models

```json
"models": { "lead": "sonnet", "make": "opus", "play": "sonnet", "player": "opus", "specialist": "opus" }
```

The lead starts each session and subagent on the model named here. Judgement-heavy work (building, playing a
round) runs on the strongest model, and steering on a cheaper one. `./kit models` prints the current setting.

## The quality bar

```json
"quality": { "bar": 9 }
```

Every dimension in `product/quality.md` must reach the bar before a feature comes to you. 8 is a good release, 9 is
best in class, and 10 is the reference itself. A higher bar means more play rounds, more spend, and better work.
`quality.dimensions` is the fallback when a product has no `quality.md` yet.

## Paid tools and keys

A paid API, such as image generation or another model for second opinions, is used only through a team tool. You
grant each tool specific keys and a spend cap:

1. Put the key in the team folder's `.env` (it is git-ignored, and no agent can read it):
   ```
   TOPVIEW_PLATFORM_API_KEY=...
   ```
2. Grant it in `team/config.json`:
   ```json
   "tools": {
     "topview": { "env": ["TOPVIEW_PLATFORM_API_KEY"], "capUsd": 10 }
   }
   ```
3. Tell the team the tool exists: `/ask we have TopView for image generation, $10 to spend on art`.

`./kit tool NAME` passes that tool only the keys you granted. Each call's cost is logged against its cap, and the
kit refuses the tool once the cap is spent. `./kit tool` lists every tool with what it has spent of its cap.

## Notifications

```json
"notify": { "desktop": false }
```

turns off the macOS notification for new requests and deliveries. The portal and `/ask` still show them.

## Process

| Key | Default | Meaning |
|---|---|---|
| `wip` | 1 | pieces of work in progress at once |
| `stuckAfter` | 3 | send-backs before a piece of work is marked stuck |
| `previewUi` | `"new"` | when new screens come to you before they are built (`"never"` turns it off) |
| `weeklyReviewDays`, `monthlyDays` | 7, 30 | how often the improvement passes run |
| `opportunitiesDays` | 7 | how often the team brings you its own ideas |
| `ownerUsdPerHour` | 60 | what your time is worth when the team weighs a piece of work |
| `calibrateAfter` | 5 | graded pieces of work before the team's confidence is calibrated against its hit rate |
| `caps` | 9 skills, 200 lines a skill, 150 lines of constitution, 12 specialists | the folder's size limits |
| `swarm` | earned after 3 first-try acceptances, 3 workers | when a large piece of work may be built in parallel |

## Headless runs

`agent`, `reviewer` and `judge` configure the agents `./kit run`, `./kit judge run` and the reviewer start
headless: `model`, `perRunUsd`, `permissionMode`, and extra `allowedTools` and `disallowedTools`. The kit's own
limits always apply, and your lists only add to them.

## Packs

A pack is a stack's starting point: starter code, its commands, and the tools the agents may run. `node` and
`python` ship in `packs/`. To add one, copy `packs/node/` and edit its `pack.json` (`about`, `allowedTools`, the repo
`rules` with its commands and exemplars) and its `app/`.

## Updating the kit

```bash
cd shipkit && git pull
node shipkit.mjs --update ../pipes
```

The update replaces `.kit/` and the kit's skills, merges settings, and commits itself. The team's own rules for each
skill live in `team/skills/<skill>.md` and are never touched. What changed is printed from the
[changelog](../CHANGELOG.md).
