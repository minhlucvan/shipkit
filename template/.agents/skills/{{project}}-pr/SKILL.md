---
name: {{project}}-pr
description: "Landing a wave: Conventional Commits with area scope, archive the change, update the product note; a pull request only when asked. Load when committing, archiving a finished change, or updating a feat-* status."
---

# Landing a wave

Procedure: `docs/procedures/proc-pull-request.md`.

- **Land on `main` directly.** No branch and no pull request by default: commit and push first, then archive, then update the note and push (`docs/procedures/proc-change-lifecycle.md` steps 8-10).
- Conventional Commits scoped by area: `feat(graph):`, `fix(connector-github):`, `chore(core):`, `docs(spec):`, `test(e2e):`. Keep agent co-author trailers; {{project}} attributes work by them.
- Run `pnpm verify` (and the touched e2e slice) before the commit. CI runs the same on the push to `main`.
- Archive after the commit and push: `pnpm openspec archive <id> -y`, then update the product note's `status` and `updated`, then commit both and push as `chore(spec): archive <id>`.
- **A stale archive lock blocks every later archive.** If `openspec archive` says `Archive '…' is already being created`, no archive is running: delete `openspec/changes/archive/.openspec-archive.lock` and retry. A land that printed the archive command has not necessarily moved the directory — check `openspec/changes/archive`.
- **A requirement header an earlier change already archived cannot be added again.** When two changes in a wave touch one spec, the later one reuses the living text or gives its requirement a distinct heading; `openspec archive` refuses `ADDED` on an existing header and `MODIFIED` with different scenarios.
- **A PR only when asked.** Branch `feature/<slug>` / `fix/<slug>` / `chore/<slug>`, `gh pr create`, label `e2e` when a journey is touched; the required check is the single `ci` job. PR body: **What and why** / **Proof** / **Not run, and why** / **Risk and rollback**.
- Never commit a credential or a real customer payload.
