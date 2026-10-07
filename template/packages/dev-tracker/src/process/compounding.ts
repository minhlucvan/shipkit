import { read } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { archived } from '../run/history'
import { type ProcessEvent, readEvents, readSamples, SAMPLES } from './samples'

/**
 * pnpm friction --compounding (add-compounding-knowledge): the per-schema and per-week trend of the repository's own
 * loop. The landed changes and the retro-clean rate come from the archive and the generated journal index; cost,
 * turns, seconds, first-pass and recurrence come from the optimizer's sample log. A number the record does not hold is
 * printed as 'n/a (no data)'; nothing is inferred.
 */
export interface CompoundingSchemaRow {
  schema: string
  landed: number
  clean: number
}

export interface CompoundingWeekRow {
  week: string
  landed: number
  clean: number
  cost: number | null
  turns: number | null
  secs: number | null
  firstPass: number | null
}

export interface CompoundingSampleSummary {
  samples: number
  findings: number
  cost: number | null
  turns: number | null
  secs: number | null
  firstPass: number | null
  recurrence: number | null
}

export interface Compounding {
  schema: CompoundingSchemaRow[]
  weeks: CompoundingWeekRow[]
  sample: CompoundingSampleSummary
}

const INDEX = 'docs/engineering/journal/index.md'
const NA = 'n/a (no data)'

/** The ISO week of a YYYY-MM-DD date, as YYYY-Www. */
export function isoWeek(date: string): string {
  const d = new Date(date + 'T00:00:00Z')
  const day = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - day + 3)
  const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4))
  const fday = (first.getUTCDay() + 6) % 7
  first.setUTCDate(first.getUTCDate() - fday + 3)
  const week = 1 + Math.round((d.getTime() - first.getTime()) / (7 * 24 * 60 * 60 * 1000))
  return d.getUTCFullYear() + '-W' + String(week).padStart(2, '0')
}

interface Landing {
  date: string
  id: string
  schema: string
}

/** The landed changes and their schema, from the generated journal index's month tables (every archived change). */
function indexLandings(root: string): Landing[] {
  const file = join(root, INDEX)
  if (!existsSync(file)) return []
  const out: Landing[] = []
  let month = false
  for (const line of read(file).split('\n')) {
    if (/^## \d{4}-\d{2}\s*$/.test(line)) {
      month = true
      continue
    }
    if (/^## /.test(line)) {
      month = false
      continue
    }
    if (!month || !line.startsWith('|')) continue
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim())
    if (cells.length < 5 || cells[0] === 'Date' || /^[-: ]+$/.test(cells[0] ?? '')) continue
    const link = /^\[\[([^\]]+)\]\]$/.exec(cells[2] ?? '')
    if (!link) continue
    const id = (link[1] ?? '').replace(/^\d{4}-\d{2}-\d{2}-(\d{6}-)?/, '')
    out.push({ date: cells[0] ?? '', id, schema: cells[3] || 'unknown' })
  }
  return out
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** The record, as data: the archive/journal landings and the sample log's measurements. */
export function compounding(root: string): Compounding {
  const retros = new Map(archived(root).map((a) => [a.id, a.retro]))
  const indexed = indexLandings(root)
  const landings = indexed.length
    ? indexed.map((l) => ({ date: l.date, schema: l.schema, clean: (retros.get(l.id) ?? '') === 'clean' }))
    : archived(root).map((a) => ({ date: a.date, schema: a.schema || 'unknown', clean: a.retro === 'clean' }))

  const schemas = new Map<string, { landed: number; clean: number }>()
  const weeks = new Map<string, { landed: number; clean: number }>()
  for (const l of landings) {
    const s = schemas.get(l.schema) ?? { landed: 0, clean: 0 }
    s.landed++
    if (l.clean) s.clean++
    schemas.set(l.schema, s)
    const w = isoWeek(l.date)
    const x = weeks.get(w) ?? { landed: 0, clean: 0 }
    x.landed++
    if (l.clean) x.clean++
    weeks.set(w, x)
  }

  const samples = readSamples(join(root, SAMPLES))
  const findings = readEvents(join(root, SAMPLES)).filter(
    (e): e is Extract<ProcessEvent, { kind: 'finding' }> => e.kind === 'finding',
  )
  const byWeek = new Map<string, { cost: number[]; turns: number[]; secs: number[]; first: number[] }>()
  for (const s of samples) {
    const w = isoWeek(s.at.slice(0, 10))
    const x = byWeek.get(w) ?? { cost: [], turns: [], secs: [], first: [] }
    if (s.metric === 'cost') x.cost.push(s.value)
    else if (s.metric === 'turns') x.turns.push(s.value)
    else if (s.metric === 'secs') x.secs.push(s.value)
    else if (s.metric === 'first-pass') x.first.push(s.value)
    byWeek.set(w, x)
  }
  const pick = (metric: string) => samples.filter((s) => s.metric === metric).map((s) => s.value)
  const landedTotal = landings.length
  const perLanded = (xs: number[]): number | null =>
    xs.length === 0 || landedTotal === 0 ? null : sum(xs) / landedTotal
  const rate = (xs: number[]): number | null => (xs.length === 0 ? null : sum(xs) / xs.length)

  return {
    schema: [...schemas.entries()]
      .map(([schema, v]) => ({ schema, ...v }))
      .sort((a, b) => a.schema.localeCompare(b.schema)),
    weeks: [...new Set([...weeks.keys(), ...byWeek.keys()])].sort().map((week) => {
      const arch = weeks.get(week) ?? { landed: 0, clean: 0 }
      const sm = byWeek.get(week)
      const per = (xs: number[] | undefined) => (xs && arch.landed > 0 ? sum(xs) / arch.landed : null)
      return {
        week,
        landed: arch.landed,
        clean: arch.clean,
        cost: per(sm?.cost),
        turns: per(sm?.turns),
        secs: per(sm?.secs),
        firstPass: rate(sm?.first ?? []),
      }
    }),
    sample: {
      samples: samples.length,
      findings: findings.length,
      cost: perLanded(pick('cost')),
      turns: perLanded(pick('turns')),
      secs: perLanded(pick('secs')),
      firstPass: rate(pick('first-pass')),
      recurrence:
        findings.length === 0 ? null : findings.filter((f) => f.finding.hits >= 2).length / findings.length,
    },
  }
}

const pct = (n: number | null) => (n === null ? NA : (n * 100).toFixed(1) + '%')
const num = (n: number | null) => (n === null ? NA : String(n))
const labelled = (label: string, value: string) => label.padEnd(28) + value

function table(head: string[], rows: string[][]): string {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)))
  const fmt = (r: string[]) =>
    r
      .map((c, i) => (c ?? '').padEnd(widths[i] ?? 0))
      .join('  ')
      .trimEnd()
  return [fmt(head), ...rows.map(fmt)].join('\n')
}

/** The text pnpm friction --compounding prints. Every number comes from compounding(); a gap prints n/a (no data). */
export function compoundingReport(root: string): string {
  const c = compounding(root)
  const landed = c.weeks.reduce((a, w) => a + w.landed, 0)
  return [
    'Compounding',
    '',
    'From openspec/changes/archive and ' +
      INDEX +
      ': ' +
      landed +
      ' landed changes across ' +
      c.schema.length +
      ' schemas and ' +
      c.weeks.length +
      ' ISO weeks.',
    'From ' + SAMPLES + ': ' + c.sample.samples + ' samples, ' + c.sample.findings + ' findings.',
    '',
    'Per schema (landed changes and the retro-clean rate)',
    '',
    table(
      ['schema', 'landed', 'retro-clean'],
      c.schema.map((s) => [s.schema, String(s.landed), pct(s.landed ? s.clean / s.landed : null)]),
    ),
    '',
    'Per week (landed changes and the retro-clean rate; sample metrics are per landed change)',
    '',
    table(
      ['week', 'landed', 'retro-clean', 'cost', 'turns', 'secs', 'first-pass'],
      c.weeks.map((w) => [
        w.week,
        String(w.landed),
        pct(w.landed ? w.clean / w.landed : null),
        num(w.cost),
        num(w.turns),
        num(w.secs),
        pct(w.firstPass),
      ]),
    ),
    '',
    'Sample metrics (' + SAMPLES + ')',
    labelled('cost per landed change', num(c.sample.cost)),
    labelled('turns per landed change', num(c.sample.turns)),
    labelled('seconds per landed change', num(c.sample.secs)),
    labelled('first-pass gate rate', pct(c.sample.firstPass)),
    labelled('recurrence rate', pct(c.sample.recurrence)),
    'A sample carries no schema, so per-schema cost and turns print n/a (no data) until the log records one.',
    'Findings carry no date, so the recurrence rate is over the whole log.',
    '',
  ].join('\n')
}
