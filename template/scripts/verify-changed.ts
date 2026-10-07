import { verifyChangedMain } from '@{{project}}/dev-gate'

/** `pnpm verify:changed` over `packages/dev-gate`; the runner lives in `verify-changed-cli.ts`. */
process.exit(verifyChangedMain(process.cwd(), process.argv.slice(2), process.env))
