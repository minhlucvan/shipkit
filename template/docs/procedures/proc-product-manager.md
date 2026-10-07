---
type: procedure
title: "Product management"
aliases: [Research, Propose, Groom]
status: active
tags: [procedure, product]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-product-manager
trigger: "Research, brainstorm, propose a feature, story, journey or ADR, or change the roadmap"
---

# Product management

The vault lives in `docs/` — its own repository — and the rules for writing in it are in `docs/AGENTS.md`. Load the
matching product skill before producing a deliverable; never write a PRD from scratch without `prd-development`.

1. **Start from evidence.** `docs/research/` and `docs/prds/` hold what is known. A new claim needs a new research
   note with sources and access dates, or it is labelled `[Inference]` or `[Open question]`.
2. **Write the deliverable where it belongs:** evidence in `docs/research/`, decisions in `docs/prds/`, and the
   typed, linked notes in `docs/product/` — `feat-*`, `us-*`, `journey-*`, `persona-*`, `adr-*` — with the
   frontmatter `docs/product/rules/docs-frontmatter-schema.md` requires.
3. **Link it.** A new `feat-*` note is delivered by an `rm-` note; a new milestone lists its changes; a phase lists
   its milestones. `roadmap-coverage` fails an unshipped feature no change delivers.
4. **Record the choice** as an ADR when the "why" will be asked again, with what would reverse it.
5. **Update the tracker.** `pnpm build:tracker`, then `pnpm check` (`roadmap-format`, `roadmap-coverage`,
   `docs-links`).
6. **Commit in the docs repository.** Product changes commit there, not in the code workspace; a change that also
   moves code commits in both, and names the pair.

**Done when:** the note exists with valid frontmatter, every link resolves, the roadmap covers it, and the tracker is
current.

## Related
- [[roadmap]]
- [[eng-openspec]]
- [[proc-team-run]]
