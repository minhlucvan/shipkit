import { z } from 'zod'
import { kebabId } from './ids'

/*
 * One measurement, and the closed vocabulary free-text causes map onto. A qualitative cause is the count sample
 * root-cause:<cause>, so it can be aggregated like any other metric.
 */

/** The retro vocabulary from the verification template, as a closed set. */
export const RootCause = z.enum([
  'model',
  'prompt',
  'tool',
  'environment',
  'policy',
  'verification',
  'handoff',
])
export type RootCause = z.infer<typeof RootCause>

const ROOT_CAUSE_PREFIX = 'root-cause:'

/** One numeric measurement of one run. Qualitative evidence is a count of root-cause:<cause>. */
export const Sample = z
  .object({
    process: kebabId,
    run: z.string().min(1),
    step: z.string().min(1).optional(),
    metric: z.string().min(1),
    value: z.number().refine(Number.isFinite, { message: 'value must be finite' }),
    at: z.iso.datetime(),
  })
  .superRefine((sample, ctx) => {
    if (!sample.metric.startsWith(ROOT_CAUSE_PREFIX)) return
    const cause = sample.metric.slice(ROOT_CAUSE_PREFIX.length)
    if (!RootCause.safeParse(cause).success)
      ctx.addIssue({
        code: 'custom',
        path: ['metric'],
        message: 'root cause must be one of ' + RootCause.options.join(', '),
      })
  })
export type Sample = z.infer<typeof Sample>
