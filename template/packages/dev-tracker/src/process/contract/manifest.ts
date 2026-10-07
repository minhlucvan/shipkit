import { z } from 'zod'
import { kebabId, metricId } from './ids'
import { ProcessRule } from './rule'

/*
 * What a process declares about itself: its steps, its metrics, the knobs it may turn, the guardrails it may never
 * break, and the rules that turn its samples into findings.
 */

/** A metric, and the better direction that makes "worse" computable for it. */
export const MetricDef = z.object({
  id: metricId,
  unit: z.string().trim().min(1),
  better: z.enum(['lower', 'higher']),
  aggregate: z.enum(['median', 'p90', 'mean', 'rate']),
})
export type MetricDef = z.infer<typeof MetricDef>

/** A tunable with its bounds. The default must lie inside them, or be one of its values. */
export const Knob = z
  .object({
    id: kebabId,
    kind: z.enum(['int', 'number', 'enum', 'bool']),
    min: z.number().optional(),
    max: z.number().optional(),
    values: z.array(z.string().min(1)).optional(),
    default: z.union([z.number(), z.string(), z.boolean()]),
  })
  .superRefine((knob, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', path: ['default'], message })
    if (knob.kind === 'enum') {
      if (!knob.values || knob.values.length === 0) return fail('knob ' + knob.id + ' has no values')
      if (typeof knob.default !== 'string' || !knob.values.includes(knob.default))
        return fail('knob ' + knob.id + ' default is not one of its values')
      return
    }
    if (knob.kind === 'bool') {
      if (typeof knob.default !== 'boolean') return fail('knob ' + knob.id + ' default is not a boolean')
      return
    }
    if (typeof knob.default !== 'number') return fail('knob ' + knob.id + ' default is not a number')
    if (knob.kind === 'int' && !Number.isInteger(knob.default))
      return fail('knob ' + knob.id + ' default is not an integer')
    if (knob.min !== undefined && knob.default < knob.min)
      return fail('knob ' + knob.id + ' default is below its minimum')
    if (knob.max !== undefined && knob.default > knob.max)
      return fail('knob ' + knob.id + ' default is above its maximum')
  })
export type Knob = z.infer<typeof Knob>

/** What a process may never break. A protected region is one a step rung must not touch. */
export const Guardrail = z.object({
  id: kebabId,
  kind: z.enum(['protected-region', 'no-weaken-check', 'net-shrink', 'budget']),
  target: z.string().trim().min(1),
  limit: z.number().optional(),
})
export type Guardrail = z.infer<typeof Guardrail>

/** The whole declaration. Metric ids are unique and every rule names a declared metric. */
export const ProcessManifest = z
  .object({
    id: kebabId,
    title: z.string().trim().min(1),
    steps: z.array(z.string().trim().min(1)).min(1),
    metrics: z.array(MetricDef).min(1),
    knobs: z.array(Knob).default([]),
    guardrails: z.array(Guardrail).default([]),
    rules: z.array(ProcessRule).default([]),
  })
  .superRefine((manifest, ctx) => {
    const ids = new Set<string>()
    manifest.metrics.forEach((metric, i) => {
      if (ids.has(metric.id))
        ctx.addIssue({
          code: 'custom',
          path: ['metrics', i, 'id'],
          message: 'metric ' + metric.id + ' is declared twice',
        })
      ids.add(metric.id)
    })
    manifest.rules.forEach((rule, i) => {
      if (!ids.has(rule.metric))
        ctx.addIssue({
          code: 'custom',
          path: ['rules', i, 'metric'],
          message: 'rule ' + rule.id + ' names the undeclared metric ' + rule.metric,
        })
    })
  })
export type ProcessManifest = z.infer<typeof ProcessManifest>
