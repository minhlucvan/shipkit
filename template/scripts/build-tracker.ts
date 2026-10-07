import { buildTrackerMain } from '@{{project}}/dev-tracker'

/** `pnpm build:tracker` over `packages/dev-tracker`; the logic and the flags live in `build-cli.ts`. */
process.exit(buildTrackerMain(process.cwd(), process.argv.slice(2)))
