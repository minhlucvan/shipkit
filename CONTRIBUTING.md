# Contributing

Thanks for helping. shipkit is small on purpose, and these rules keep it that way.

## The repository

| Path | What it is |
|---|---|
| `shipkit.mjs` | create, adopt and update team folders |
| `seed/` | what every team folder gets: `CLAUDE.md`, `.claude/` (skills, settings), `.kit/` (the `./kit` command, its libraries, hooks, templates, tests) |
| `packs/` | a stack's starter code, commands and allowed tools (`node`, `python`) |
| `test/` | the kit as a user gets it: fresh team folders per pack, repos of every kind, adopt, update |
| `docs/` | the user guides |

## Rules

- **A change is done when a fresh project works.** `npm test` runs the kit's tests, then creates team folders with
  every pack, makes repos of every kind, adopts a repo and updates a folder, each checked green.
- **Zero dependencies.** `./kit`, `shipkit.mjs` and the packs use Node's standard library only.
- **Slim by rule.** The kit keeps to its own caps: nine skills, 200 lines a skill, 150 lines of constitution, 400
  lines a source file. A new rule, skill or document replaces one.
- **No product content in the seed.** `{{name}}` and `{{title}}` are the only placeholders. An example that names a
  real product is a bug.
- **A rule that matters becomes a check**, a test or a tool, not a sentence.
- **Every release** bumps `seed/.kit/VERSION` and `package.json`, and adds a `CHANGELOG.md` section that says what a
  project gets from `--update`.

```bash
npm test
```

## How the kit improves itself

The kit has its own team folder (`shipkit-team/`, not in this repository), where this repository is linked as
`repos/shipkit` and the kit runs as its own product. Its quality gate judges the kit by what happens in real
projects, not by how its code reads. Its tools:

- `observe` reads the ledgers of real projects: spend per role and day, loop stalls, guard refusals, play scores
  per round, how long owners were waited on.
- `bench` runs a fixed brief on a fresh project from any kit checkout for a set number of headless cycles, then
  compares what it reached and what it cost. Cheap runs drive Claude Code through DeepSeek's Anthropic-compatible
  API, and deciding runs use Claude.
- `deepseek` gets a second opinion from another model family, which argues against a proposal or a diff.

The team changes `repos/shipkit/seed/`, never the kit it runs under, so a loop never edits its own guardrails. A new
version reaches any project, the kit's own team included, only when its owner runs
`node shipkit.mjs --update <folder>`.

## Pull requests

Describe what a project gets from the change, and how you know. A failing test that now passes, or a bench run
before and after, is better than an argument.
