import { z } from 'zod'
import { Rung } from './experiment'
import { kebabId, metricId } from './ids'

/*
 * Rules turn samples into findings. A finding carries a fingerprint derived from the process, the rule and the
 * metric only, so a recurrence bumps hits instead of adding a row.
 */

const base = { id: kebabId, metric: metricId, rungs: z.array(Rung).min(1) }

const Limit = z.object({ ...base, kind: z.literal('limit'), limit: z.number() })
const Ratchet = z.object({
  ...base,
  kind: z.literal('ratchet'),
  baseline: z.number(),
  headroom: z.number().nonnegative(),
  reason: z.string().trim().min(1),
})
const Outlier = z.object({
  ...base,
  kind: z.literal('outlier'),
  factor: z.number().gt(1),
  minSamples: z.number().int().min(2),
})
const Trend = z.object({
  ...base,
  kind: z.literal('trend'),
  window: z.number().int().min(2),
  minDeltaPct: z.number().gt(0),
})

/** The four ways a metric can be worse than it should be. */
export const ProcessRule = z.discriminatedUnion('kind', [Limit, Ratchet, Outlier, Trend])
export type ProcessRule = z.infer<typeof ProcessRule>

/** One firing: what fired, on which process and run, and how many times it has now fired. */
export const ProcessFinding = z.object({
  process: kebabId,
  rule: kebabId,
  metric: metricId,
  fingerprint: z.string().min(1),
  value: z.number(),
  threshold: z.number(),
  run: z.string().min(1).optional(),
  evidence: z.array(z.string()),
  hits: z.number().int().min(1),
  rungs: z.array(Rung).min(1),
})
export type ProcessFinding = z.infer<typeof ProcessFinding>

/** A ratchet value on the better side: a proposal to lower (or raise) the baseline, not a finding. */
export const Tighten = z.object({
  process: kebabId,
  rule: kebabId,
  metric: metricId,
  from: z.number(),
  to: z.number(),
})
export type Tighten = z.infer<typeof Tighten>
