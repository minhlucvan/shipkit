import type {
  ControllerState,
  Experiment,
  Knob,
  MetricDef,
  ProcessAction,
  ProcessFinding,
  ProcessManifest,
  ProcessOptimizer,
  ProcessRule,
  Rung,
  Sample,
  Tighten,
  Verdict,
} from './contract'
import { ProcessContractError } from './contract'

/*
 * The production ProcessOptimizer: pure and synchronous, no I/O and no clock. `evaluate`, `judge` and `next`
 * are the three calls the port answers; the loop's controller reads only these.
 */

/** The median; an even count is the mean of the middle two. */
export const median = (values: number[]): number => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const left = sorted[mid - 1] as number
  const right = sorted[mid] as number
  return sorted.length % 2 === 0 ? (left + right) / 2 : right
}

/** The p90 by nearest rank. */
export const p90 = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.max(1, Math.ceil(0.9 * sorted.length))
  return sorted[Math.min(sorted.length, rank) - 1] as number
}

export const aggregate = (values: number[], kind: MetricDef['aggregate']): number => {
  if (values.length === 0) return 0
  if (kind === 'median') return median(values)
  if (kind === 'p90') return p90(values)
  return values.reduce((total, value) => total + value, 0) / values.length
}

/** The value a limit or ratchet rule draws the line at. */
const lineFor = (metric: MetricDef, rule: ProcessRule): number | undefined => {
  if (rule.kind === 'limit') return rule.limit
  if (rule.kind === 'ratchet') {
    const ceiling = rule.baseline * (1 + rule.headroom)
    const floor = rule.baseline * (1 - rule.headroom)
    return metric.better === 'lower' ? ceiling : floor
  }
  return undefined
}

const beyond = (metric: MetricDef, value: number, line: number): boolean =>
  metric.better === 'lower' ? value > line : value < line

export function evaluate(
  manifest: ProcessManifest,
  samples: Sample[],
  prior: ProcessFinding[],
): { findings: ProcessFinding[]; tighten: Tighten[] } {
  const findings: ProcessFinding[] = []
  const tighten: Tighten[] = []
  const mine = samples.filter((sample) => sample.process === manifest.id)
  for (const rule of manifest.rules) {
    const metric = manifest.metrics.find((m) => m.id === rule.metric)
    if (!metric) continue
    const runs = mine
      .filter((sample) => sample.metric === rule.metric)
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    if (runs.length === 0) continue
    const values = runs.map((run) => run.value)
    const fingerprint = manifest.id + '|' + rule.id + '|' + rule.metric
    const hits = (prior.find((finding) => finding.fingerprint === fingerprint)?.hits ?? 0) + 1
    const base = {
      process: manifest.id,
      rule: rule.id,
      metric: rule.metric,
      fingerprint,
      hits,
      rungs: rule.rungs,
      evidence: [] as string[],
    }
    if (rule.kind === 'outlier') {
      if (runs.length < rule.minSamples) continue
      const line = rule.factor * median(values)
      for (const run of runs)
        if (beyond(metric, run.value, line))
          findings.push({ ...base, value: run.value, threshold: line, run: run.run })
      continue
    }
    if (rule.kind === 'trend') {
      if (runs.length < rule.window * 2) continue
      const latest = median(runs.slice(-rule.window).map((run) => run.value))
      const previous = median(runs.slice(-rule.window * 2, -rule.window).map((run) => run.value))
      const line =
        metric.better === 'lower'
          ? previous * (1 + rule.minDeltaPct / 100)
          : previous * (1 - rule.minDeltaPct / 100)
      if (beyond(metric, latest, line)) findings.push({ ...base, value: latest, threshold: line })
      continue
    }
    const line = lineFor(metric, rule)
    if (line === undefined) continue
    const value = aggregate(values, metric.aggregate)
    if (beyond(metric, value, line)) findings.push({ ...base, value, threshold: line })
    else if (rule.kind === 'ratchet') {
      const improved = metric.better === 'lower' ? value < rule.baseline : value > rule.baseline
      if (improved)
        tighten.push({
          process: manifest.id,
          rule: rule.id,
          metric: rule.metric,
          from: rule.baseline,
          to: value,
        })
    }
  }
  return { findings, tighten }
}

const RUNG_ORDER: readonly Rung[] = ['knob', 'tool', 'check', 'step']

export function next(state: ControllerState): ProcessAction {
  if (state.failedRun && !state.findings.some((finding) => finding.process === state.failedRun?.process))
    return {
      kind: 'heal',
      process: state.failedRun.process,
      reason: 'failed run ' + state.failedRun.run + ' has no finding',
    }
  if (state.findings.length === 0) return { kind: 'continue', reason: 'no open findings' }
  if (state.experiments.some((experiment) => !experiment.verdict))
    return { kind: 'continue', reason: 'an experiment is pending' }
  for (const finding of state.findings) {
    if (finding.hits >= state.escalateAtHits)
      return {
        kind: 'escalate',
        process: finding.process,
        finding: finding.fingerprint,
        reason: finding.fingerprint + ' reached ' + finding.hits + ' hits',
      }
    const reverts = state.experiments.filter(
      (experiment) => experiment.finding === finding.fingerprint && experiment.verdict?.kind === 'revert',
    ).length
    if (reverts >= 2)
      return {
        kind: 'escalate',
        process: finding.process,
        finding: finding.fingerprint,
        reason: finding.fingerprint + ' was reverted twice',
      }
  }
  if (state.budget.remaining <= 0) return { kind: 'escalate', reason: 'budget exhausted with open findings' }
  for (const finding of state.findings) {
    if (finding.hits >= state.curateAt)
      return {
        kind: 'curate',
        process: finding.process,
        finding: finding.fingerprint,
        reason: finding.fingerprint + ' reached ' + finding.hits + ' hits',
      }
  }
  for (const finding of state.findings) {
    const tried = state.experiments
      .filter((experiment) => experiment.finding === finding.fingerprint)
      .map((e) => e.rung)
    const rung = RUNG_ORDER.find(
      (candidate) => finding.rungs.includes(candidate) && !tried.includes(candidate),
    )
    if (rung)
      return {
        kind: 'experiment',
        process: finding.process,
        finding: finding.fingerprint,
        rung,
        reason: 'try ' + rung + ' for ' + finding.fingerprint,
      }
  }
  return { kind: 'continue', reason: 'nothing actionable' }
}

const insideBounds = (knob: Knob, value: number | string | boolean): boolean => {
  if (knob.kind === 'enum') return typeof value === 'string' && (knob.values ?? []).includes(value)
  if (knob.kind === 'bool') return typeof value === 'boolean'
  if (typeof value !== 'number') return false
  if (knob.kind === 'int' && !Number.isInteger(value)) return false
  if (knob.min !== undefined && value < knob.min) return false
  if (knob.max !== undefined && value > knob.max) return false
  return true
}

export function judge(
  experiment: Experiment,
  manifest: ProcessManifest,
  before: Sample[],
  after: Sample[],
  now: string,
): Verdict {
  const metric = manifest.metrics.find((m) => m.id === experiment.hypothesis.metric)
  if (!metric)
    throw new ProcessContractError(
      'UnknownMetric',
      'metric ' + experiment.hypothesis.metric + ' is not declared',
    )
  const knob = experiment.change.knob
  if (knob) {
    const declared = manifest.knobs.find((k) => k.id === knob.id)
    if (!declared || !insideBounds(declared, knob.value))
      throw new ProcessContractError('KnobOutOfBounds', 'knob ' + knob.id + ' value is outside its bounds')
  }
  if (experiment.breaches.length > 0)
    return { kind: 'revert', reason: 'guardrail breach: ' + experiment.breaches.join(', ') }
  if (after.length < experiment.hypothesis.runs) {
    if (Date.parse(now) > Date.parse(experiment.deadline))
      return {
        kind: 'escalate',
        reason: 'deadline passed with ' + after.length + ' of ' + experiment.hypothesis.runs + ' runs',
      }
    return { kind: 'pending', reason: 'waiting for ' + experiment.hypothesis.runs + ' runs' }
  }
  const beforeMedian = median(before.map((sample) => sample.value))
  const afterMedian = median(after.map((sample) => sample.value))
  const reference = experiment.change.ref ?? ''
  const strongRung = experiment.rung === 'step' || experiment.rung === 'check'
  const protectedTarget = manifest.guardrails.some(
    (guardrail) => guardrail.kind === 'protected-region' && reference.includes(guardrail.target),
  )
  if (strongRung && protectedTarget)
    return {
      kind: 'revert',
      reason: 'a ' + experiment.rung + ' change touches a protected region',
      before: beforeMedian,
      after: afterMedian,
    }
  const moved = metric.better === 'lower' ? beforeMedian - afterMedian : afterMedian - beforeMedian
  const enough =
    beforeMedian === 0 ? moved > 0 : moved / Math.abs(beforeMedian) >= experiment.hypothesis.minDeltaPct / 100
  if (enough)
    return {
      kind: 'keep',
      reason: 'the ' + metric.id + ' median moved in the better direction',
      before: beforeMedian,
      after: afterMedian,
    }
  return {
    kind: 'revert',
    reason: 'the ' + metric.id + ' median did not move ' + experiment.hypothesis.minDeltaPct + '%',
    before: beforeMedian,
    after: afterMedian,
  }
}

/** The production ProcessOptimizer: pure and synchronous, no I/O and no clock. */
export function createProcessOptimizer(): ProcessOptimizer {
  return { evaluate, judge, next }
}
