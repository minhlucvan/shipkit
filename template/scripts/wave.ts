import { waveMain } from '@{{project}}/dev-tracker'

/** `pnpm wave:start|land` over `packages/dev-tracker`; the logic lives in `wave-cli.ts`. */
process.exit(waveMain(process.cwd(), process.argv.slice(2)))
