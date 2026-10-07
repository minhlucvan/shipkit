import { runFoldersCli } from '@{{project}}/dev-checks'

/** `pnpm folders` over `packages/dev-checks`; the generator lives in `folders-cli.ts`. `--check` writes nothing. */
process.exit(runFoldersCli(process.argv.slice(2)))
