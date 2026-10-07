import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Experiment, ProcessFinding, RootCause, Sample, Tighten, Verdict } from './contract'

/*
 * One JSONL log at reports/roadmap-run/samples.jsonl (adopt-process-optimizer-in-dev-loop). It is the record:
 * the numeric samples a run emits, plus the findings, experiments and verdicts the controller writes back. The
 * human journal line is rendered from the same numbers and is never parsed.
 */

export const SAMPLES = 'reports/roadmap-run/samples.jsonl'

/** A controller record: what it found, the experiment it started, the verdict, and a baseline it tightened. */
export type ProcessEvent =
  | { kind: 'finding'; finding: ProcessFinding }
  | { kind: 'experiment'; experiment: Experiment }
  | { kind: 'verdict'; experiment: string; verdict: Verdict; at: string }
  | { kind: 'tighten'; tighten: Tighten }
export type ProcessRecord = Sample | ProcessEvent

/** Appends one JSON object per record. The log is local (reports/ is gitignored). */
export function appendSamples(file: string, records: ProcessRecord[]): void {
  if (records.length === 0) return
  mkdirSync(dirname(file), { recursive: true })
  appendFileSync(file, records.map((record) => JSON.stringify(record)).join('\n') + '\n')
}

/** Every readable record: a torn or malformed line is skipped, not a crash. */
export function readRecords(file: string): ProcessRecord[] {
  let text = ''
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return []
  }
  const out: ProcessRecord[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try {
      out.push(JSON.parse(line) as ProcessRecord)
    } catch {
      continue
    }
  }
  return out
}

const isSample = (record: ProcessRecord): record is Sample => !('kind' in record)
const isEvent = (record: ProcessRecord): record is ProcessEvent => 'kind' in record

/** Just the numeric samples, so metrics never read an event back as a measurement. */
export function readSamples(file: string): Sample[] {
  return readRecords(file).filter(isSample)
}

/** The controller's findings, experiments and verdicts. */
export function readEvents(file: string): ProcessEvent[] {
  return readRecords(file).filter(isEvent)
}

/** One gate step's seconds. */
export function gateSample(process: string, run: string, step: string, secs: number, at: string): Sample {
  return { process, run, step, metric: 'gate:' + step, value: secs, at }
}

/** One session's cost, seconds and turns, each as its own sample; a missing metric is skipped. */
export function sessionSamples(
  process: string,
  run: string,
  metrics: { cost?: number | undefined; secs?: number | undefined; turns?: number | undefined },
  at: string,
): Sample[] {
  const out: Sample[] = []
  const pairs = [
    ['cost', metrics.cost],
    ['secs', metrics.secs],
    ['turns', metrics.turns],
  ] as const
  for (const [metric, value] of pairs) if (value !== undefined) out.push({ process, run, metric, value, at })
  return out
}

/** A retro's root cause as a count, so a recurrence is measurable. */
export function retroSample(
  process: string,
  run: string,
  cause: RootCause,
  count: number,
  at: string,
): Sample {
  return { process, run, metric: 'root-cause:' + cause, value: count, at }
}
