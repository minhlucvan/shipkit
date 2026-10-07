import { runRoadmapMain } from '@{{project}}/dev-tracker'

/** `pnpm run:roadmap` over `packages/dev-tracker`; the loop and the flags live in `roadmap-cli.ts`. */
process.exit(runRoadmapMain(process.cwd(), process.argv.slice(2)))
