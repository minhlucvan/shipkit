---
type: procedure
title: "Fix a bug"
aliases: [Defect, Bugfix]
status: active
tags: [procedure, bugfix]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-bugfix
trigger: "A defect, obvious or not"
---

# Fix a bug

The size of the change follows the obviousness of the cause, not the size of the symptom.

1. **Say what is wrong**, in the words of whoever saw it, with the smallest reproduction. "Cannot reproduce" is
   itself a finding to record.
   *Done when:* someone else can follow the reproduction.
2. **Pick the lane.**
   - *An obvious cause*: go straight to a commit with the test and the fix.
   - *A non-obvious cause*: create a `bugfix` change — `report.md` (symptom, reproduction, impact),
     `flows.md` (the reproduction itself), `diagnosis.md` (the mechanism, and which check should have caught it).
   *Done when:* the lane is chosen and, for the change lane, `pnpm openspec status` shows the graph.
3. **RED.** The reproduction as a test, failing, pasted into `verification.md`. A defect between two sides of a
   boundary is pinned first by a parse test over the shared shape.
   *Done when:* the pasted failure is the reported symptom.
4. **Diagnose the mechanism**, not the location. Name the check that should have failed and did not; if none existed,
   that is the finding, and the fix adds one ([[proc-add-check]]).
5. **Fix the smallest thing.** Then sweep the blast radius: other paths with the same mechanism.
   *Done when:* each other path is fixed or named as unaffected.
6. **GREEN and gate.** Paste the passing run; `pnpm verify`.
7. **Land.** Commit, archive, and absorb the cause into the step that should have caught it ([[eng-lessons]]).

**Done when:** the reproduction fails before and passes after, the cause cannot recur unnoticed, and the gate is
green.

## Related
- [[eng-testing]]
- [[eng-gate]]
- [[proc-red-green]]
- [[procedures]]
