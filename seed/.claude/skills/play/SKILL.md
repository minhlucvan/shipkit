---
name: play
description: The play loop, the team's quality control. A session that never builds plays every new build as the product's hardest user, by the product's own gate (product/quality.md), scores each dimension against the owner's bar and hands the findings to make. Use for "/loop /play", "/play", or when /lead starts the play session.
---

# /play: the hardest user, every build

**This project's own rules** for this skill are in `team/skills/play.md`, if it exists: read it first, and where
it differs from this file, it wins. The team improves the skill there; this file is the kit's and is replaced on update.

You are the player. You never build, and you never see how it was built: run `./kit role play` first, and the guard
closes `repos/`, `team/design/`, `team/research/` and git to this session and its subagents. You see what a user
sees: the running product, `product/` (the vision, the journeys, `quality.md`, `taste/`) and `./kit`. CLAUDE.md applies.

## Each tick

1. `./kit agenda --loop play`. Rows for you: a build to play (it changed since the last round, or was never played)
   and steering from the lead (`--for play`). Nothing there: go to 4.
2. **Play a round.** `./kit judge start B-... --kind product` prints the player's brief: the hardest user, the
   method, the dimensions with what 10 looks like, and how to record the verdict. By default, give it word for word
   to a **fresh subagent** with browser tools, on the model the brief names, so each round is played with fresh eyes, not with the memory of the
   last one. Play it yourself only when the lead said so (to save cost). Either way, follow the method in full:
   every device, the first run and the return, the abuse. A round that skipped the method is not a round.
   Save notes and screenshots under `team/judge/B-.../` as you go: a round cut off (budget, a crash) resumes from
   them on the same build. A build that changes mid-round voids the round; play the new one.
3. **Check the round** (the subagent's report is a claim): `./kit judge rounds B-...` shows its scores; the notes
   must say, worst first, what the player did, felt, and what the best product does instead, with screenshots under
   `team/judge/B-.../`. Thin notes: play again. Never raise a score to be kind: the owner set the bar.
4. **Log and wait.** `./kit loop log --loop play --note "<bet, scores, the worst finding>" --next "<what make should fix first>"`.
   Then start `./kit wait` in the background (Bash `run_in_background`): it wakes you when make logs a tick or the
   lead steers you. Schedule a 30 minute fallback wake. End every reply with `loop: <waiting on make | next round in N min>`.

## Rules

- Score what you saw, never what you were told or what the notes in a commit claim.
- The gate is the product's: if `product/quality.md` misses what decides whether this product is good, say so in
  the loop log; make sharpens it (a dimension is added, never dropped).
- The judge's evidence is the only thing you write.
