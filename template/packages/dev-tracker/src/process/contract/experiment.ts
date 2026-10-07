import { z } from 'zod'
import { kebabId, metricId } from './ids'

/*
 * The experiment side of the process contract: one bounded remedy, the hypothesis it tests, and the verdict the
 * judge returns. Pure data; no clock and no I/O.
 */

/** The remedies, cheapest first. A finding allows the rungs its rule names. */
export const Rung = z.enum(['knob', 'tool', 'check', 'step'])
export type Rung = z.infer<typeof Rung>

/** What the experiment expects: a metric, a minimum move, and a run count. The direction comes from the metric. */
export const Hypothesis = z.object({
  metric: metricId,
  minDeltaPct: z.number().gt(0),
  runs: z.number().int().min(1),
})
export type Hypothesis = z.infer<typeof Hypothesis>

/** One change to one process, at one rung, with the run window it is judged over. */
export const Experiment = z.object({
  id: z.string().min(1),
  process: kebabId,
  /** The fingerprint of the finding that started it. */
  finding: z.string().min(1),
  rung: Rung,
  change: z.object({
    knob: z.object({ id: kebabId, value: z.union([z.number(), z.string(), z.boolean()]) }).optional(),
    ref: z.string().optional(),
  }),
  hypothesis: Hypothesis,
  startedAt: z.iso.datetime(),
  deadline: z.iso.datetime(),
  /** The guardrail ids the change broke; a breach reverts whatever the numbers say. */
  breaches: z.array(z.string().min(1)),
})
export type Experiment = z.infer<typeof Experiment>

/** What the judge decided. Pending waits, escalate hands the finding to a human. */
export const Verdict = z.object({
  kind: z.enum(['keep', 'revert', 'pending', 'escalate']),
  reason: z.string().min(1),
  before: z.number().optional(),
  after: z.number().optional(),
})
export type Verdict = z.infer<typeof Verdict>
