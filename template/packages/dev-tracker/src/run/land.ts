import { read } from '@{{project}}/dev-core'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { RootCause } from '../process/contract'
import { appendSamples, retroSample, SAMPLES } from '../process/samples'
import { changeEvidence, designGaps } from '../roadmap/change-state'
import { derive } from '../roadmap/derive'
import { closeFindings } from '../roadmap/findings'
import { roadmapNotes, str } from '../roadmap/notes'
import { generatedFiles } from './build'
import { ARCHIVE, ARCHIVED_AT, recordArchivedAt } from './history'

export interface LandOptions {
  /** Archives the change; the CLI passes `openspec archive <id> -y`, tests a stub that moves the directory. */
  archive: (change: string) => void
  /** The files the change's diff touches, for the design proof (`designGaps`); the CLI reads them from the repo, a test passes a list. */
  changedFiles?: () => string[]
  today?: string
  /** The archive time to record; the default is the wall clock, a test passes a fixed one. */
  now?: () => Date
}

export interface LandResult {
  ok: boolean
  missing: string[]
  done: string[]
  /**
   * The repo-relative paths to stage for this land: what it moved or rewrote, plus every generated view — a first
   * build of a new generated tree is untracked, so listing only the rewritten ones would leave it behind.
   */
  paths: string[]
}

const ROADMAP = 'docs/product/roadmap'
const FEATURES = 'docs/product/features'

/** Set `status:` (and `updated:`) in a note's frontmatter; true when the file changed. */
function setStatus(file: string, status: string, today: string): boolean {
  if (!existsSync(file)) return false
  const text = read(file)
  if (new RegExp(`^status: ${status}$`, 'm').test(text)) return false
  writeFileSync(
    file,
    text.replace(/^status: .*$/m, `status: ${status}`).replace(/^updated: .*$/m, `updated: ${today}`),
  )
  return true
}

/**
 * The OpenSpec CLI's own verdict on a change, or nothing when it validates. `pnpm verify` runs this and `pnpm check`
 * does now too; the lander is the last place a change passes, and it accepted one that `verify` would have refused.
 */
function invalid(root: string, change: string): string[] {
  // Only a project with schemas can be validated: the CLI resolves a change against them, and a root without them (a test
  // fixture) has nothing to resolve against, so it is not judged.
  if (!existsSync(join(root, 'openspec/schemas'))) return []
  const bin = join(root, 'node_modules/.bin/openspec')
  const run = spawnSync(existsSync(bin) ? bin : 'openspec', ['validate', change, '--strict'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, OPENSPEC_TELEMETRY: '0' },
  })
  // A root with no CLI — a test fixture — cannot be judged: refuse nothing, because a land in the real repository always
  // has one, and a spawn that never started is not a verdict on the change.
  if (run.error || run.status === null) return []
  if (run.status === 0) return []
  const first = `${run.stdout ?? ''}\n${run.stderr ?? ''}`
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.includes('[ERROR]'))
  return [
    `the change does not validate: ${(first ?? 'openspec validate refused it').replace(/^✗\s*/, '')} — a land archives what verify would refuse`,
  ]
}

/**
 * Whether the working tree has anything uncommitted. `changedSinceChange` appends `git diff --name-only HEAD` and the
 * untracked files, so a land run before a commit reads every pending file as this change's diff and refuses boards the
 * change never touched. `AGENTS.md` says to commit first; this says so when it is not done.
 */
function dirty(root: string): boolean {
  const run = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' })
  return run.status === 0 && run.stdout.trim() !== ''
}

/** The body of a change's `## Retro`, stopping at the next `## ` heading outside a fence. */
function retroBody(verification: string): string {
  const start = /^## Retro\b[^\n]*\n/m.exec(verification)
  if (!start) return ''
  const out: string[] = []
  let fenced = false
  for (const line of verification.slice(start.index + start[0].length).split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    else if (!fenced && /^## /.test(line)) break
    out.push(line)
  }
  return out.join('\n')
}

const RETRO_PROBLEM = /^- \*\*What went wrong or was reworked:\*\*[ \t]*(.*)$/m
const RETRO_OUTLET = /^- \*\*Outlets?:\*\*[ \t]*(.*)$/m
const RETRO_OUTLET_WORD = /\b(process|knowledge|asset|clean)\b/i

/**
 * The retro outlet rule (add-compounding-knowledge): a `## Retro` that names a problem must declare where it
 * lands — `process`, `knowledge`, `asset` — or be `retro: clean`. Only the active change is judged: the
 * archive holds legacy retros with no outlet, and a record is not a claim.
 */
function retroGaps(root: string, change: string): string[] {
  const file = join(root, 'openspec/changes', change, 'verification.md')
  if (!existsSync(file)) return []
  const body = retroBody(read(file))
  if (/^\s*retro:\s*clean/im.test(body)) return []
  const problem = (RETRO_PROBLEM.exec(body)?.[1] ?? '').trim()
  if (!problem || problem.startsWith('<') || /^none\.?$/i.test(problem)) return []
  const outlet = (RETRO_OUTLET.exec(body)?.[1] ?? '').trim()
  if (outlet && !outlet.startsWith('<') && RETRO_OUTLET_WORD.test(outlet)) return []
  return [
    'verification.md: the ## Retro names a problem but declares no outlet; add "- **Outlet:** process | knowledge | asset" (or write "retro: clean")',
  ]
}

const RETRO_CAUSE = /^- \*\*Root cause:\*\*[ \t]*(.*)$/m

/** The retro's root cause in the optimizer's vocabulary, or '' when it names none. */
function retroCause(root: string, change: string): RootCause | '' {
  const file = join(root, 'openspec/changes', change, 'verification.md')
  if (!existsSync(file)) return ''
  const parsed = RootCause.safeParse((RETRO_CAUSE.exec(retroBody(read(file)))?.[1] ?? '').trim())
  return parsed.success ? parsed.data : ''
}

/** What stops `change` from landing, or nothing. */
function blockers(root: string, change: string, changed: () => string[], _now: Date): string[] {
  const ev = changeEvidence(root, change)
  if (ev.location === 'none') return [`no OpenSpec change named ${change}`]
  if (ev.location === 'archived') return []
  return [
    ...invalid(root, change),
    ...(dirty(root)
      ? [
          "the working tree has uncommitted files; wave:land reads them as this change's diff, so it refuses boards the change never touched — commit first",
        ]
      : []),
    ...ev.open.map((t) => `open task: ${t}`),
    ...ev.gaps,
    ...retroGaps(root, change),
    ...(ev.blocked ? ['blocked.md exists: the change is parked, not finished'] : []),
    ...designGaps(root, change, changed()),
  ]
}

/**
 * `pnpm wave:land`: archive a finished change, mark its roadmap note done, move its features to shipped (or
 * in-progress while another of their changes is open) and rebuild the tracker. Never commits; a second run is a no-op.
 */
export function landChange(root: string, change: string, o: LandOptions): LandResult {
  const now = o.now?.() ?? new Date()
  const today = o.today ?? now.toISOString().slice(0, 10)
  const missing = blockers(root, change, o.changedFiles ?? (() => []), now)
  if (missing.length) return { ok: false, missing, done: [], paths: [] }
  const done: string[] = []
  const paths: string[] = []
  if (changeEvidence(root, change).location === 'active') {
    // Read the retro before the archive moves the directory out from under it.
    const cause = retroCause(root, change)
    o.archive(change)
    done.push(`archived ${change}`)
    const dir = readdirSync(join(root, ARCHIVE)).find(
      (n) => n.endsWith(`-${change}`) && existsSync(join(root, ARCHIVE, n, '.openspec.yaml')),
    )
    if (dir) {
      recordArchivedAt(root, dir, now.toISOString())
      done.push(`recorded the archive time of ${dir}`)
    }
    paths.push(`openspec/changes/${change}`, ARCHIVE, ARCHIVED_AT, 'openspec/specs')
    // The retro's root cause becomes a `root-cause:<cause>` sample, so a recurrence is measurable (PO3's log).
    if (cause)
      appendSamples(join(root, SAMPLES), [retroSample('roadmap-wave', change, cause, 1, now.toISOString())])
  }
  for (const p of closeFindings(root, change, today)) {
    done.push(`${p}: done`)
    paths.push(p)
  }
  const note = roadmapNotes(root, 'rm-').find((n) => str(n.change) === change)
  if (note && setStatus(join(root, ROADMAP, `${note.name}.md`), 'done', today)) {
    done.push(`${note.name}: done`)
    paths.push(`${ROADMAP}/${note.name}.md`)
  }
  const t = derive(root)
  const row = t.changes.find((c) => c.change === change)
  for (const f of row?.features ?? []) {
    const all = t.changes.filter((c) => c.features.includes(f))
    const status = all.every((c) => c.status === 'done') ? 'shipped' : 'in-progress'
    if (setStatus(join(root, FEATURES, `${f}.md`), status, today)) {
      done.push(`${f}: ${status}`)
      paths.push(`${FEATURES}/${f}.md`)
    }
  }
  const generated = generatedFiles(root)
  for (const [p, body] of Object.entries(generated)) {
    const file = join(root, p)
    if (existsSync(file) && read(file) === body) continue
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, body)
    done.push(`rebuilt ${p}`)
  }
  paths.push(...Object.keys(generated))
  return { ok: true, missing: [], done, paths }
}
