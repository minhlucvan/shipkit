# .agents/skills

## What this is

The one skill roster: `<name>/SKILL.md` per skill, each with YAML front-matter (`name`, `description`) and a body
that names the work it owns, the rules that always apply, and the skills it routes to. An agent loads a skill by name
before acting; the roster is the routing table.

A skill is the written form of a repeated procedure. Two families live here:

- **`{{project}}-*`** — this repository's own skills: how to change the engine, a package, a feature, a connector, a
  check, a note, a wave.
- **`openspec-*`** — the generated lifecycle skills (propose, apply, archive, sync, explore, update). They are written
  by `pnpm sync:openspec-skills` and **never hand-edited**.

## Where to start

- `{{project}}-router` is the entry point for any task: it decides which skill owns the work.
- `{{project}}-run-roadmap` is the whole autonomous loop; `{{project}}-wave` runs one wave; `{{project}}-wave-worker` ships one
  change as a subagent.
- `pnpm check` holds `skill-roster` (front-matter and the roster), `skill-routing` (every skill is reachable from
  the router), `learning` (the per-skill line budget) and `skillDescTokens` in the `friction` ratchet.
