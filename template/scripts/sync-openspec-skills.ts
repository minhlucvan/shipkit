import { syncOpenspecSkillsMain } from '@{{project}}/dev-openspec'

/** `pnpm sync:openspec-skills` over `packages/dev-openspec`; the copy lives in `sync-cli.ts`. */
syncOpenspecSkillsMain(process.cwd(), process.argv.slice(2))
