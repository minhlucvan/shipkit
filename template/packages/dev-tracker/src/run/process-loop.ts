import { readBaseline } from '@{{project}}/dev-core'
import type { Experiment, ProcessFinding, Sample, Verdict } from '../process/contract'
import { actionFor, judgeExperiment, observe, settle, startExperiment } from '../process/controller'
import { FRICTION_RATCHETS } from '../process/manifests'
import { appendSamples, readEvents, readSamples, sessionSamples } from '../process/samples'
import { appendJournal } from './efficiency'

/*
 * The loop's process state (adopt-process-optimizer-in-dev-loop): the sample log read back, the experiments
 * carried across sessions, and the controller's calls. It is split out of `roadmap-cli.ts` so that file stays a
 * driver; every number it acts on comes from the samples.
 */

export interface LoopProcess {
  /** Every sample so far through the optimizer; a hit count carries across passes. */
  observe(samples?: Sample[]): ProcessFinding[]
  /** Record one session's cost, seconds and turns in the sample log. */
  session(
    run: string,
    metrics: { cost?: number | undefined; secs?: number | undefined; turns?: number | undefined },
    at: string,
  ): void
  /** The controller's next move; an `experiment` starts the bounded experiment and returns as `curate`. */
  decide(findings: ProcessFinding[]): { action: 'continue' | 'curate' | 'escalate'; reason: string }
  /** Judge pending experiments whose window is met, recording the verdict and any baseline tightening. */
  judge(): void
  /** Observe and name the findings in the journal, for the curate session. */
  curateFindings(): ProcessFinding[]
}

export function createLoopProcess(options: { root: string; samples: string; journal: string }): LoopProcess {
  const { root, samples: samplesFile, journal: journalFile } = options
  const experiments: Array<Experiment & { verdict?: Verdict }> = []
  const recorded = new Set<string>()
  for (const event of readEvents(samplesFile)) {
    if (event.kind === 'experiment') experiments.push(event.experiment)
    else if (event.kind === 'finding') recorded.add(event.finding.fingerprint)
    else if (event.kind === 'verdict') {
      const found = experiments.find((experiment) => experiment.id === event.experiment)
      if (found) found.verdict = event.verdict
    }
  }
  let prior: ProcessFinding[] = []
  const all = () => readSamples(samplesFile)
  const baseline = () =>
    Object.fromEntries(Object.entries(readBaseline(root)).map(([key, entry]) => [key, entry.value]))
  const observeAll = (given?: Sample[]): ProcessFinding[] => {
    const findings = observe(given ?? all(), prior, baseline()).findings
    prior = findings
    return findings
  }
  /** Persist each fingerprint's finding once, so the log is the record and not a recomputation. */
  const record = (findings: ProcessFinding[]): void => {
    const fresh = findings.filter((finding) => !recorded.has(finding.fingerprint))
    if (fresh.length === 0) return
    for (const finding of fresh) recorded.add(finding.fingerprint)
    appendSamples(
      samplesFile,
      fresh.map((finding) => ({ kind: 'finding' as const, finding })),
    )
  }

  return {
    observe: observeAll,
    session: (run, metrics, at) =>
      appendSamples(samplesFile, sessionSamples('roadmap-wave', run, metrics, at)),
    decide: (findings) => {
      record(findings)
      const move = actionFor(findings, experiments, { curateAt: 2, escalateAtHits: 3 })
      if (move.kind === 'escalate') return { action: 'escalate', reason: move.reason }
      const finding = findings.find((candidate) => candidate.fingerprint === move.finding)
      if (move.kind === 'experiment' && finding && move.rung) {
        const experiment = startExperiment(finding, move.rung, new Date().toISOString())
        experiments.push(experiment)
        appendSamples(samplesFile, [{ kind: 'experiment', experiment }])
        return { action: 'curate', reason: move.reason }
      }
      if (move.kind === 'curate') return { action: 'curate', reason: move.reason }
      return { action: 'continue', reason: move.reason }
    },
    judge: () => {
      const samples = all()
      const now = new Date().toISOString()
      for (const experiment of experiments) {
        if (experiment.verdict) continue
        const metric = experiment.hypothesis.metric
        const mine = samples.filter(
          (sample) => sample.process === experiment.process && sample.metric === metric,
        )
        const before = mine.filter((sample) => Date.parse(sample.at) <= Date.parse(experiment.startedAt))
        const after = mine.filter((sample) => Date.parse(sample.at) > Date.parse(experiment.startedAt))
        const verdict = judgeExperiment(experiment, before, after, now)
        if (verdict.kind === 'pending') continue
        experiment.verdict = verdict
        appendSamples(samplesFile, [{ kind: 'verdict', experiment: experiment.id, verdict, at: now }])
        appendJournal(journalFile, `${now} verdict ${experiment.finding} ${verdict.kind}: ${verdict.reason}`)
        const ratchet = FRICTION_RATCHETS.find((entry) => entry.metric === metric)
        const settled = settle(experiment, verdict, ratchet ? baseline()[ratchet.key] : undefined)
        if (settled.tighten) appendSamples(samplesFile, [{ kind: 'tighten', tighten: settled.tighten }])
      }
    },
    curateFindings: () => {
      const findings = observeAll()
      record(findings)
      if (findings.length)
        appendJournal(
          journalFile,
          `${new Date().toISOString()} findings ${findings
            .map((finding) => `${finding.metric}=${finding.value} (${finding.rule}, ${finding.hits} hits)`)
            .join('; ')}`,
        )
      return findings
    },
  }
}
