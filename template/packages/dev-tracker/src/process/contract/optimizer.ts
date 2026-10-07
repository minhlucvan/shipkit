import { z } from 'zod'
import { Experiment, Rung, Verdict } from './experiment'
import { kebabId } from './ids'
import { ProcessManifest } from './manifest'
import { ProcessFinding, Tighten } from './rule'
import { Sample } from './sample'

/*
 * The port itself: pure and synchronous, no I/O and no clock. Evaluate, judge and next are the three calls every
 * implementation answers.
 */

/** The controller's next move. Experiment carries the rung it picked; escalate names the finding. */
export const ProcessAction = z.object({
  kind: z.enum(['continue', 'heal', 'curate', 'experiment', 'escalate']),
  process: kebabId.optional(),
  finding: z.string().min(1).optional(),
  rung: Rung.optional(),
  reason: z.string().min(1),
})
export type ProcessAction = z.infer<typeof ProcessAction>

/** Everything the controller reads: findings, their experiments, the last failed run and the budget. */
export const ControllerState = z.object({
  findings: z.array(ProcessFinding),
  experiments: z.array(Experiment.extend({ verdict: Verdict.optional() })),
  failedRun: z.object({ process: kebabId, run: z.string().min(1) }).optional(),
  budget: z.object({ remaining: z.number() }),
  escalateAtHits: z.number().int().min(2),
  curateAt: z.number().int().min(1),
})
export type ControllerState = z.infer<typeof ControllerState>

/** The two errors a caller can see from judge. */
export class ProcessContractError extends Error {
  readonly code: 'UnknownMetric' | 'KnobOutOfBounds'

  constructor(code: 'UnknownMetric' | 'KnobOutOfBounds', message: string) {
    super(message)
    this.name = 'ProcessContractError'
    this.code = code
  }
}

/** The port. Pure: the same inputs give the same outputs, and time is passed in. */
export interface ProcessOptimizer {
  evaluate(
    manifest: ProcessManifest,
    samples: Sample[],
    prior: ProcessFinding[],
  ): { findings: ProcessFinding[]; tighten: Tighten[] }
  judge(
    experiment: Experiment,
    manifest: ProcessManifest,
    before: Sample[],
    after: Sample[],
    now: string,
  ): Verdict
  next(state: ControllerState): ProcessAction
}
