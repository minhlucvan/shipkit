---
name: {{project}}-verify
description: "The readiness gate and what each check does not prove: pnpm verify, verify:changed, the verification.md structure and the not-run list. Load when asked if work is ready, before landing, or when a gate step fails."
---

# The gate

Reference: `docs/engineering/eng-gate.md`.

```bash
pnpm verify    # lint, typecheck, check, test, verify:specs, e2e:gen
```

While iterating inside a change run `pnpm verify:changed`: only the gate the changed files can affect, each step timed. It lands nothing: the
full `pnpm verify` runs once before the change lands, and a miss only it finds is a lesson. A test that times out twice in a wave is a
finding (`TIMEOUT-STOP`): find the cause, do not rerun it.

Each step and its blind spot is in `eng-gate.md`; `pnpm check:list` prints the repo checks and what each does not prove.

For anything user-visible also run the e2e slice it touches. For a Worker change also run `wrangler deploy --dry-run`.

## `verification.md` is read before archive

| Block | Must contain |
|---|---|
| `## RED` | the failing run, pasted, with its command |
| `## GREEN` | the passing run, pasted, with its command |
| `## Which selection actually ran` | a row per mode (unit, worker, contract, bdd, manual) with command and result |
| `## Not run, and why` | every gate step that did not run; `none` only if true |

A summary is not output. A killed run is unrun. A skip reported as a pass is the failure this file exists to prevent. If a step could not run, say which and why.

A `friction` finding means a ratcheted number rose: remove something, or `pnpm friction --raise <metric> --reason "<why>"` (`eng-friction`).

A change that cannot finish is **not** archived: it is parked in `docs/engineering/eng-backlog.md` with a `blocked.md` in its directory, and `blocked-backlog` checks the record agrees.
