import { read, walk } from '@{{project}}/dev-core'
import { basename, dirname, join, relative } from 'node:path'
import { parse } from 'yaml'
import { links, str } from '../roadmap/notes'

export const VAULT = 'docs/product'

export interface VaultNote {
  /** The file name without `.md`: what a `[[link]]` points at. */
  name: string
  /** The folder under `docs/product`, `''` for the vault root. */
  folder: string
  /** The path from the repository root. */
  path: string
  type: string
  status: string
  fm: Record<string, unknown>
  body: string
}

const SKIP = new Set(['_templates', '_bases'])

/** Every note under `docs/product/**` except the templates and bases, with its frontmatter parsed. */
export function vaultNotes(root: string): VaultNote[] {
  const base = join(root, VAULT)
  return walk(base)
    .filter((f) => f.endsWith('.md') && !SKIP.has(relative(base, f).split('/')[0] ?? ''))
    .sort()
    .map((f) => {
      const text = read(f)
      const m = /^---\n([\s\S]*?)\n---/.exec(text)
      let fm: Record<string, unknown> = {}
      try {
        fm = ((m?.[1] ? parse(m[1]) : {}) ?? {}) as Record<string, unknown>
      } catch {
        fm = {}
      }
      const folder = relative(base, dirname(f))
      return {
        name: basename(f, '.md'),
        folder,
        path: relative(root, f),
        type: str(fm.type),
        status: str(fm.status),
        fm,
        body: m ? text.slice(m[0].length) : text,
      }
    })
}

/** The linked names in a frontmatter field, `[[a]]` or a list of them. */
export const field = (n: VaultNote, key: string): string[] => links(n.fm[key])

/** Every `[[name]]` or `[[name|alias]]` in a note's body. */
export const bodyLinks = (n: VaultNote): string[] =>
  [...n.body.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)].map((m) => (m[1] ?? '').trim())

/** A count per key, as a plain object, for text and JSON alike. */
export function tally<T>(xs: T[], key: (x: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const x of xs) {
    const k = key(x) || '(none)'
    out[k] = (out[k] ?? 0) + 1
  }
  return out
}
