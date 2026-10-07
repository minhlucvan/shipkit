import { argValue } from '@{{project}}/dev-core'
import { type ChildProcess, execFileSync, spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync } from 'node:fs'
import { totalmem } from 'node:os'
import { join } from 'node:path'
import { derive } from '../roadmap/derive'
import { appendJournal, journalLine, type Metrics, parseResult } from './efficiency'
import { guardLearn } from './learn-guard'
import { createLoopProcess } from './process-loop'
import {
  availableMemBytes,
  cleanupLogs,
  pruneWorktrees,
  reapServers,
  resourceVerdict,
} from './resources/resources'
import { after, claudeArgs, type RunOptions, runState, type Step, type Totals } from './run'

/**
 * The headless agent the driver starts, one session per wave. It defaults to Claude Code; a harness that is
 * not Claude Code sets {{PROJECT}}_AGENT_CMD to a wrapper that accepts the same flags (-p <prompt>,
 * --permission-mode, --max-budget-usd, --output-format json), so the flags the driver passes stay meaningful.
 */
function agentCommand(): string {
  return process.env['{{PROJECT}}_AGENT_CMD']?.trim() || 'claude'
}

import {
  LANES,
  mergeDecision,
  nextCadence,
  roleJournalLine,
  teamPlan,
  teamRunDone,
  teamStep,
  teamWorktrees,
  waitingFindings,
} from './team'

/**
 * `pnpm run:roadmap` — ships the roadmap unattended: a fresh headless agent session per wave, until the
 * tracker says done or stalled. A failed or stalled session is healed by one more fresh session (at most
 * `--max-heals` in a row); when nothing is eligible but a blocker has a route, an unblock session writes the route
 * and the missing backlog item (at most `--max-unblocks` in a row) and the next wave ships it; when the controller's
 * findings call for it, a curate session shrinks what the run has learned; a `chore(learn)` commit that weakens a
 * guardrail is reverted. With `--push` each session pushes its current branch to origin after every commit;
 * otherwise nothing is pushed. Logs and a journal under `reports/roadmap-run/`.
 *
 * It returns the exit code; the shim under `scripts/` exits with it (`add-dev-tracker-package`).
 */
export function runRoadmapMain(root: string, args: string[]): number {
  const flag = (n: string) => args.includes(n)
  const value = (n: string, d: string) => argValue(args, n) ?? d

  const opts = {
    milestone: value('--milestone', '') || undefined,
    max: Number(value('--max', '3')),
    waves: 1,
    mode: value('--permission-mode', 'auto'),
    budget: Number(value('--budget-usd', '10')),
    push: flag('--push'),
  }
  const iterations = Number(value('--iterations', '500'))
  const pause = Number(value('--pause', '5'))
  const minFreeMb = Number(value('--min-free-mb', '2048'))
  const keepLogDays = Number(value('--keep-logs-days', '3'))
  const maxHeals = Number(value('--max-heals', '2'))
  const maxUnblocks = Number(value('--max-unblocks', '2'))
  const team = flag('--team')
  const groomThreshold = Number(value('--groom-threshold', '3'))
  const groomEvery = Number(value('--groom-every', '5'))
  const acceptanceFloor = Number(value('--acceptance-floor', '0.5'))
  const logDir = join(root, 'reports/roadmap-run')
  const teamDir = join(logDir, 'team')
  const journalFile = join(logDir, 'journal.md')
  const samplesFile = join(logDir, 'samples.jsonl')
  const timeoutsFile = join(logDir, 'timeouts.txt')
  const totals = (): Totals => {
    const t = derive(root).totals
    return { done: t.done, tasksDone: t.tasksDone }
  }
  const head = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  const show = (a: string[]) => a.map((x) => (x.includes(' ') ? JSON.stringify(x) : x)).join(' ')

  /** Reap what a wave leaves behind: design dev servers, stale worktrees, old driver logs. */
  function tidy() {
    reapServers()
    pruneWorktrees(root)
    cleanupLogs(logDir, new Date(), keepLogDays)
  }

  function once(
    i: number,
    kind: Step,
    failedLog = '',
    extra: Partial<RunOptions> = {},
  ): { code: number; log: string; tail: string; m: Metrics } {
    mkdirSync(logDir, { recursive: true })
    const log = join(logDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${i}-${kind}.log`)
    const command = agentCommand()
    const a = claudeArgs({ ...opts, kind, log: failedLog, ...extra })
    console.log(`[${i}] ${kind}: ${command} ${show(a)}\n    log: ${log}`)
    if (flag('--dry-run')) return { code: 0, log, tail: '', m: { text: '' } }
    const fd = openSync(log, 'w')
    const r = spawnSync(command, a, { cwd: root, stdio: ['ignore', fd, fd] })
    const m = parseResult(readFileSync(log, 'utf8'))
    const lines = m.text.trim().split('\n')
    console.log(`    exit ${r.status ?? r.signal}\n${lines.slice(-6).join('\n').replace(/^/gm, '    | ')}`)
    return { code: r.status ?? 1, log, tail: lines.slice(-40).join('\n'), m }
  }

  const loop = createLoopProcess({ root, samples: samplesFile, journal: journalFile })

  const teamChildren = new Map<string, { child: ChildProcess; log: string }>()
  const teamStarted = new Map<string, number>()
  const teamCadence: Record<string, number> = {}

  /** Create or reset every scout worktree to `main` before a session. */
  function ensureTeamWorktrees(): ReturnType<typeof teamWorktrees> {
    const all = teamWorktrees()
    for (const w of all) {
      if (existsSync(join(root, w.dir))) {
        for (const cmd of w.reset) spawnSync(cmd[0] ?? 'git', cmd.slice(1), { cwd: root, stdio: 'ignore' })
        continue
      }
      spawnSync(w.create[0] ?? 'git', w.create.slice(1), { cwd: root, stdio: 'ignore' })
    }
    return all
  }

  /** Start each scout on its cadence, beside the wave loop: its own worktree, branch and e2e port offset. */
  function startTeamScouts(all: ReturnType<typeof teamWorktrees>, i: number): void {
    for (const w of all) {
      if (teamChildren.has(w.role)) continue
      const last = teamStarted.get(w.role)
      if (last !== undefined && i - last < (teamCadence[w.role] ?? w.cadence)) continue
      mkdirSync(teamDir, { recursive: true })
      for (const cmd of w.reset) spawnSync(cmd[0] ?? 'git', cmd.slice(1), { cwd: root, stdio: 'ignore' })
      const log = join(teamDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${w.role}.log`)
      const a = claudeArgs({
        ...opts,
        kind: 'scout',
        agent: w.role,
        lens: LANES[w.role].lens,
        budget: LANES[w.role].budget,
      })
      const fd = openSync(log, 'w')
      const command = agentCommand()
      const child = spawn(command, a, {
        cwd: join(root, w.dir),
        stdio: ['ignore', fd, fd],
        env: {
          ...process.env,
          SHIPIT_E2E_WEB_PORT: String(w.ports.web),
          SHIPIT_E2E_API_PORT: String(w.ports.api),
        },
      })
      closeSync(fd)
      teamChildren.set(w.role, { child, log })
      teamStarted.set(w.role, i)
      console.log(`[${i}] scout ${w.role}: worktree ${w.dir} ports ${w.ports.web}/${w.ports.api}
    log: ${log}`)
    }
  }

  /** What a role has opened, got accepted, rejected and shipped, from the tracker's finding counts. */
  function roleStats(lens: string) {
    const mine = (derive(root).findings ?? []).filter((f) => f.lens === lens)
    const count = (status: string) => mine.filter((f) => f.status === status).reduce((s, f) => s + f.count, 0)
    return {
      opened: mine.reduce((s, f) => s + f.count, 0),
      accepted: count('accepted'),
      rejected: count('rejected'),
      shipped: count('done'),
    }
  }

  /** Lane-check each finished branch, run `pnpm check` in its worktree, merge `--no-ff` or reject with a journal line. */
  function harvestTeam(all: ReturnType<typeof teamWorktrees>, i: number): void {
    for (const w of all) {
      const running = teamChildren.get(w.role)
      if (running?.child.exitCode === null) continue
      const ahead = spawnSync('git', ['rev-list', '--count', `main..${w.branch}`], {
        cwd: root,
        encoding: 'utf8',
      })
      if (Number((ahead.stdout ?? '').trim() || '0') === 0) continue
      const diff = spawnSync('git', ['diff', '--name-only', `main...${w.branch}`], {
        cwd: root,
        encoding: 'utf8',
      })
      const files = (diff.stdout ?? '').split('\n').filter(Boolean)
      const check = spawnSync('pnpm', ['check'], { cwd: join(root, w.dir), stdio: 'ignore' })
      const decision = mergeDecision({
        role: w.role,
        branch: w.branch,
        files,
        checkPassed: check.status === 0,
      })
      const m = parseResult(running !== undefined ? readFileSync(running.log, 'utf8') : '')
      const st = roleStats(LANES[w.role].lens)
      if (decision.action === 'merge')
        spawnSync('git', ['merge', '--no-ff', w.branch, '-m', `merge ${w.branch}`], {
          cwd: root,
          stdio: 'ignore',
        })
      else console.error(`REJECT ${w.role}: ${decision.reason}`)
      const cadence = teamCadence[w.role] ?? w.cadence
      appendJournal(
        journalFile,
        roleJournalLine({
          at: new Date().toISOString(),
          n: i,
          role: w.role,
          cost: m.cost,
          opened: st.opened,
          accepted: st.accepted,
          rejected: st.rejected,
          shipped: st.shipped,
          cadence,
        }),
      )
      teamCadence[w.role] = nextCadence({
        cadence,
        opened: st.opened,
        accepted: st.accepted,
        floor: acceptanceFloor,
      })
      teamChildren.delete(w.role)
    }
  }

  if (flag('--dry-run')) {
    if (team) {
      console.log(
        teamPlan({
          max: opts.max,
          waves: opts.waves,
          mode: opts.mode,
          budget: opts.budget,
          threshold: groomThreshold,
          everyWaves: groomEvery,
          milestone: opts.milestone,
          push: opts.push,
        }).lines.join('\n'),
      )
      return 0
    }
    once(1, 'wave')
    once(1, 'unblock')
    once(1, 'heal', '<the failed log>')
    once(1, 'curate')
    return 0
  }

  let prev = totals()
  let since = head()
  let step: Step = 'wave'
  let failedLog = ''
  let heals = 0
  let unblocks = 0
  let i = 1
  const worktrees = team ? ensureTeamWorktrees() : []
  let sinceGroom = 0
  for (; i <= iterations; i++) {
    if (team) startTeamScouts(worktrees, i)
    if (step === 'wave') {
      const s = runState(derive(root))
      console.log(`ROADMAP ${s.state}: ${s.reason}`)
      if (s.state === 'done' || s.state === 'stalled') {
        if (team && s.state === 'done' && !teamRunDone(s.state, derive(root))) {
          step = 'groom'
        } else {
          const finalAction = loop.decide(loop.curateFindings())
          if (finalAction.action === 'curate') once(i, 'curate')
          else if (finalAction.action === 'escalate')
            console.error(`stopping: a finding needs a human: ${finalAction.reason}`)
          if (s.state === 'stalled') console.error(`stopping: ${s.reason}`)
          return s.state === 'done' ? 0 : 2
        }
      }
      if (s.state === 'unblock') {
        if (unblocks >= maxUnblocks) {
          console.error(`stopping: ${unblocks} unblock sessions in a row did not help; ${s.reason}`)
          return 2
        }
        unblocks++
        step = 'unblock'
      }
    }
    if (step === 'wave') rmSync(timeoutsFile, { force: true })
    if (step === 'curate') loop.curateFindings()
    /* Spawning another agent on a full machine is what took the box down; clean up first, and refuse if that fails. */
    const verdict = resourceVerdict(totalmem(), availableMemBytes(), minFreeMb)
    if (verdict !== 'ok') {
      tidy()
      const after = resourceVerdict(totalmem(), availableMemBytes(), minFreeMb)
      console.log('[' + i + '] resources: ' + verdict + ' -> ' + after + ' after cleanup')
      if (after === 'critical') {
        console.error(
          'stopping: free memory is under ' +
            minFreeMb +
            ' MB even after cleanup (' +
            Math.round(availableMemBytes() / 1048576) +
            ' MB free)',
        )
        return 2
      }
    }
    const r = once(
      i,
      step,
      failedLog,
      step === 'groom' ? { agent: 'product-owner', budget: LANES['product-owner'].budget } : {},
    )
    loop.session(String(i), r.m, new Date().toISOString())
    const reverted = guardLearn(root, since)
    if (team) harvestTeam(worktrees, i)
    for (const x of reverted) console.error(`LEARN-REVERTED ${x.sha.slice(0, 7)} ${x.reason}`)
    tidy()
    since = head()
    const cur = totals()
    const moved = cur.done !== prev.done || cur.tasksDone !== prev.tasksDone
    loop.judge()
    const decision = loop.decide(loop.observe())
    const next = after({
      kind: step,
      code: r.code,
      moved,
      tail: r.tail,
      heals,
      maxHeals,
      action: decision.action,
      actionReason: decision.reason,
    })
    console.log(`    ${cur.done} changes done, ${cur.tasksDone} tasks ticked`)
    appendJournal(
      journalFile,
      journalLine({
        at: new Date().toISOString(),
        n: i,
        kind: step,
        code: r.code,
        done: cur.done,
        tasks: cur.tasksDone,
        heals: next.heals,
        reverted: reverted.length,
        next: next.next,
        ...r.m,
      }),
    )
    if (next.next === 'stop') {
      console.error(`stopping: ${next.reason}`)
      return r.code !== 0 ? 1 : 3
    }
    heals = next.heals
    if (step === 'wave' && moved) unblocks = 0
    const scheduled = teamStep({
      current: step,
      next: next.next,
      team,
      newFindings: waitingFindings(derive(root)),
      sinceGroom,
      moved,
      threshold: groomThreshold,
      everyWaves: groomEvery,
    })
    step = scheduled.step
    sinceGroom = scheduled.sinceGroom
    failedLog = r.log
    prev = cur
    spawnSync('sleep', [String(pause)])
  }
  console.log('stopped at the iteration limit')
  return 0
}
