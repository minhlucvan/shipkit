import { read } from '@{{project}}/dev-core'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { nextId } from './ids'
import { VAULT } from './vault'

/** Each note type with a template: its folder, file prefix, and whether its name carries the next number. */
export const TYPES: Record<string, { folder: string; prefix: string; numbered?: 'story' | 'adr' }> = {
  competitor: { folder: 'landscape', prefix: 'comp-' },
  decision: { folder: 'decisions', prefix: 'adr-', numbered: 'adr' },
  entity: { folder: 'data-model/entities', prefix: 'entity-' },
  feature: { folder: 'features', prefix: 'feat-' },
  finding: { folder: 'landscape', prefix: '' },
  idea: { folder: 'ideas', prefix: 'idea-' },
  journey: { folder: 'journeys', prefix: 'journey-' },
  milestone: { folder: 'roadmap', prefix: 'milestone-' },
  persona: { folder: 'personas', prefix: '' },
  question: { folder: 'questions', prefix: 'q-' },
  risk: { folder: 'risks', prefix: 'risk-' },
  'roadmap-change': { folder: 'roadmap', prefix: 'rm-' },
  rule: { folder: 'rules', prefix: '' },
  story: { folder: 'stories', prefix: 'us-', numbered: 'story' },
  term: { folder: 'glossary', prefix: 'term-' },
}

const ALIASES: Record<string, string> = { adr: 'decision', rm: 'roadmap-change' }

const humanise = (slug: string) => {
  const s = slug.replace(/-/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/**
 * Write one note from `docs/product/_templates/tpl-<type>.md` with today's dates, the next id and the title. It
 * writes only a new file: it refuses an existing path, and returns the MOC line to add rather than editing the MOC.
 */
export function scaffold(
  root: string,
  typeArg: string,
  slugArg: string,
  opts: { today?: string | undefined; title?: string | undefined } = {},
): { path: string; mocLine: string } {
  const type = ALIASES[typeArg] ?? typeArg
  const spec = TYPES[type]
  if (!spec) throw new Error(`unknown type "${typeArg}"; one of ${Object.keys(TYPES).join(', ')}`)
  const template = join(root, VAULT, '_templates', `tpl-${type}.md`)
  if (!existsSync(template)) throw new Error(`no template ${VAULT}/_templates/tpl-${type}.md`)
  const today = opts.today ?? new Date().toISOString().slice(0, 10)

  const bare = slugArg.replace(new RegExp(`^${spec.prefix}${spec.numbered ? '\\d+-' : ''}`), '')
  const id = spec.numbered ? nextId(root, spec.numbered) : undefined
  const name = id ? `${id.next}-${bare}` : `${spec.prefix}${bare}`
  const path = `${VAULT}/${spec.folder}/${name}.md`
  if (existsSync(join(root, path))) throw new Error(`${path} exists; refusing to overwrite`)

  const title = opts.title ?? humanise(bare)
  let text = read(template)
    .replaceAll('{{title}}', title.replace(/"/g, '\\"'))
    .replaceAll('{{date:YYYY-MM-DD}}', today)
  if (id?.id) text = text.replace(/^id: USx$/m, `id: ${id.id}`)

  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text, { flag: 'wx' })
  return { path, mocLine: `- [[${name}]] — ${title}` }
}
