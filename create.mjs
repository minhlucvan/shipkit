#!/usr/bin/env node
/*
 * Instantiate the template into a new project.
 *
 *   node create.mjs <target-dir> --name <project> [--title "<One line>"] [--no-git]
 *
 * The template carries one placeholder in three cases: {{project}} for the package scope and the skill prefix,
 * {{Project}} where a capitalised word reads better, and {{PROJECT}} for environment variables. The script also
 * renames the files and directories that carry the token, so `.agents/skills/{{project}}-router/` becomes
 * `.agents/skills/<name>-router/`.
 *
 * It refuses to write into a directory that already holds files: an instantiation is a create, never a merge.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const TEMPLATE = join(HERE, 'template')
const NAME = /^[a-z][a-z0-9-]*$/
/** Files worth rewriting. A binary asset or a lockfile is copied untouched. */
const TEXT = /\.(md|ts|tsx|js|jsx|mjs|cjs|json|jsonc|yaml|yml|css|html|txt|sh|feature)$|\.gitignore$|\.npmrc$|\.gitkeep$/
const SKIP = new Set(['node_modules', '.git', '.turbo', 'dist', '.next', 'reports', '.features-gen'])

function usage(message) {
  if (message) console.error('create: ' + message)
  console.error('usage: node create.mjs <target-dir> --name <project> [--title "<One line>"] [--no-git]')
  process.exit(2)
}

const args = process.argv.slice(2)
const target = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1]?.startsWith('--') !== true)
const value = (flag) => {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : undefined
}
const name = value('--name')
const title = value('--title')
if (!target) usage('no target directory')
if (!name) usage('no --name')
if (!NAME.test(name)) usage('--name must be a lowercase kebab slug, so it can be a package scope')

const dest = resolve(target)
if (existsSync(dest) && readdirSync(dest).length > 0) usage(dest + ' is not empty')

const replace = (text) =>
  text
    .replaceAll('{{project}}', name)
    .replaceAll('{{Project}}', name.charAt(0).toUpperCase() + name.slice(1))
    .replaceAll('{{PROJECT}}', name.toUpperCase().replace(/-/g, '_'))

/** Copy the template, rewriting text files and renaming the paths that carry the token. */
function copy(from, to) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from)) {
    if (SKIP.has(entry)) continue
    const src = join(from, entry)
    const renamed = entry.replaceAll('{{project}}', name)
    const dst = join(to, renamed)
    if (statSync(src).isDirectory()) copy(src, dst)
    else if (TEXT.test(entry)) writeFileSync(dst, replace(readFileSync(src, 'utf8')))
    else cpSync(src, dst)
  }
}

copy(TEMPLATE, dest)

// The one file whose name is not the token: the project's title, when one was given.
if (title) {
  const readme = join(dest, 'README.md')
  if (existsSync(readme))
    writeFileSync(readme, readFileSync(readme, 'utf8').replace('# ' + name, '# ' + title))
}

if (!args.includes('--no-git')) {
  try {
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dest, stdio: 'ignore' })
  } catch {
    console.error('create: git init failed; the project is written, initialise it yourself')
  }
}

const files = readdirSync(dest).length
console.log('created ' + name + ' in ' + relative(process.cwd(), dest) + ' (' + files + ' entries)')
console.log('')
console.log('next:')
console.log('  1. cd ' + relative(process.cwd(), dest))
console.log('  2. pnpm install')
console.log('  3. pnpm lint:fix                     # the formatter reflows around the real name length')
console.log('  4. pnpm build:tracker                # the todo appears in GOAL.md')
console.log('  5. pnpm friction --update            # set the ratchet baseline for this tree')
console.log('  6. pnpm check && pnpm verify         # green before you change anything')
console.log('  7. write the product, then the first change: docs/procedures/proc-change-lifecycle.md')
console.log('  8. pnpm run:roadmap                  # or one wave: pnpm build:tracker --wave')
