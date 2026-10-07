import { checkMain } from '@{{project}}/dev-checks'

/** `pnpm check` over `packages/dev-checks`; the runner lives in `check-cli.ts`. */
process.exit(checkMain(process.cwd(), process.argv.slice(2), process.env))
