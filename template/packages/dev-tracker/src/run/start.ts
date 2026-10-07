import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderBrief } from './brief'

export interface StartOptions {
  /** Creates the OpenSpec change directory; the CLI passes `openspec new change`, tests a stub. */
  create: (change: string, schema: string) => void
  noRoadmap?: boolean
  refresh?: boolean
}

const NO_ROADMAP_SCHEMAS = ['core', 'bugfix']

/** `pnpm wave:start`: create the change and write its brief, refusing what would break the chain. */
export function startChange(root: string, change: string, schema: string, o: StartOptions) {
  const dir = join(root, 'openspec/changes', change)
  const brief = join(dir, 'brief.md')
  const text = renderBrief(root, change)
  if (!text && !o.noRoadmap)
    return {
      ok: false,
      message: `no roadmap note names ${change}: add docs/product/roadmap/rm-${change}.md first, or pass --no-roadmap for a core or bugfix change.`,
    }
  if (!text && !NO_ROADMAP_SCHEMAS.includes(schema))
    return { ok: false, message: `--no-roadmap is allowed only for core and bugfix, not ${schema}.` }
  // An archived change is finished: `--refresh` would re-create its directory and leave a ghost with a brief and no
  // deltas, which is what `spec-validation` and `change-traceability` then refuse. The archive is its record.
  const archived = join(root, 'openspec/changes/archive')
  const held = existsSync(archived)
    ? readdirSync(archived).find((d) => d === change || d.endsWith(`-${change}`))
    : undefined
  if (held)
    return {
      ok: false,
      message: `${change} is archived as openspec/changes/archive/${held}; it is finished, and refreshing it would re-create a change the archive already holds. Open a new change instead.`,
    }
  if (existsSync(brief) && !o.refresh)
    return {
      ok: false,
      message: `${change} already has brief.md; pass --refresh to regenerate it on purpose.`,
    }
  if (!existsSync(dir)) o.create(change, schema)
  if (text) writeFileSync(brief, text)
  return {
    ok: true,
    message: text
      ? `wrote openspec/changes/${change}/brief.md`
      : `created ${change} with no roadmap note; write "Roadmap: none — <reason>" in its proposal.md.`,
  }
}
