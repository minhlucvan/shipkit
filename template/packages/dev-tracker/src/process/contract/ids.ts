import { z } from 'zod'

/** A lowercase kebab slug: a process, knob, guardrail or rule id. */
export const kebabId = z.string().regex(/^[a-z][a-z0-9-]*$/, 'id must be a lowercase kebab slug')

/** A metric id: kebab, or namespaced as a:b or a:b:c (gate:test, root-cause:tool). */
export const metricId = z
  .string()
  .regex(/^[a-z][a-z0-9-]*(:[a-z][a-z0-9-]*)*$/, 'metric id must be kebab or a:b')
