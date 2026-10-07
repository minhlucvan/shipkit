---
name: {{project}}-bugfix
description: "Fixing a {{project}} defect: reproduce as a failing test, diagnose the root cause, fix, pin. Load when behaviour differs from its spec or a test fails unexpectedly, or when asked to debug."
---

# Bugfix

Procedure: `docs/procedures/proc-fix-bug.md`.

| Cause is | Path |
|---|---|
| obvious from the symptom | branch `fix/<slug>`, failing test, fix, PR with RED and GREEN in the body |
| not obvious | `pnpm openspec new change fix-<slug> --schema bugfix` |
| a requirement is actually changing | not a bug: a `feature` change |

For a bugfix change: `report.md` (symptom, reproduction, impact) -> reproduction as a failing test, **RED pasted** -> `diagnosis.md` (mechanism, not location; which check should have failed and did not: add that check, it is the lesson) -> fix -> GREEN -> search for siblings with the same mechanism -> `pnpm verify` -> archive (`--skip-specs` is optional; the schema carries no `specs`).

If you cannot reproduce it, write what you tried and stop. A guess in `diagnosis.md` is labelled as one.
