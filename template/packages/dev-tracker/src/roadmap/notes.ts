import { read, walk } from '@{{project}}/dev-core'
import { basename, join } from 'node:path'
import { parse } from 'yaml'

export type Note = Record<string, unknown> & { name: string; body: string }

const ROADMAP = 'docs/product/roadmap'

/** Frontmatter of every note under the roadmap folder whose file name starts with `prefix`. */
export function roadmapNotes(root: string, prefix: string): Note[] {
  return walk(join(root, ROADMAP))
    .filter((f) => f.endsWith('.md') && basename(f).startsWith(prefix))
    .sort()
    .map((f) => {
      const text = read(f)
      const m = /^---\n([\s\S]*?)\n---/.exec(text)
      const data = (m?.[1] ? parse(m[1]) : {}) as Record<string, unknown>
      return { ...data, name: basename(f, '.md'), body: m ? text.slice(m[0].length) : text }
    })
}

/** `[[a]]` or `a` to `a`; a list of either to a list; anything else to nothing. */
export function links(v: unknown): string[] {
  const one = (s: unknown) =>
    String(s)
      .replace(/^\[\[|\]\]$/g, '')
      .split('|')[0]
      ?.trim() ?? ''
  if (Array.isArray(v)) return v.map(one).filter(Boolean)
  return typeof v === 'string' && v ? [one(v)] : []
}

export const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v))
export const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0)
