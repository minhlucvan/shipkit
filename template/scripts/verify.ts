import { verifyMain } from '@{{project}}/dev-gate'

/** `pnpm verify` over `packages/dev-gate`; the runner lives in `verify-cli.ts`. */
process.exit(verifyMain(process.cwd(), process.argv.slice(2), process.env))
