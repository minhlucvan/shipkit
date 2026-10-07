---
type: procedure
title: "Add or change a skill"
aliases: [New skill, Roster]
status: active
tags: [procedure, skills]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-skill
trigger: "Writing or changing a skill"
---

# Add or change a skill

A skill is the written form of a repeated procedure: imperative steps an agent loads by name, linking back to the
procedure note that explains them ([[eng-skills]]).

1. **Prove it repeats.** A skill that has run once is a note. Name the two or more changes it would have sped up.
2. **Choose the family.** `{{project}}-*` for this repository's own skills; `openspec-*` are generated, so run
   `pnpm sync:openspec-skills` instead of editing them.
3. **Write the front-matter.** `name` equal to the directory, and a `description` that says what the skill owns and
   when to load it — that string is what an agent routes by, and `friction` caps the roster's total description
   tokens.
4. **Write the body** in imperative steps, at most 100 lines (`learning` enforces it). Link the procedure; never
   restate `AGENTS.md`, because a copy drifts.
5. **Route to it.** Name the skill in `{{project}}-router`; `skill-routing` fails a skill the router cannot reach.
6. **Name its procedure.** If the skill carries a procedure, the procedure's front-matter `skill:` must name it, and
   every `docs/procedures/*.md` path the skill mentions must exist (`skill-roster`).
7. **Gate.** `pnpm check` (at least `skill-roster`, `skill-routing`, `learning`, `friction`) and `pnpm verify`.
   A change to the roster is a `dev` change with its `tooling.md`.

**Done when:** the router reaches the skill, every path it names exists, the budgets hold, and the gate is green.

## Related
- [[eng-skills]]
- [[eng-friction]]
- [[procedures]]
