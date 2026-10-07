import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Measures } from './friction'
import { walk } from './repo'

export interface Tripwire {
  name: string
  value: number | null
  limit: number
  response: string
  fired: boolean
}

const lines = (text: string) => text.replace(/\n$/, '').split('\n').length

const median = (xs: number[]) => {
  const s = [...xs].sort((a, c) => a - c)
  const m = s.length >> 1
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2
}

/** Mean lines of planning artifacts over the last ten archived changes. */
function ceremony(root: string): number | null {
  const base = join(root, 'openspec/changes/archive')
  if (!existsSync(base)) return null
  const dirs = readdirSync(base)
    .filter((n) => /^\d{4}-\d{2}-\d{2}-/.test(n))
    .sort()
    .slice(-10)
  if (dirs.length === 0) return null
  const total = dirs.reduce(
    (n, d) =>
      n +
      walk(join(base, d))
        .filter((f) => f.endsWith('.md'))
        .reduce((a, f) => a + lines(readFileSync(f, 'utf8')), 0),
    0,
  )
  return Math.round(total / dirs.length)
}

/** Cache-read tokens as a percent of cache-read plus cache-create over the journal, or null with no data. */
function cacheHit(journal: string): number | null {
  let read = 0
  let create = 0
  for (const m of journal.matchAll(/cacheRead=(\d+) cacheCreate=(\d+)/g)) {
    read += Number(m[1])
    create += Number(m[2])
  }
  return read + create === 0 ? null : Math.round((read / (read + create)) * 100)
}

/** Heal and curate sessions' cost as a percent of all sessions' cost over the journal, or null with no cost data. */
function healCurateShare(journal: string): number | null {
  let total = 0
  let side = 0
  for (const m of journal.matchAll(/\[\d+\] (\w+) .*?cost=([\d.]+)/g)) {
    total += Number(m[2])
    if (m[1] === 'heal' || m[1] === 'curate') side += Number(m[2])
  }
  return total === 0 ? null : Math.round((side / total) * 100)
}

/** Friction that depends on the machine or is not measured yet: a value or `null`, and the response that is agreed in advance. */
export function tripwires(root: string, m: Measures, journal = ''): Tripwire[] {
  const gate = [...journal.matchAll(/gate step=test secs=([\d.]+)/g)].map((x) => Number(x[1]))
  const wire = (
    name: string,
    value: number | null,
    limit: number,
    response: string,
    low = false,
  ): Tripwire => ({
    name,
    value,
    limit,
    response,
    fired: value !== null && (low ? value < limit : value > limit),
  })
  return [
    wire('unit gate seconds', gate.length ? median(gate) : null, 60, 'add test-impact selection'),
    wire('boot tokens', m.bootTokens, 15000, 'split or slim the boot path'),
    wire('ceremony lines per change', ceremony(root), 400, 'take the lighter lane'),
    wire(
      'cache hit percent',
      cacheHit(journal),
      70,
      'keep the prompt prefix stable, run sessions back to back, batch prose lessons into the curate pass',
      true,
    ),
    wire(
      'heal and curate cost percent',
      healCurateShare(journal),
      40,
      'consider a smaller model for heal and curate sessions',
    ),
    wire('e2e slice seconds', null, 300, 'shard it or run only the changed journeys'),
    wire('flake rate percent', null, 2, 'quarantine with an owner and an expiry'),
  ]
}
