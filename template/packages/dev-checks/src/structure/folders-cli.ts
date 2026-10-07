// @{{project}}/dev-checks/structure/folders-cli — `pnpm folders`: the skeleton generator for the folder
// contract (`add-folder-contracts`). It writes only where a required file is absent, and the marker it
// writes fails `folder-docs`, so a generated stub is a finding rather than a pass. `--check` writes nothing.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { folderTargets, readFoldersConfig } from './folders'

const title = (dir: string): string => dir.split('/').filter(Boolean).join('/')

/** What the generator writes: the configured headings, the marker, and nothing that pretends to be prose. */
function skeleton(dir: string, file: string, marker: string): string {
  if (file === 'AGENTS.md')
    return `# ${title(dir)} — agent instructions\n\n${marker}\n\n## Read first\n\n- <the documents to read before changing this folder>\n\n## Rules\n\n- <the check or skill that governs this folder>\n`
  return `# ${title(dir)}\n\n${marker}\n\n## What this is\n\n<what this folder is, its layer and its public surface>\n\n## Where to start\n\n- <the entry point a reader opens first>\n`
}

/** `pnpm folders [--check]`. Returns the exit code; writes nothing under `--check`. */
export function runFoldersCli(argv: string[], root = process.cwd()): number {
  const config = readFoldersConfig(root)
  if (!config) {
    console.error(`folder-docs: ${'folders.config.json'} not found under ${root}`)
    return 1
  }
  const todo = folderTargets(root, config).flatMap(({ dir, requires }) =>
    requires
      .map((file) => ({ dir, file, path: `${dir}/${file}` }))
      .filter(({ path }) => !existsSync(join(root, path))),
  )
  const check = argv.includes('--check')
  for (const { path } of todo) console.log(`${check ? 'would write' : 'wrote'} ${path}`)
  if (check) return todo.length > 0 ? 1 : 0
  for (const { dir, file, path } of todo) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), skeleton(dir, file, config.marker))
  }
  if (todo.length > 0)
    console.log(`${todo.length} skeleton(s); write each one — a stub fails \`pnpm check\` folder-docs.`)
  return 0
}
