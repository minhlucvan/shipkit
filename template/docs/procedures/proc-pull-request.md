---
type: procedure
title: "Land a wave as a pull request"
aliases: [PR, Branch]
status: active
tags: [procedure, git]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-pr
trigger: "Landing a wave: commit, archive, update the note"
---

# Land a wave as a pull request

**The default is no PR.** A wave lands on `main` directly: commit and push the work first, then archive the change,
then update the product note and push. This procedure is only for when someone asks for a PR, or for a contended
area.

1. **Branch** off the current `main`: `feature/<slug>`, `fix/<slug>` or `chore/<slug>`.
2. **Commit in the land order**: the implementation first (with its tests), then `chore(spec): archive <id>` with the
   product note's status change. Never the archive before the code.
3. **Run the full gate** on the branch: `pnpm verify`, plus the e2e slice the wave touched.
   *Done when:* `pnpm verify` is green and the pasted runs are in the change's `verification.md`.
4. **Open the PR** with the change id, the milestone it delivers, the pasted RED and GREEN, and the checks that did
   not run. The required check is the single `ci` job.
5. **Merge only when green**, then `pnpm wave:land <id>` on the merged `main` so the tracker marks it done.
6. **Delete the branch.** No long-lived branches: the tracker and the archive are the state.

**Done when:** `main` holds the code, the archive and the note update, and the tracker shows the change done.

## Related
- [[eng-traceability]]
- [[proc-roadmap-wave]]
- [[eng-gate]]
