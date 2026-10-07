import { BASELINE, measure, type RepoCheck, readBaseline } from '@{{project}}/dev-core'
import type {
  ControllerState,
  Experiment,
  ProcessAction,
  ProcessFinding,
  ProcessManifest,
  Rung,
  Sample,
  Tighten,
  Verdict,
} from './contract'
import { FRICTION_RATCHETS, frictionManifest, roadmapWaveProcess, verifyChangedProcess } from './manifests'
import { createProcessOptimizer } from './optimizer'

/*
 * The loop's controller (adopt-process-optimizer-in-dev-loop): samples and manifests through
 * `createProcessOptimizer()` to findings, one bounded experiment per finding's rung, and the keep or revert the
 * window ends in. It is the only place that decides curate, heal or escalate; `after()` reads its action.
 */

const optimizer = createProcessOptimizer()
const EPOCH = '1970-01-01T00:00:00.000Z'
/** The bounded window an experiment is judged over: two runs and a day, whichever ends first. */
const WINDOW_RUNS = 2
const WINDOW_MS = 24 * 60 * 60 * 1000
const MIN_DELTA_PCT = 5

const manifests = (baseline: Record<string, number>): ProcessManifest[] => [
  verifyChangedProcess,
  frictionManifest(baseline),
  roadmapWaveProcess,
]

/** The manifest a process id names. */
export function manifestFor(
  process: string,
  baseline: Record<string, number> = {},
): ProcessManifest | undefined {
  return manifests(baseline).find((manifest) => manifest.id === process)
}

/**
 * Every sample the loop has, evaluated through the optimizer. A process with no samples is skipped, so an empty
 * friction baseline cannot fire a rule. `prior` carries a finding's hit count across passes.
 */
export function observe(
  samples: Sample[],
  prior: ProcessFinding[] = [],
  baseline: Record<string, number> = {},
): { findings: ProcessFinding[]; tighten: Tighten[] } {
  const findings: ProcessFinding[] = []
  const tighten: Tighten[] = []
  for (const manifest of manifests(baseline)) {
    const mine = samples.filter((sample) => sample.process === manifest.id)
    if (mine.length === 0) continue
    const result = optimizer.evaluate(
      manifest,
      mine,
      prior.filter((finding) => finding.process === manifest.id),
    )
    findings.push(...result.findings)
    tighten.push(...result.tighten)
  }
  return { findings, tighten }
}

export interface ActionOptions {
  failedRun?: { process: string; run: string } | undefined
  budget?: number | undefined
  escalateAtHits?: number | undefined
  curateAt?: number | undefined
}

/** The controller's next move, with the loop's small budget policy. */
export function actionFor(
  findings: ProcessFinding[],
  experiments: Array<Experiment & { verdict?: Verdict }>,
  options: ActionOptions = {},
): ProcessAction {
  const state: ControllerState = {
    findings,
    experiments,
    budget: { remaining: options.budget ?? 10 },
    escalateAtHits: options.escalateAtHits ?? 3,
    curateAt: options.curateAt ?? 1,
  }
  if (options.failedRun) state.failedRun = options.failedRun
  return optimizer.next(state)
}

/** One experiment per finding and rung: the id is the fingerprint and the rung, so a second start is the same one. */
export function startExperiment(finding: ProcessFinding, rung: Rung, startedAt: string): Experiment {
  return {
    id: finding.fingerprint + '#' + rung,
    process: finding.process,
    finding: finding.fingerprint,
    rung,
    change: { ref: finding.rule + ' on ' + finding.metric },
    hypothesis: { metric: finding.metric, minDeltaPct: MIN_DELTA_PCT, runs: WINDOW_RUNS },
    startedAt,
    deadline: new Date(Date.parse(startedAt) + WINDOW_MS).toISOString(),
    breaches: [],
  }
}

/** The optimizer judges the window: too few runs is pending, a guardrail breach or a real move decides keep or revert. */
export function judgeExperiment(
  experiment: Experiment,
  before: Sample[],
  after: Sample[],
  now: string,
): Verdict {
  const manifest = manifestFor(experiment.process)
  if (!manifest) throw new Error('unknown process ' + experiment.process)
  return optimizer.judge(experiment, manifest, before, after, now)
}

/**
 * What a verdict leaves behind: a keep on a ratchet metric tightens its baseline, and anything else is only the
 * verdict. The revert path itself is `guardLearn`, which undoes a weakening `chore(learn)` commit.
 */
export function settle(
  experiment: Experiment,
  verdict: Verdict,
  ratchetBaseline?: number,
): { verdict: Verdict; tighten?: Tighten } {
  if (verdict.kind !== 'keep' || verdict.after === undefined || ratchetBaseline === undefined)
    return { verdict }
  const ratchet = FRICTION_RATCHETS.find((entry) => entry.metric === experiment.hypothesis.metric)
  if (!ratchet) return { verdict }
  return {
    verdict,
    tighten: {
      process: experiment.process,
      rule: ratchet.rule,
      metric: ratchet.metric,
      from: ratchetBaseline,
      to: verdict.after,
    },
  }
}

/**
 * The friction check's body: the committed baseline in, the measured numbers through the `verify` manifest's
 * ratchet rules, the findings out. A missing baseline is its own message; the strings are the check's warning.
 */
export function frictionFindings(root: string, registry: RepoCheck[]): string[] {
  const baseline = readBaseline(root)
  const now = measure(root, registry)
  const values: Record<string, number> = {}
  const out: string[] = []
  for (const ratchet of FRICTION_RATCHETS) {
    const entry = baseline[ratchet.key]
    if (!entry) {
      out.push(ratchet.key + ' has no baseline; run pnpm friction --update.')
      continue
    }
    values[ratchet.key] = entry.value
  }
  const samples: Sample[] = FRICTION_RATCHETS.filter((ratchet) => values[ratchet.key] !== undefined).map(
    (ratchet) => ({
      process: 'verify',
      run: 'check',
      metric: ratchet.metric,
      value: now[ratchet.key],
      at: EPOCH,
    }),
  )
  const { findings } = optimizer.evaluate(frictionManifest(values), samples, [])
  for (const finding of findings) {
    const ratchet = FRICTION_RATCHETS.find((entry) => entry.metric === finding.metric)
    if (!ratchet) continue
    out.push(
      ratchet.key +
        ' rose from ' +
        values[ratchet.key] +
        ' to ' +
        finding.value +
        '. Remove something, or pnpm friction --raise ' +
        ratchet.key +
        ' --reason \"<why>\" (' +
        BASELINE +
        ').',
    )
  }
  return out
}
