import { productMain } from '@{{project}}/dev-tracker'

/** `pnpm product` over `packages/dev-tracker/src/product`; the subcommands and the flags live in `cli.ts`. */
process.exit(productMain(process.cwd(), process.argv.slice(2)))
