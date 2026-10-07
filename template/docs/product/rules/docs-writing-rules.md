---
type: rule
title: "Docs writing rules"
aliases: [Writing rules]
status: active
tags: [rule, docs]
created: 2026-10-07
updated: 2026-10-07
confidence: sourced
rule_type: docs
enforced_by: []
---

# Docs writing rules

How to write and maintain notes in this vault so it stays small, linked and honest.

## Rule
- **Atomic notes.** One note per surface (feature, term, decision, risk). Short: 15–45 lines.
- **Body pattern.** `# Title` → one-line summary → type-specific sections → `## Related` with at least two wikilinks.
- **Wikilinks.** Link with ``pillar-direction`` or ``Direction``. Only link to notes that exist in this vault (or to a file under `research/` or `prds/` by its slug).
- **Sourced vs hypothesis.** Facts carried from the PRD or `research/` use `confidence: sourced` and cite the source note. New thinking uses `confidence: hypothesis` and says "Hypothesis:" in the body.
- **Keep the PRD's labels.** `[Fact]`, `[Inference]`, `[Open question]` and any placeholder (for example the pilot quote) survive into the vault unchanged. Never upgrade a third-party claim to fact.
- **No invented numbers.** If a baseline is unknown in the PRD, it is `unknown` here, with the fastest way to measure it.
- **Update `updated`.** Change the `updated` date on every edit.
- **The PRD is the source.** Where a note and `prds/PRD-20261007-vibe-video-platform-mvp.md` disagree, the PRD wins; fix the note.
- **Plain English.** Concise, no marketing language beyond the product's own positioning statement.

## Why
Keeps notes queryable as a graph and keeps the vault a faithful extraction of the PRD plus research rather than a second, drifting source of truth.

## How it is enforced
Review on every vault change. Hypothesis: a lint routine could check frontmatter presence and broken wikilinks.

## Related
- [[docs-frontmatter-schema]]
- `rules`
- [[home]]
