# @{{project}}/dev-openspec

## What this is

The OpenSpec lifecycle-skill bridge: generate the CLI's lifecycle skills in a scratch project, compare them with ours,
and copy them into `.agents/skills/`. Layer **dev** (`{{project}}-dev`). Public surface (`src/index.ts`):
`generateLifecycleSkills`, `compareLifecycleSkills`, `withGeneratedSkills`, `LIFECYCLE_HOME`, `GENERATION_TOOL`, the
`SkillSet` type, and the entry point `syncOpenspecSkillsMain`.

## Where to start

- Entry point: `src/index.ts`; `src/skills.ts` holds the generation and comparison, and `src/sync-cli.ts` the copy.
- Command: `pnpm sync:openspec-skills` (`scripts/sync-openspec-skills.ts`), registered in the root `package.json`.
- Tests: none inside the package; `pnpm check`'s `skill-roster` (`packages/dev-checks/src/docs/skills.ts`) calls
  `generateLifecycleSkills`/`compareLifecycleSkills` to prove our lifecycle skills equal the CLI's.
- Owned by `add-dev-openspec-package`.
