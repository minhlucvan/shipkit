# .agents/skills — agent instructions

## Read first

- [{{project}}-router/SKILL.md]({{project}}-router/SKILL.md) — the routing table; read it first when the owner of a task is
  unclear.
- [../../docs/engineering/eng-skills.md](../../docs/engineering/eng-skills.md) — the roster format and the two
  families.
- [../../docs/procedures/procedures.md](../../docs/procedures/procedures.md) — the procedure each skill carries.

## Rules

- **Load the skill before acting.** A task that names a skill, or clearly matches one, starts with the skill tool.
- **A new skill needs a router row.** `skill-routing` fails a skill `{{project}}-router` cannot reach.
- **Frontmatter is checked**: `name` matches the directory, and `description` is what an agent routes by —
  `skillDescTokens` caps the roster's total, so a new description replaces tokens elsewhere.
- **Never hand-edit an `openspec-*` skill.** Run `pnpm sync:openspec-skills`; `pnpm check` diffs them against the
  CLI.
- **Keep a skill procedural.** A skill that repeats `AGENTS.md` is a copy that will drift; link it. `learning` caps
  each at 100 lines.
- **A skill names a procedure**: every `docs/procedures/*.md` path it mentions must exist.
- The owner skill is `{{project}}-skill`.
