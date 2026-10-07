import type { Metric } from '@{{project}}/dev-core'
import type { ProcessManifest } from './contract'

/*
 * The loop's own processes, declared as ProcessManifests (adopt-process-optimizer-in-dev-loop). The rules carry
 * the thresholds the hand-written code held: the outlier on gate:check, the limit on a wave's seconds, and a
 * ratchet on each friction metric. The contract fixtures in @{{project}}/contracts stay test data.
 */

/** The changed-file gate, one median metric per step, with the outlier the old `outliers()` encoded. */
export const verifyChangedProcess: ProcessManifest = {
  id: 'verify-changed',
  title: 'The changed-file gate',
  steps: ['lint', 'typecheck', 'test', 'check', 'specs'],
  metrics: [
    { id: 'gate:lint', unit: 's', better: 'lower', aggregate: 'median' },
    { id: 'gate:typecheck', unit: 's', better: 'lower', aggregate: 'median' },
    { id: 'gate:test', unit: 's', better: 'lower', aggregate: 'median' },
    { id: 'gate:check', unit: 's', better: 'lower', aggregate: 'median' },
    { id: 'gate:specs', unit: 's', better: 'lower', aggregate: 'median' },
  ],
  knobs: [],
  guardrails: [],
  rules: [
    { id: 'outlier-check', metric: 'gate:check', rungs: ['tool'], kind: 'outlier', factor: 2, minSamples: 4 },
  ],
}

/** One roadmap wave, with the wall-clock limit the loop never had. */
export const roadmapWaveProcess: ProcessManifest = {
  id: 'roadmap-wave',
  title: 'One roadmap wave',
  steps: ['plan', 'implement', 'gate', 'land'],
  metrics: [
    { id: 'secs', unit: 's', better: 'lower', aggregate: 'median' },
    { id: 'cost', unit: 'usd', better: 'lower', aggregate: 'median' },
    { id: 'turns', unit: 'count', better: 'lower', aggregate: 'median' },
  ],
  knobs: [],
  guardrails: [],
  rules: [{ id: 'limit-secs', metric: 'secs', rungs: ['step'], kind: 'limit', limit: 900 }],
}

/**
 * The friction ratchet, as data: each metric, the baseline key it reads, its headroom and the rule that carries it.
 * `bootTokens` keeps the 5% headroom the old `TOLERANCE` encoded; the rest are strict.
 */
export const FRICTION_RATCHETS: ReadonlyArray<{
  key: Metric
  metric: string
  rule: string
  unit: string
  headroom: number
  reason: string
}> = [
  {
    key: 'bootTokens',
    metric: 'friction:boot-tokens',
    rule: 'ratchet-boot-tokens',
    unit: 'tokens',
    headroom: 0.05,
    reason: 'GOAL.md legitimately grows with planned work',
  },
  {
    key: 'processDocsLines',
    metric: 'friction:process-docs-lines',
    rule: 'ratchet-process-docs-lines',
    unit: 'lines',
    headroom: 0,
    reason: 'the process an agent follows must not grow silently',
  },
  {
    key: 'warnings',
    metric: 'friction:warnings',
    rule: 'ratchet-warnings',
    unit: 'count',
    headroom: 0,
    reason: 'a warn-mode finding is debt nothing else caps',
  },
  {
    key: 'skillDescTokens',
    metric: 'friction:skill-desc-tokens',
    rule: 'ratchet-skill-desc-tokens',
    unit: 'tokens',
    headroom: 0,
    reason: 'the roster is carried in every session',
  },
]

/**
 * The full gate as the process that ratchets the friction metrics. A metric without a committed baseline gets no
 * rule, so a missing baseline is reported by `frictionFindings`, never as a spurious finding.
 */
export function frictionManifest(baseline: Record<string, number>): ProcessManifest {
  const declared = FRICTION_RATCHETS.filter((ratchet) => baseline[ratchet.key] !== undefined)
  return {
    id: 'verify',
    title: 'The full gate',
    steps: ['lint', 'typecheck', 'test', 'check', 'specs', 'e2e', 'build'],
    metrics: FRICTION_RATCHETS.map((ratchet) => ({
      id: ratchet.metric,
      unit: ratchet.unit,
      better: 'lower' as const,
      aggregate: 'median' as const,
    })),
    knobs: [],
    guardrails: [],
    rules: declared.map((ratchet) => ({
      id: ratchet.rule,
      metric: ratchet.metric,
      rungs: ['knob'] as const,
      kind: 'ratchet' as const,
      baseline: baseline[ratchet.key] ?? 0,
      headroom: ratchet.headroom,
      reason: ratchet.reason,
    })),
  }
}
