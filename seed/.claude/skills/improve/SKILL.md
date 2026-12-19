---
name: improve
description: The weekly and monthly passes. Weekly - grade bets at their check date, absorb lessons from the queue, make at most one process change with evidence, preferring a check over a sentence. Monthly - curate the vault and prune the folder. Use when the agenda says weekly, monthly, grade or lesson, or "/improve".
---

# /improve: get better at delivering what the owner accepts

**This project's own rules** for this skill are in `team/skills/improve.md`, if it exists: read it first, and where
it differs from this file, it wins. The team improves the skill there; this file is the kit's and is replaced on update.

One change a week, with evidence, or none. CLAUDE.md applies.

## 1. Grade what is due

```bash
./kit agenda          # P3 grade rows
./kit grade B-... --hit yes|no --actual "<what the metric did, with its source>"
```

Before launch there are no usage numbers: the metric is the owner's acceptance and the judge's pass, and say so.

## 2. Read the record

```bash
./kit scorecard
./kit cost --by stage --days 7
./kit outbox list --all      # the owner's rejections and their words
./kit judge list
```

Look for one pattern: the same kind of rejection twice, a stage that costs more than it saves, a judge that
passed what the owner rejected, estimates that are always low. Then the lessons queue (`./kit lesson`): owner
rejections land there by themselves; add what you saw with `./kit lesson add "<symptom>" --evidence "<where>"`.
A lesson without a changed step is a note: absorb it below, or drop it with the reason it is not one.

## 3. Change one thing

Fix it at the strongest layer that can hold it, in this order (agents skip prose; they cannot skip a check):
1. **Make it impossible** in the code: a contract that cannot hold the bad value, a layer that cannot import it.
   Delete the old code agents keep copying.
2. **A check.** A rule in `team/rules/<repo>.json`, a test, or a tool. Checks only ever tighten: `kit floor` rejects a
   change that loosens one.
3. **An acceptance example** in a journey, when the owner's rejection was about the product.
4. **A tool**, when the team repeats the same manual steps: `team/tools/<name>.mjs` (or `.py`) with its test, run as
   `./kit tool <name>`.
5. **A project skill**, when a kind of work keeps going wrong the same way: `./kit skill new <name>
   --description "Use when ..."`, filled with the steps, the excuses that failed (with ids) and the evidence
   that means done. At the cap, merge or delete one first.
6. **A sentence** in the skill's team rules, `team/skills/<skill>.md` (never the kit's `.claude/skills/` file), only
   if none of the above can express it, and delete one to make room.

The kit grows with the project this way: every tool and skill here was paid for by a real mistake. Commit the
change on its own (`./kit commit -m "learn: <lesson id> <what changed>"`), then
`./kit lesson absorb L-... --step <the file changed> --commit <sha>`. Batch edits to CLAUDE.md into this pass:
every edit to an always-loaded file costs every later turn its cache.

## Monthly: the structure pass

When the agenda says monthly: `./kit kb stale` and recheck each note against its source (update `checked:`,
mark it `superseded`, or delete it); `./kit kb index`; remove one rule, skill, tool or document that no longer
earns its place (`./kit friction` shows the weight); delete dead code. Log it with `--done monthly`.

## 4. Log it

```bash
./kit loop log --note "<the pattern, the evidence, the one change>" --done weekly --next "<what to watch>"
```
