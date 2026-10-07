---
name: {{project}}-scout
description: "Scouting one lens (product, design or QA) in parallel and writing findings: dedupe against fnd-* and rm-*, one finding per file, the evidence bar, and when to stop. Load for a scout run."
---

# Scout a lens

A scout run reads one lens and writes findings. It never ships a change; the developer loop does that. Three scouts
run in parallel worktrees, one per lens, each writing only its own files.

## Before you write

- **Dedupe.** Search `findings/fnd-*` and `docs/product/roadmap/rm-*` for the same surface. A recurrence bumps the
  existing finding's severity or evidence; it does not add a second file.
- **Know your lane.** Product: `docs/product/**` except `roadmap/`, and `findings/fnd-product-*`. Design:
  `findings/fnd-design-*`, `docs/product/design/**`. QA: `findings/fnd-qa-*`, and new `@known-issue` scenarios with
  their steps. Anything outside the lane is a finding, not an edit.
- **One finding per file** under `findings/`, named `fnd-<lane>-<slug>.md`, in the format `finding-format` holds.

## The evidence bar

A finding has a lens, a severity, a surface, the evidence (a file and line, a quote, or a measurement), the four
sections and a decision. Evidence you did not read is not evidence; name the path you read.

## When to stop

Stop when the surfaces the brief names are read, or at the first finding the owner would act on for that lens. A
scout that keeps going writes findings the groom has to delete.

## Related

- `docs/procedures/proc-team-run.md`
- `docs/procedures/proc-add-check.md`

