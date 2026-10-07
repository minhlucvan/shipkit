import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { frontmatter, walk } from './repo'
import type { RepoCheck } from './types'

export type Metric = 'bootTokens' | 'processDocsLines' | 'warnings' | 'skillDescTokens'
export const METRICS: Metric[] = ['bootTokens', 'processDocsLines', 'warnings', 'skillDescTokens']
export type Measures = Record<Metric, number>

export const BASELINE = 'docs/engineering/friction-baseline.json'

/** What an agent reads to run a wave: the instructions it loads before it can act. */
export const BOOT_FILES = [
  'AGENTS.md',
  'CONTEXT.md',
  'GOAL.md',
  '.agents/skills/{{project}}-router/SKILL.md',
  '.agents/skills/{{project}}-wave/SKILL.md',
  '.agents/skills/{{project}}-run-roadmap/SKILL.md',
]

interface Entry {
  value: number
  reason: string
  since: string
}
type Baseline = Partial<Record<Metric, Entry>>

const lines = (text: string) => text.replace(/\n$/, '').split('\n').length

/** Tokens of every skill description (chars over four, rounded up): the roster an agent carries in every session. */
function skillTokens(root: string): number {
  const dir = join(root, '.agents/skills')
  if (!existsSync(dir)) return 0
  let tokens = 0
  for (const name of readdirSync(dir)) {
    const file = join(dir, name, 'SKILL.md')
    if (!existsSync(file)) continue
    const d = /^description:\s*(.*)$/m.exec(readFileSync(file, 'utf8'))?.[1] ?? ''
    tokens += Math.ceil(d.trim().replace(/^"|"$/g, '').length / 4)
  }
  return tokens
}

/** The ratcheted numbers. Deterministic: no clock, no machine. */
export function measure(root: string, registry: RepoCheck[]): Measures {
  let bytes = 0
  for (const f of BOOT_FILES)
    if (existsSync(join(root, f)))
      bytes += Math.ceil(Buffer.byteLength(readFileSync(join(root, f), 'utf8')) / 4)
  let docs = 0
  for (const dir of ['docs/engineering', 'docs/procedures'])
    for (const file of walk(join(root, dir))) {
      if (!file.endsWith('.md') || file.includes('/journal/')) continue
      const text = readFileSync(file, 'utf8')
      if (frontmatter(text)?.status === 'archived') continue
      docs += lines(text)
    }
  let warnings = 0
  for (const c of registry)
    if (c.mode === 'warn' && c.name !== 'friction') warnings += c.run(root, { generate: false }).length
  return { bootTokens: bytes, processDocsLines: docs, warnings, skillDescTokens: skillTokens(root) }
}

export function readBaseline(root: string): Baseline {
  const file = join(root, BASELINE)
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Baseline) : {}
}

function write(root: string, b: Baseline) {
  mkdirSync(dirname(join(root, BASELINE)), { recursive: true })
  writeFileSync(join(root, BASELINE), `${JSON.stringify(b, null, 2)}\n`)
}

/** Lowers a baseline to the current value, creates a missing one, and never raises one. */
export function update(root: string, registry: RepoCheck[], today = new Date().toISOString().slice(0, 10)) {
  const b = readBaseline(root)
  const m = measure(root, registry)
  const r = { created: [] as Metric[], lowered: [] as Metric[], kept: [] as Metric[] }
  for (const k of METRICS) {
    const e = b[k]
    if (!e) {
      b[k] = { value: m[k], reason: 'baseline created', since: today }
      r.created.push(k)
    } else if (m[k] < e.value) {
      b[k] = { value: m[k], reason: e.reason, since: today }
      r.lowered.push(k)
    } else if (m[k] > e.value) r.kept.push(k)
  }
  write(root, b)
  return r
}

/** The only way up: the baseline becomes the current value, with the reason beside it. */
export function raise(
  root: string,
  registry: RepoCheck[],
  metric: Metric,
  reason: string,
  today = new Date().toISOString().slice(0, 10),
) {
  if (!reason.trim())
    throw new Error(`raising ${metric} needs a reason: pnpm friction --raise ${metric} --reason "<why>"`)
  const b = readBaseline(root)
  b[metric] = { value: measure(root, registry)[metric], reason: reason.trim(), since: today }
  write(root, b)
}
