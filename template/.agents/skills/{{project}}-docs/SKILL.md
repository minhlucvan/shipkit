---
name: {{project}}-docs
description: "Writing product notes in docs/product/ (the Obsidian vault): frontmatter, wikilinks, note types, sync with specs. Load when adding or editing a feat-*, us-*, adr-* or other note, or when docs-links fails."
---

# Vault notes

Rules: `docs/product/rules/docs-writing-rules.md`, schema: `docs-frontmatter-schema.md`.

- Every note has `type`, `title`, `status`, `tags`, `created`, `updated`, `confidence`; plus the type's own fields. Copy from `docs/product/_templates/`.
- Atomic: 10-40 lines, one-line summary, `## Related` with at least two links that exist (`pnpm check` `docs-links`).
- `confidence: hypothesis` for new thinking, and say "Hypothesis:". Keep `[unverified]` markers.
- Update `updated` on every edit. **Git wins:** if a note disagrees with code or an archived spec, fix the note.
- When a change archives, set the implementing `feat-*` note's `status` (`shipped`, or `in-progress` if more remain).
- Prefixes: `feat- us-NN- p0N- rule- term- idea- entity- arch- adr-NNN- cat- comp- phase-N- risk- q- eng- proc-`.
- A folder `README.md`/`AGENTS.md` inside `docs/` is a vault note and carries frontmatter (`docs-links`);
  one outside it carries the headings `folders.config.json` names and no frontmatter (`folder-docs`).
