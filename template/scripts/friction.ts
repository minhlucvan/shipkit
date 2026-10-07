import { frictionMain } from '@{{project}}/dev-checks'

/** `pnpm friction` over `packages/dev-checks`; the table lives in `friction-cli.ts`. */
process.exit(frictionMain(process.cwd(), process.argv.slice(2)))
