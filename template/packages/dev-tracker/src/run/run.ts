import type { Tracker } from '../roadmap/types'
import { diagnose } from './diagnose'

export type RunKind = 'done' | 'working' | 'unblock' | 'stalled'

export interface RunState {
  state: RunKind
  reason: string
}

export interface RunOptions {
  milestone?: string | undefined
  max: number
  waves: number
  mode: string
  budget: number
  push?: boolean | undefined
  /** Which session to start: a wave (default), a heal of a failed log, or a curate pass. */
  kind?: Step | undefined
  log?: string | undefined
  /** The team role `claude --agent` runs, for a scout or groom session (`add-team-driver`). */
  agent?: string | undefined
  /** The scout's lens, passed as `/{{project}}-scout --lens <lens>`. */
  lens?: string | undefined
}

export interface Totals {
  done: number
  tasksDone: number
}

/**
 * done: every change is done. working: something is eligible. unblock: work remains, nothing is eligible, but at
 * least one blocker has a route a session can write or ship. stalled: every route ends at the owner.
 */
export function runState(t: Tracker): RunState {
  const left = t.changes.filter((c) => c.status !== 'done')
  if (left.length === 0) return { state: 'done', reason: 'every change is done' }
  if (t.next.length > 0) return { state: 'working', reason: `${t.next.length} eligible` }
  const blockers = diagnose(t)
  if (blockers.length > 0 && blockers.every((b) => b.kind === 'owner'))
    return {
      state: 'stalled',
      reason: `${left.length} not done and none eligible; every route ends at the owner: ${blockers
        .slice(0, 6)
        .map((b) => `${b.change} (${b.reason || 'owner'})`)
        .join(', ')}`,
    }
  const routable = blockers.filter((b) => b.kind !== 'owner')
  return {
    state: 'unblock',
    reason: `${left.length} not done and none eligible; ${routable.length} routable: ${routable
      .slice(0, 6)
      .map((b) => `${b.change} (${b.kind}${b.route ? ` -> ${b.route}` : ''})`)
      .join(', ')}`,
  }
}

const common = (o: RunOptions) => [
  '--permission-mode',
  o.mode,
  '--max-budget-usd',
  String(o.budget),
  '--output-format',
  'json',
]

/** One fresh headless session: ships one wave, heals a failed log, routes the blockers, or curates. Never bypasses permissions. */
export function claudeArgs(o: RunOptions): string[] {
  const ms = o.milestone ? ` --milestone ${o.milestone}` : ''
  const push = o.push ? ' --push' : ''
  const prompt =
    o.kind === 'scout'
      ? `/{{project}}-scout --lens ${o.lens ?? ''}`.trim()
      : o.kind === 'groom'
        ? '/{{project}}-groom'
        : o.kind === 'heal'
          ? `/{{project}}-run-roadmap --heal ${o.log}${push}`
          : o.kind === 'curate'
            ? `/{{project}}-run-roadmap --curate${push}`
            : o.kind === 'unblock'
              ? `/{{project}}-run-roadmap --unblock${push}`
              : `/{{project}}-run-roadmap --waves ${o.waves} --max ${o.max}${ms}${push}`
  const agent = o.agent ? ['--agent', o.agent] : []
  return ['-p', prompt, ...agent, ...common(o)]
}

export type Step = 'wave' | 'heal' | 'curate' | 'unblock' | 'scout' | 'groom'

export type LoopAction = 'continue' | 'curate' | 'escalate'

export interface AfterInput {
  kind: Step
  code: number
  moved: boolean
  tail: string
  heals: number
  maxHeals: number
  /** The controller's action from the samples the loop has read (`continue`, `curate` or `escalate`). */
  action: LoopAction
  /** Why the controller chose it, kept for the stopping line. */
  actionReason?: string
}

export interface After {
  next: Step | 'stop'
  heals: number
  reason: string
}

const UNHEALABLE =
  /credit balance|rate.?limit|usage limit|quota|not logged in|\/login|authentication|budget|\b(401|429)\b/i

/** False for a failure a fresh session cannot repair: auth, rate limit, budget or credit. */
export function healable(tail: string): boolean {
  return !UNHEALABLE.test(tail)
}

/**
 * What the driver does after an iteration. A failed session or a stalled wave is healed by a fresh session, at most
 * `maxHeals` in a row; a wave that moves resets that count. When the controller's finding says `curate`, the next
 * session shrinks what the run has learned; when it says `escalate`, the run stops for a human. There is no cadence:
 * with no finding the action is `continue` and the next session is a wave. An unblock session hands straight back to a
 * wave: the wave it enabled is the progress, not the task count. A curate pass never stops the run.
 */
export function after(i: AfterInput): After {
  const heal = (why: string): After =>
    i.heals < i.maxHeals
      ? { next: 'heal', heals: i.heals + 1, reason: why }
      : { next: 'stop', heals: i.heals, reason: `${why}; ${i.maxHeals} heals in a row did not help` }
  if (i.kind === 'curate') return { next: 'wave', heals: i.heals, reason: '' }
  if (i.kind === 'unblock') {
    if (i.code === 0) return { next: 'wave', heals: i.heals, reason: '' }
    if (!healable(i.tail))
      return {
        next: 'stop',
        heals: i.heals,
        reason: `unblock exited ${i.code}; not healable (auth, rate limit or budget)`,
      }
    return heal(`the unblock session exited ${i.code}`)
  }
  /*
   * A scout or groom session stands beside the wave loop: one that ran hands straight back to the wave, and one that
   * failed is healed like any other session rather than ending the run.
   */
  if (i.kind === 'scout' || i.kind === 'groom') {
    if (i.code === 0) return { next: 'wave', heals: i.heals, reason: '' }
    if (!healable(i.tail))
      return {
        next: 'stop',
        heals: i.heals,
        reason: `${i.kind} exited ${i.code}; not healable (auth, rate limit or budget)`,
      }
    return heal(`the ${i.kind} session exited ${i.code}`)
  }
  if (i.code !== 0) {
    if (!healable(i.tail))
      return {
        next: 'stop',
        heals: i.heals,
        reason: `claude exited ${i.code}; not healable (auth, rate limit or budget)`,
      }
    return heal(`claude exited ${i.code}`)
  }
  if (i.kind === 'heal') return { next: 'wave', heals: i.heals, reason: '' }
  if (!i.moved) return heal('the wave made no progress')
  if (i.action === 'escalate')
    return {
      next: 'stop',
      heals: 0,
      reason: `a finding needs a human: ${i.actionReason ?? 'the controller escalated'}`,
    }
  return i.action === 'curate'
    ? { next: 'curate', heals: 0, reason: i.actionReason ?? '' }
    : { next: 'wave', heals: 0, reason: '' }
}
