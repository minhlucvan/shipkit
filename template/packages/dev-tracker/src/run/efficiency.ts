import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export interface Metrics {
  cost?: number | undefined
  secs?: number | undefined
  turns?: number | undefined
  cacheRead?: number | undefined
  cacheCreate?: number | undefined
  text: string
}

export interface Entry extends Omit<Metrics, 'text'> {
  at: string
  n: number
  kind: string
  code: number
  done: number
  tasks: number
  heals: number
  reverted: number
  next: string
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

function parseJson(s: string): Record<string, unknown> | null {
  try {
    const j: unknown = JSON.parse(s)
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Cache-read and cache-create tokens summed over the models of a result, or nothing when it reports none. */
function cacheTokens(j: Record<string, unknown>): { read: number; create: number } | undefined {
  const models = j.modelUsage && typeof j.modelUsage === 'object' ? Object.values(j.modelUsage as object) : []
  let read: number | undefined
  let create: number | undefined
  for (const m of models as Record<string, unknown>[]) {
    const r = num(m.cacheReadInputTokens)
    const c = num(m.cacheCreationInputTokens)
    if (r !== undefined) read = (read ?? 0) + r
    if (c !== undefined) create = (create ?? 0) + c
  }
  return read === undefined && create === undefined ? undefined : { read: read ?? 0, create: create ?? 0 }
}

/** Cost, seconds and turns from a `claude --output-format json` result; blank, with the raw output, when it is not one. */
export function parseResult(output: string): Metrics {
  const lines = output.trim().split('\n')
  const candidates = [output.trim(), ...lines.reverse().filter((l) => l.trim().startsWith('{'))]
  for (const c of candidates) {
    const j = parseJson(c)
    if (!j || !('result' in j || 'total_cost_usd' in j || 'duration_ms' in j)) continue
    const ms = num(j.duration_ms)
    const cache = cacheTokens(j)
    return {
      cost: num(j.total_cost_usd) ?? num(j.cost_usd),
      secs: ms === undefined ? undefined : Math.round(ms / 1000),
      turns: num(j.num_turns),
      cacheRead: cache?.read,
      cacheCreate: cache?.create,
      text: typeof j.result === 'string' ? j.result : output,
    }
  }
  return { text: output }
}

const blank = (v: number | undefined) => (v === undefined ? '' : String(v))

/** One journal line per iteration: what ran, what it cost, how many heals and reverts it needed. */
export function journalLine(e: Entry): string {
  return `${e.at} [${e.n}] ${e.kind} exit=${e.code} done=${e.done} tasks=${e.tasks} heals=${e.heals} reverted=${e.reverted} cost=${blank(e.cost)} secs=${blank(e.secs)} turns=${blank(e.turns)} cacheRead=${blank(e.cacheRead)} cacheCreate=${blank(e.cacheCreate)} next=${e.next}`
}

export function trimJournal(text: string, keep = 50): string {
  return `${text.split('\n').filter(Boolean).slice(-keep).join('\n')}\n`
}

/** Appends a line and keeps the last 50. The journal is local (reports/ is gitignored). */
export function appendJournal(file: string, line: string): void {
  mkdirSync(dirname(file), { recursive: true })
  appendFileSync(file, `${line}\n`)
  writeFileSync(file, trimJournal(readFileSync(file, 'utf8')))
}

/** The tests a vitest run reported as timed out, by the FAIL line they follow. */
export function timedOutTests(output: string): string[] {
  const out: string[] = []
  let last = ''
  for (const line of output.split('\n')) {
    const fail = /^\s*FAIL\s+(?:\|[^|]*\|\s+)?(.+?)\s*$/.exec(line)
    if (fail) last = fail[1] ?? ''
    else if (/timed out in \d+ms/.test(line) && last) out.push(last)
  }
  return out
}

/** Stop rerunning a test that has timed out twice in a wave: the cause is the finding. */
export function timeoutVerdict(timedOut: string[]): { stop: boolean; test?: string | undefined } {
  const seen = new Map<string, number>()
  for (const t of timedOut) {
    const n = (seen.get(t) ?? 0) + 1
    if (n >= 2) return { stop: true, test: t }
    seen.set(t, n)
  }
  return { stop: false }
}
