import type { Tracker } from '../roadmap/types'
import { claudeArgs, type RunKind, type Step } from './run'

/**
 * The team driver's decisions, kept as data and pure functions: who may write where, when a scout runs, what is
 * merged and what is rejected, and when a groom is due. The process work (worktrees, child sessions, git) lives in
 * `roadmap-cli.ts`; nothing here touches the filesystem, so the tests exercise the decisions directly.
 */

export type TeamRole = 'product-owner' | 'designer' | 'qa-engineer'

interface Lane {
  lens: 'product' | 'design' | 'qa'
  /** The allow list, then `!`-prefixed denies. `**` crosses folders, `*` stays inside one. */
  globs: string[]
  /** Run a scout every this many waves. */
  cadence: number
  /** The scout session's `--max-budget-usd`. */
  budget: number
  model: string
}

/** One lane table, in code; the role files under `.claude/agents/` describe the same lanes. */
export const LANES: Record<TeamRole, Lane> = {
  'product-owner': {
    lens: 'product',
    cadence: 3,
    budget: 5,
    model: 'inherit',
    globs: [
      'docs/product/**',
      '!docs/product/roadmap/**',
      'docs/product/findings/fnd-product-*',
      'findings/fnd-product-*',
      '!docs/product/findings/fnd-design-*',
      '!docs/product/findings/fnd-qa-*',
      '!findings/fnd-design-*',
      '!findings/fnd-qa-*',
    ],
  },
  designer: {
    lens: 'design',
    cadence: 3,
    budget: 3,
    model: 'inherit',
    globs: [
      'docs/product/design/**',
      'docs/product/findings/fnd-design-*',
      'findings/fnd-design-*',
      '!docs/product/findings/fnd-product-*',
      '!docs/product/findings/fnd-qa-*',
      '!findings/fnd-product-*',
      '!findings/fnd-qa-*',
    ],
  },
  'qa-engineer': {
    lens: 'qa',
    cadence: 3,
    budget: 3,
    model: 'inherit',
    globs: [
      'e2e/features/**',
      'e2e/steps/**',
      'docs/product/findings/fnd-qa-*',
      'findings/fnd-qa-*',
      '!docs/product/findings/fnd-product-*',
      '!docs/product/findings/fnd-design-*',
      '!findings/fnd-product-*',
      '!findings/fnd-design-*',
    ],
  },
}

const META = new Set(['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\'])

/** A lane glob as a regular expression: `**` crosses a folder, `*` does not. */
function toRegExp(pattern: string): RegExp {
  let out = ''
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern.charAt(i)
    if (c === '*') {
      const deep = pattern.charAt(i + 1) === '*'
      if (deep) i++
      out += deep ? '.*' : '[^/]*'
      continue
    }
    out += META.has(c) ? '\\' + c : c
  }
  return new RegExp('^' + out + '$')
}

/** Every path outside the role's globs, in the order given, and nothing for a path inside them. */
export function laneViolations(files: string[], role: TeamRole): string[] {
  const globs = LANES[role].globs
  const allow = globs.filter((g) => !g.startsWith('!'))
  const deny = globs.filter((g) => g.startsWith('!')).map((g) => g.slice(1))
  return files.filter(
    (file) => !allow.some((g) => toRegExp(g).test(file)) || deny.some((g) => toRegExp(g).test(file)),
  )
}

interface Worktree {
  role: TeamRole
  dir: string
  branch: string
  ports: { web: number; api: number }
  /** Run every this many waves until a backoff changes it. */
  cadence: number
  /** `git worktree add -B`, run from the control checkout when the directory is missing. */
  create: string[]
  /** Reset the branch to `main` before every scout session. */
  reset: string[][]
}

const PORT_OFFSETS: Record<TeamRole, number> = { 'product-owner': 100, designer: 200, 'qa-engineer': 300 }

/** One worktree per scout: `workspaces/team/<role>` on branch `team/<role>`, each on its own e2e ports. */
export function teamWorktrees(): Worktree[] {
  return (Object.keys(LANES) as TeamRole[]).map((role) => {
    const dir = 'workspaces/team/' + role
    const branch = 'team/' + role
    const offset = PORT_OFFSETS[role]
    return {
      role,
      dir,
      branch,
      ports: { web: 8787 + offset, api: 8788 + offset },
      cadence: LANES[role].cadence,
      create: ['git', 'worktree', 'add', '-B', branch, dir, 'main'],
      reset: [
        ['git', '-C', dir, 'checkout', '-B', branch, 'main'],
        ['git', '-C', dir, 'reset', '--hard', 'main'],
        ['git', '-C', dir, 'clean', '-fd'],
      ],
    }
  })
}

interface PlanEntry {
  kind: 'scout' | 'groom' | 'wave'
  role?: TeamRole | undefined
  worktree: string
  branch: string
  ports?: { web: number; api: number } | undefined
  command: string[]
}

interface PlanOptions {
  max: number
  waves: number
  mode: string
  budget: number
  threshold: number
  everyWaves: number
  milestone?: string | undefined
  push?: boolean | undefined
}

function planLine(e: PlanEntry): string {
  const who = e.role ? ' ' + e.role : ''
  const ports = e.ports
    ? ' ports=SHIPIT_E2E_WEB_PORT=' + e.ports.web + ',SHIPIT_E2E_API_PORT=' + e.ports.api
    : ''
  return (
    e.kind +
    who +
    ' worktree=' +
    e.worktree +
    ' branch=' +
    e.branch +
    ports +
    '\n  claude ' +
    e.command.join(' ')
  )
}

/**
 * The `--team --dry-run` plan: each scout in its worktree and ports, the serial groom, then the unchanged wave
 * command. Pure: it builds the same `claudeArgs` a real run would, and starts nothing.
 */
export function teamPlan(o: PlanOptions): { entries: PlanEntry[]; lines: string[] } {
  const scouts = teamWorktrees().map(
    (w): PlanEntry => ({
      kind: 'scout',
      role: w.role,
      worktree: w.dir,
      branch: w.branch,
      ports: w.ports,
      command: claudeArgs({
        max: o.max,
        waves: o.waves,
        mode: o.mode,
        budget: LANES[w.role].budget,
        kind: 'scout',
        agent: w.role,
        lens: LANES[w.role].lens,
      }),
    }),
  )
  const groom: PlanEntry = {
    kind: 'groom',
    role: 'product-owner',
    worktree: '.',
    branch: 'main',
    command: claudeArgs({
      max: o.max,
      waves: o.waves,
      mode: o.mode,
      budget: LANES['product-owner'].budget,
      kind: 'groom',
      agent: 'product-owner',
    }),
  }
  const wave: PlanEntry = {
    kind: 'wave',
    worktree: '.',
    branch: 'main',
    command: claudeArgs({
      max: o.max,
      waves: o.waves,
      mode: o.mode,
      budget: o.budget,
      kind: 'wave',
      milestone: o.milestone,
      push: o.push,
    }),
  }
  const entries = [...scouts, groom, wave]
  return { entries, lines: entries.map(planLine) }
}

/** A branch is merged `--no-ff` only when it stays inside its lane and `pnpm check` passed; else it is rejected. */
export function mergeDecision(i: { role: TeamRole; branch: string; files: string[]; checkPassed: boolean }): {
  action: 'merge' | 'reject'
  reason: string
  command: string[] | null
} {
  const outside = laneViolations(i.files, i.role)
  if (outside.length > 0)
    return { action: 'reject', reason: 'left its lane: ' + outside.join(', '), command: null }
  if (!i.checkPassed) return { action: 'reject', reason: 'pnpm check failed in the worktree', command: null }
  return {
    action: 'merge',
    reason: 'inside its lane and pnpm check passed',
    command: ['git', 'merge', '--no-ff', i.branch],
  }
}

/** A groom is due when the `new` findings reach the threshold, or every few waves regardless. */
export function groomDue(i: {
  newFindings: number
  sinceGroom: number
  threshold: number
  everyWaves: number
}): boolean {
  return i.newFindings >= i.threshold || i.sinceGroom >= i.everyWaves
}

/** The step after a wave: a groom when one is due, else the wave loop's own next step, with the groom clock. */
export function teamStep(i: {
  current: Step
  next: Step
  team: boolean
  newFindings: number
  sinceGroom: number
  moved: boolean
  threshold: number
  everyWaves: number
}): { step: Step; sinceGroom: number } {
  const due =
    i.team &&
    i.current === 'wave' &&
    i.next === 'wave' &&
    groomDue({
      newFindings: i.newFindings,
      sinceGroom: i.sinceGroom,
      threshold: i.threshold,
      everyWaves: i.everyWaves,
    })
  const step = due ? 'groom' : i.next
  const sinceGroom = step === 'groom' ? 0 : i.sinceGroom + (step === 'wave' && i.moved ? 1 : 0)
  return { step, sinceGroom }
}

/** A scout below the acceptance floor runs half as often: its cadence (every N waves) doubles. */
export function nextCadence(i: { cadence: number; opened: number; accepted: number; floor: number }): number {
  const rate = i.opened <= 0 ? 1 : i.accepted / i.opened
  return rate < i.floor ? i.cadence * 2 : i.cadence
}

/** The `new` findings the tracker counts across every lens; a run is not done while any waits. */
export function waitingFindings(t: Pick<Tracker, 'findings'>): number {
  return (t.findings ?? []).filter((f) => f.status === 'new').reduce((sum, f) => sum + f.count, 0)
}

/** Done only when the tracker is done and no `new` finding waits: the team never completes with a finding open. */
export function teamRunDone(state: RunKind, t: Pick<Tracker, 'findings'>): boolean {
  return state === 'done' && waitingFindings(t) === 0
}

/** One journal line per role session: what it cost and what it opened, got accepted, rejected or shipped. */
export function roleJournalLine(e: {
  at: string
  n: number
  role: TeamRole
  cost?: number | undefined
  opened: number
  accepted: number
  rejected: number
  shipped: number
  cadence: number
}): string {
  return (
    e.at +
    ' [' +
    e.n +
    '] role=' +
    e.role +
    ' cost=' +
    (e.cost ?? '') +
    ' opened=' +
    e.opened +
    ' accepted=' +
    e.accepted +
    ' rejected=' +
    e.rejected +
    ' shipped=' +
    e.shipped +
    ' cadence=' +
    e.cadence
  )
}
