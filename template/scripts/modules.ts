import { runModulesCli } from '@{{project}}/dev-checks'

/** `pnpm modules` over `packages/dev-checks`; the inspector lives in `structure/modules-cli.ts`. */
process.exit(runModulesCli(process.argv.slice(2)))
