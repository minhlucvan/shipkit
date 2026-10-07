# Verification

Evidence, not a claim. Every block below is **pasted output**, never a summary of output.

## RED — pasted, before implementation

```
$ <the exact command>
<pasted output, including the failure>
```

## GREEN — pasted

```
$ <the exact command>
<pasted output>
```

## Which selection actually ran

| Selection | Command | Result |
|---|---|---|
| <unit / worker / contract / bdd / manual> | `<exact command>` | <pass / fail / not run> |

## Not run, and why

<Every check from the gate that did not run, and the reason. A run that was started and
killed is unrun. Write `none` when nothing was skipped — but only when nothing was.>

## Handoff

<Written last, by whoever ships the change. This is what a subagent returns to the orchestrator: at most 15 lines.>

- **Change:** `<id>` · **Branch / commit:** `<name>` `<sha>`
- **Status:** shipped | parked (name the blocker)
- **Files touched:** <paths, each inside Touches; name any that are not, and why>
- **Gate:** <the pnpm verify result, one line>
- **Unclear:** <an instruction that was unclear: `<file> step <n>: what was ambiguous, what you did`, or `none`>
- **Surprises:** <what cost time or went wrong, one line each, or `none`. The orchestrator writes the retro from these; a worker never writes the lessons file>
- **For the integrator:** <conflicts to expect, shared files edited, what to rebuild, the next change it unblocks>

## Retro

<Written by the orchestrator before `pnpm wave:land`. Write `retro: clean`, or:>

- **What went wrong or was reworked:** <a failed RED, a red gate, a retry, a park, a conflict, wasted turns>
- **Root cause:** <model | prompt | tool | environment | policy | verification | handoff>
- **Outlet:** <process | knowledge | asset | clean — where this retro lands; `wave:land` refuses a retro that names a problem and declares none>
- **Unclear:** <from the handoffs and your own run: `<file> step <n>: what was ambiguous`, or `none`. Each becomes a row in docs/engineering/eng-lessons.md>
- **Evidence:** <a path in this repo: a log, test, check or change id. Never a URL or vendor text>
- **Fix applied, highest rung that fits:** <a check or test | a tool fix | a step rewritten in <file> | a row in docs/engineering/eng-lessons.md>

## Sign-off

<Written last, by the reviewer: a person, or an agent and the person it answers to. One row per done-when journey in
the change's brief and per board diff, each naming its proof. `pnpm wave:land` refuses a change until this is filled. >

| Criterion | Proof | Result |
|---|---|---|
| <a done-when journey, an exit criterion,> | <the file or pasted section that proves it> | <accepted / not accepted> |

- **Signed by:** <a person, or an agent and its owner>
- **Date:** <YYYY-MM-DD>
- **Commit:** <the sha the sign-off reviewed>
