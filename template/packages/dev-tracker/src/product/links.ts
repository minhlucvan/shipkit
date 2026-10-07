import { read, walk } from '@{{project}}/dev-core'
import { existsSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Every file under `docs/` and the active `openspec/changes/*` that links `[[slug]]` or `[[slug|alias]]`, in
 * frontmatter or body. The archive is history, and a link from it never blocks a rename.
 */
export function linksTo(root: string, slug: string): string[] {
  const re = new RegExp(`\\[\\[${escape(slug)}(\\||\\]\\])`)
  const changes = join(root, 'openspec/changes')
  const active = existsSync(changes)
    ? readdirSync(changes)
        .filter((d) => d !== 'archive')
        .flatMap((d) => walk(join(changes, d)))
    : []
  return [...walk(join(root, 'docs')), ...active]
    .filter((f) => f.endsWith('.md') && re.test(read(f)))
    .map((f) => relative(root, f))
    .sort()
}
