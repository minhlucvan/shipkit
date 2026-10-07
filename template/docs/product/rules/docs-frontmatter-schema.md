---
type: rule
title: "Docs frontmatter schema"
aliases: [Frontmatter schema]
status: active
tags: [rule, docs]
created: 2026-10-07
updated: 2026-10-07
confidence: sourced
rule_type: docs
enforced_by: []
---

# Docs frontmatter schema

Every note in the vault carries the same YAML frontmatter, plus properties for its type.

## Rule
Common fields on every note: `type`, `title`, `aliases` (optional), `status`, `tags` (type first, then namespaced tags such as `pillar/direction`, `phase/1`, `layer/engine`), `created`, `updated` (YYYY-MM-DD), `confidence` (`sourced` | `hypothesis`).

Links in frontmatter are quoted strings: `pillar: "`pillar-direction`"`, `stories: ["`us-01-know-my-brand-in-a-minute`"]`.

| Type | Status vocab | Type-specific properties |
|---|---|---|
| moc | active | — |
| strategy | draft, validated | — |
| pillar | active | features[], stories[] |
| persona | draft, validated | kind (human/agent), journeys[], stories[] |
| journey | draft, validated | persona, stories[], features[] |
| story | proposed, planned, in-progress, shipped | id, priority (P0–P2), pillar, personas[], features[], journeys[] |
| feature | proposed, planned, in-progress, shipped | pillar, phase, priority, layer (director/engine/platform), stories[], personas[], entities[] |
| rule | active, proposed | rule_type (principle/product/data/safety/docs), enforced_by[] |
| term | active | category (product/metric/economics/process/technical) |
| entity | active | source_of_truth, key_fields[], relations[] |
| architecture | proposal | — |
| decision | proposed, accepted, superseded | date, deciders[], supersedes |
| competitor / category | active | category, research / members[] |
| phase | planned | order (0–3), duration, features[], milestones[] |
| milestone | planned, active, done | phase, order, goal, changes[], constraints[], exit_criteria[] (`text`, `proof`: a test path or `manual`) |
| roadmap-change | planned, proposed, applying, ready, parked, done | change, queue, schema, milestone, rank, delivers, depends_on[], features[], journeys[], constraints[], touches[] |
| risk | open, mitigated | likelihood, impact, mitigations[] |
| question | open, answered | area, owner, blocking[] |
| idea | raw, exploring, accepted, parked, rejected | impact, effort, source, pillar |
| research | done | topic, date |

**Naming:** filename = slug, lowercase, hyphenated, globally unique. Prefixes: `feat-`, `us-NN-`, `p0N-`, `rule-`, `term-`, `entity-`, `arch-`, `adr-NNN-`, `cat-`, `comp-`, `phase-N-`, `milestone-`, `rm-<change-id>`, `risk-`, `q-`, `idea-`, `journey-`. Each folder has a MOC named after the folder.

## Why
One schema lets Obsidian Bases list and filter notes by type, status and pillar, and keeps the vault navigable as a graph.

## How it is enforced
Templates in `_templates/` and views in `_bases/`. Every note is checked against this table when the vault is written or reviewed.

## Related
- [[docs-writing-rules]]
- `rules`
- [[home]]
