---
name: design
description: Design a researched bet before any code: the journey and its acceptance examples, the architecture (contracts and layers), the UI (screens and every state, on the design system), and the plan for one builder or a team. Writes team/design/<bet>.md; at the kickoff, the directions and the architecture. Use when the agenda says "/design B-..." or "/design kickoff".
---

# /design: decide everything a builder would otherwise guess

**This project's own rules** for this skill are in `team/skills/design.md`, if it exists: read it first, and where
it differs from this file, it wins. The team improves the skill there; this file is the kit's and is replaced on update.

A builder copies what it sees and fills gaps with guesses. Design removes the gaps. CLAUDE.md applies.

## The kickoff: `/design kickoff`

Once per project, from `product/brief.md` and `team/research/kickoff.md`, with the designer and architect the lead
created as subagents:
- **`team/design/directions.md`**: two or three directions that differ in kind, not in colour (`### A: ...` each:
  who it serves first, the core experience in a few steps, what it deliberately is not, and an image or a clickable
  prototype in a `prototype` repo), then `## Our pick` and why, against the brief's success and taste.
- **`team/design/architecture.md`**: the stack (each choice against one alternative, and why), the repos
  (`./kit repo new NAME --kind code|prototype|design`), the layers, data, hosting and paid services, and the risks
  and how we contain them. Prefer boring, proven choices the owner's constraints allow. Each big choice also goes
  to the vault: `./kit kb new decision "TITLE" --source team/design/architecture.md`.

## 1. The journey

Open the bet's journey in `product/journeys/<name>.md` (write it if the vision implies it and it does not
exist). It needs acceptance examples the judge can play: `Given … When … Then …`, including one failure case.
Never change `product/vision.md`, `users.md` or `non-goals.md`.

## 2. Write `team/design/<bet>.md`

**## Journey changes**: specs grow only where work happens. List the scenarios this bet changes, as
`### ADDED`, `### MODIFIED` (with the old line) and `### REMOVED`, each a `Given … When … Then …`. Write the ADDED
ones into the journey before review; the gate checks they are there.

**## Architecture** (yours to decide; never ask the owner)
- The repos it changes (`./kit repo`), and the contracts it adds or changes, by file: `repos/<repo>/<contracts path>/<name>`.
  Every shape two places share starts here.
- Each piece and its layer (the paths in `team/rules/<repo>.json`): rules in core, I/O in adapters, screens and routes
  in surfaces.
- What the tests will prove, per rule. Data that must survive a restart, and where it lives.
- What you rejected and why. A choice that outlives this bet (stack, data store, a pattern) also goes to
  `team/knowledge/decisions/NNN-<title>.md`: context, decision, consequences, in ten lines.

**The quality gate** (the product's first bet users will see, then sharpen it as you learn): write
`product/quality.md` for this product, not a generic one. The hardest user: who uses it hardest and forgives
least, and what they use today. The method: how the player uses it for real each round (devices, data volumes,
first run and return, the abuse). Four to eight dimensions that decide whether this product is good, each with
what 10 looks like, named against the best products like it, and how to test it: a game scores feel, juice and the
difficulty curve; a finance app trust, speed with real data and error recovery; a document accuracy and how fast a
reader finds the answer. The gate refuses `--ui new|change` until it is written; the owner sees it with the preview.

**## UI** (when users see a change)
- **Taste first, on a product's first UI.** Before any screen, the feel: who it is for and what it should feel like
  (from the vision), three to five real references it should sit beside, and two or three directions that differ
  in art style, motion, sound and stack, not only colour. Each direction gets a key image: generated with the
  project's image tool if it has one, or drawn. File them as one `direction` request: the owner picks the taste.
  The stack serves the feel: a game is built on a game engine, a polished app on a real UI kit; minimal is a
  direction to pick, never a default. Write the pick into `team/design/system.md`, and copy what the player compares against into `product/taste/`:
  the picked direction in a few lines, its key images and its references (the player may not read `team/design/`).
- Each screen: what the user came to do, the one main action, what they see after.
- Every state: empty, loading, error, success, and what the user can do from each.
- Built from `team/design/system.md`: colours, type, spacing, components. Write it on the first UI bet; after that,
  reuse it and add to it, never restyle a screen by hand.
- Words on screen are part of the design: write the real labels and messages.

**## Plan**
- One builder when it fits in one session. A team (`./kit swarm plan`) when it does not: parts that own
  separate paths, what each waits for, and each part's cost.

## 3. Close the card and advance

```bash
./kit bet set B-... --done-when "<the command that passes only when this works, e.g. one test file>" \
  --journey <name> --ui new|change|none --metric "<number, from → to>" --kill "<what ends it early>" --check-date YYYY-MM-DD
./kit bet advance B-...
```

The gate tells you what is missing. A large bet, or one with new screens, goes to the owner as **Which
direction?** (`--kind concepts`) before the design settles: two or three directions that differ in kind, each at the
cheapest fidelity that answers the question (images, mockups, a clickable or playable prototype), with your pick, in
a review pack (`team/packs/<bet>-concepts.md`: the ask, problem, evidence, options, recommendation, cost). Their
pick replaces the separate screen preview. Without one, the next gate asks for the preview: make the screens
viewable in the picked direction, with its real art and motion, and file the preview it names. When the
experience is the product (a game, a tool people play with), the preview is a playable prototype, a `prototype`
repo (`./kit repo new NAME --kind prototype`) that the owner plays, not static screens.
A bet above `askAboveUsd` needs the owner's spend decision. Nothing else goes to the owner from design:
`./kit outbox policy` lists what does.
