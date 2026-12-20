// Running agents headless, billed. Every agent the kit starts (a cycle, a judge, a swarm worker) goes through
// runAgent: it gets a budget, its tool limits, and its real cost written to the ledger against a bet and a stage,
// from the agent's own report, never an estimate.
// Adapters: `claude` (reads --output-format json: total_cost_usd, usage, modelUsage, duration_ms, session_id; a
// non-Claude model behind an Anthropic-compatible endpoint is priced from config "prices", because Claude Code bills
// every model at Claude's prices: 44x too high for DeepSeek, decision 003) and `command`
// (any other CLI, e.g. `codex exec`: only wall-clock minutes are known, so usd is logged as 0 and the note says so).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { driver, runFailed, rung, stops } from './doorbell.mjs';
import * as ledger from './ledger.mjs';
import { clock, config, root, underTest, usd } from './store.mjs';

export { driver };

export const PROMPT =
  'Run one cycle of this project loop: read .claude/skills/cycle/SKILL.md and follow it exactly. Nobody will answer questions during this run.';

/** The cycle's prompt: the agenda's rows win over the last note, and a budget stop the budget no longer holds is
 * named (I-20261220-75). */
const promptFor = (a, ag) => [PROMPT, `${ag.ROWS_WIN}.`, ...(a.staleStop ? [`${ag.STALE_STOP}.`] : [])].join(' ');

export function command(a, prompt, budgetUsd) {
  if (a.name === 'claude') {
    const args = ['-p', prompt, '--output-format', 'json', '--max-budget-usd', String(budgetUsd), '--permission-mode', a.permissionMode || 'acceptEdits'];
    if (a.allowedTools?.length) args.push('--allowedTools', a.allowedTools.join(','));
    if (a.disallowedTools?.length) args.push('--disallowedTools', a.disallowedTools.join(','));
    if (a.model) args.push('--model', a.model);
    return { cmd: a.cmd || 'claude', args };
  }
  if (a.name === 'command') {
    if (!a.cmd) throw new Error('agent name "command" needs a cmd in team/config.json');
    return { cmd: a.cmd, args: [...(a.args || []), prompt] };
  }
  throw new Error(`unknown agent name "${a.name}": use "claude" or "command"`);
}

/** What a run cost: Claude models at the figure Claude Code reports, any other from config "prices" and its tokens.
 * A model with no price keeps its reported figure and the note says so: never $0, never silently. */
export function billed(json, prices = config().prices || {}, configured = '') {
  const models = Object.entries(json.modelUsage || {});
  const claude = (m) => m.startsWith('claude');
  const reported = json.total_cost_usd ?? 0;
  // without per-model usage the reported total is all there is; it is at Claude's prices only if the model is Claude
  if (!models.length) return { usd: reported, note: `no per-model usage in the run report: logged at the reported total${claude(configured) ? ', Claude prices' : ''}` };
  if (models.every(([m]) => claude(m))) return { usd: reported };
  let total = 0;
  const unpriced = [];
  for (const [m, x] of models) {
    const u = { input_tokens: x.inputTokens, output_tokens: x.outputTokens, cache_read_input_tokens: x.cacheReadInputTokens, cache_creation_input_tokens: x.cacheCreationInputTokens };
    const p = claude(m) ? null : ledger.price(m, u, prices);
    if (p == null && !claude(m)) unpriced.push(`${m} (logged at the reported ${usd(x.costUSD ?? 0)}, Claude prices)`);
    total += p ?? x.costUSD ?? 0;
  }
  const note = unpriced.length ? `not priced: ${unpriced.join(', ')}; add to team/config.json "prices"` : '';
  return note ? { usd: +total.toFixed(6), note } : { usd: +total.toFixed(6) };
}

/** A run's tokens: the sums of modelUsage (every call, subagents too, what billed() priced); top-level "usage" is
 * only part of the run, so it is the fallback for a report without per-model counts. */
function tokens(json) {
  const models = Object.values(json.modelUsage || {}).filter((x) => x.inputTokens != null || x.outputTokens != null);
  const u = json.usage || {};
  if (!models.length) return { tokensIn: u.input_tokens, tokensOut: u.output_tokens, cacheRead: u.cache_read_input_tokens, cacheWrite: u.cache_creation_input_tokens };
  const sum = (k) => models.reduce((s, x) => s + (x[k] || 0), 0);
  return { tokensIn: sum('inputTokens'), tokensOut: sum('outputTokens'), cacheRead: sum('cacheReadInputTokens'), cacheWrite: sum('cacheCreationInputTokens') };
}

/** Parse a claude --output-format json result. `configured` is the model the run was started on, if known (the
 * report names its models only in modelUsage). */
export function parseClaude(stdout, prices, configured = '') {
  const text = String(stdout || '').trim();
  const json = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1 || 0));
  return {
    ...billed(json, prices, configured),
    minutes: json.duration_ms != null ? +(json.duration_ms / 60000).toFixed(2) : undefined,
    ...tokens(json),
    session: json.session_id || '',
    model: Object.keys(json.modelUsage || {})[0] || configured,
    ok: !json.is_error && json.subtype === 'success',
    result: json.result || '',
  };
}

/** Start one agent and bill it. Resolves with { ok, usd, minutes, result, exit }. */
export function runAgent({ prompt, agent, budgetUsd, cwd = root(), bet = '', stage = 'loop', note = '', env = {}, attribute }) {
  const { cmd, args } = command(agent, prompt, Number(budgetUsd).toFixed(2));
  // no test ever starts a paid model run outside the ledger; one that truly needs it opts in with KIT_TEST_REAL_MODEL
  if (underTest() && path.basename(cmd) === 'claude' && !process.env.KIT_TEST_REAL_MODEL) {
    return Promise.reject(new Error('refused a real model run (claude) under the test runner: give the test a command agent, or set KIT_TEST_REAL_MODEL'));
  }
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    let started = false;
    p.on('spawn', () => {
      started = true;
    });
    p.stdout.on('data', (d) => {
      out += d;
    });
    // a run that never started costs nothing and is no run: no ledger row. ENOENT is a driver not found, by name
    p.on('error', (e) => {
      if (started) return;
      const missing = e.code === 'ENOENT' && `${path.basename(cmd)} ${/[\\/]/.test(cmd) ? 'was not found' : 'is not on PATH'}`;
      reject(Object.assign(new Error(missing || `could not start ${cmd}: ${e.message}`), { notStarted: true }));
    });
    p.on('close', (exit) => {
      if (!started) return;
      const minutes = +((Date.now() - t0) / 60000).toFixed(2);
      let row;
      if (agent.name === 'claude') {
        try {
          row = parseClaude(out, undefined, agent.model || env.ANTHROPIC_MODEL || process.env.ANTHROPIC_MODEL || '');
        } catch {
          row = { usd: 0, minutes, ok: false, result: out.slice(-500), note: 'could not parse the run report: cost unknown' };
        }
      } else {
        row = { usd: 0, minutes, ok: exit === 0, result: out.slice(-500), note: 'cost unknown for this agent' };
      }
      const { ok, result, ...cost } = row;
      const who = attribute ? attribute() : { bet, stage };
      ledger.logCost({ ...cost, minutes: cost.minutes ?? minutes, bet: who.bet, stage: who.stage, note: [note, cost.note, ok && exit === 0 ? '' : `failed (exit ${exit})`].filter(Boolean).join('; ') });
      resolve({ ok: ok && exit === 0, exit, usd: cost.usd, minutes: cost.minutes ?? minutes, result });
    });
  });
}

/** The budget left today, and the per-run budget capped by it. */
export function budgetFor(perRun) {
  const c = config();
  const left = c.budget.perDayUsd - ledger.spentToday();
  return { left, run: Math.min(Number(perRun), left) };
}

/** Cycles until there is nothing the team can do: stops on a failed run, a spent budget, or an agenda whose top
 * is quiet, waiting on the owner, or waiting for the idea. Each cycle still runs, bills and logs on its own. */
export async function runMany({ cycles = 1, budget, dryRun = false, retry = false, onCycle = () => {} } = {}) {
  // a dry run starts nothing and books nothing (I-20261220-72): it says what the first cycle would run
  if (dryRun) return [await run({ dryRun, budget, cycles, retry })];
  const { build } = await import('./agenda.mjs');
  const out = [];
  for (let i = 0; i < cycles; i++) {
    const top = build().rows[0];
    if (!top || ['quiet', 'waiting', 'vision', 'budget', 'protected'].includes(top.kind)) {
      out.push({ ran: false, reason: `nothing for the team: ${top ? top.what : 'empty agenda'}`, ...(top?.p === 0 && ['budget', 'protected'].includes(top.kind) ? { told: await told() } : {}) });
      break;
    }
    const r = await run({ budget, retry: retry && i === 0 }); // --retry: the first cycle is the probe (I-87)
    out.push(r);
    if (!r.ran) break; // refused or never started: a stop, not a cycle
    onCycle(r, i + 1);
    if (!r.ok) break;
    if (r.stuck) {
      out.push({ ran: false, halts: true, reason: r.stuck });
      break;
    }
    const last = (await import('./ledger.mjs')).recent(1)[0];
    if (last && (last.done || []).includes('quiet')) {
      out.push({ ran: false, reason: `the cycle was quiet: ${last.next || last.note}` });
      break;
    }
  }
  return out;
}

/** A cycle ended or the loop stopped: rebuild the portal and ring the doorbell for what is new (a stop rings once).
 * Returns the lines said, for the command to print. */
async function told() {
  try {
    const packs = await import('./packs.mjs');
    const lines = packs.notify();
    packs.portal();
    return lines;
  } catch {
    return [];
  }
}

/** A run's result line, then what the doorbell told the owner, in the line the lead forwards to the phone. A stop
 * the owner was told of before (stuck rings at the cycle's own loop log) says so, never the told line again. */
export const withTold = (text, ...rs) => [text, ...rs.filter((r) => r?.told?.length || r?.said?.length).map((r) => (r.told?.length ? `told the owner (desktop): ${r.told.join(' | ')}` : `already told the owner (desktop): ${r.said.join(' | ')}`))].join('\n');

export const USAGE = 'usage: ./kit run [--cycles N] [--dry-run] [--budget USD] [--retry]   unattended cycles (each billed and logged) until nothing is left to do; --retry: the owner\'s one-off after fixing a failed run, not for cron';

/** What is wrong with `kit run`'s arguments, or '': checked before anything starts, so a typo never pays for a
 * cycle (I-20261220-67). */
export function badArgs(flags, words = []) {
  const unknown = Object.keys(flags).find((k) => !['cycles', 'dryRun', 'budget', 'help', 'retry'].includes(k));
  if (unknown) return `unknown flag --${unknown.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`;
  if (words.some(Boolean)) return `kit run takes no words: ${words.filter(Boolean).join(' ')}`;
  if ('cycles' in flags && !/^[1-9]\d*$/.test(String(flags.cycles))) return '--cycles must be a whole number, 1 or more';
  if ('budget' in flags && !(Number(flags.budget) > 0)) return '--budget must be a number of dollars above 0';
  return '';
}

/** One cycle's lines in `kit run --cycles N`. */
export const cycleLines = (r, i) => `cycle ${i} ${r.ok ? 'finished' : 'FAILED'} in ${r.minutes} min, cost ${usd(r.usd)}\n${(r.result || '').trim().split('\n').slice(-6).join('\n')}\n`;

/** What `kit run` prints at the end, and its exit code: non-zero for a failed run and for a stop that halts the
 * team (stuck, a driver that cannot start), so cron can tell it from a finished run. */
export function report(rs, { many = false } = {}) {
  const last = rs.at(-1);
  const code = rs.some((r) => (r.ran && !r.ok) || r.halts) ? 1 : 0;
  const again = rs.find((r) => r.retryFailed)?.retryFailed;
  const probe = again ? `the retry failed: headless runs stay stopped, and the owner was told before; the team tries again on its own at ${again}` : '';
  if (probe) return { code, text: [probe, `${rs.filter((r) => r.ran).length} cycles, ${usd(rs.reduce((s, r) => s + (r.usd || 0), 0))}. /ask brief me, or ./kit brief`, last.result].filter(Boolean).join('\n') };
  if (many) return { code, text: [last && !last.ran ? `${last.judged ? '' : 'stopped: '}${last.reason}` : '', withTold(`${rs.filter((r) => r.ran).length} cycles, ${usd(rs.reduce((s, r) => s + (r.usd || 0), 0))}. /ask brief me, or ./kit brief`, ...rs)].filter(Boolean).join('\n') };
  if (!last.ran) return { code, text: withTold(last.cmd ? `${last.reason}: ${last.cmd} ${last.args.map((a) => JSON.stringify(a)).join(' ')}` : `${last.halts ? 'stopped: ' : ''}${last.reason}`, last) };
  return { code, text: [withTold(`cycle ${last.ok ? 'finished' : 'FAILED'} in ${last.minutes} min, cost ${usd(last.usd)} (written to team/ledger/cost.jsonl)`, last), last.result, last.stuck && `stopped: ${last.stuck}`].filter(Boolean).join('\n') };
}

/** One unattended cycle. */
export async function run({ dryRun = false, budget, cycles = 1, retry = false } = {}) {
  const c = config();
  if (process.env.KIT_RUN) return { ran: false, reason: 'a cycle cannot start another cycle' };
  const b = budgetFor(Math.min(budget ?? c.budget.perCycleUsd, c.budget.perCycleUsd));
  if (b.left <= 0) return { ran: false, reason: `daily budget spent: ${usd(c.budget.perDayUsd - b.left)} of ${usd(c.budget.perDayUsd)}`, ...(dryRun ? {} : { told: await told() }) };
  // the cause fixed ends a stuck episode: the stuck row is gone from the loop's agenda (ledger.stuck remembers it)
  const agenda = await import('./agenda.mjs');
  agenda.settleStuck();
  // kit run runs the make loop: another loop being stuck shows on the banner, and does not stop it
  const stuck = stops().find((x) => x.state === 'stuck' && x.loop === 'make');
  if (stuck) return { ran: false, halts: true, reason: `the team is stuck: ${stuck.why}. ${stuck.how}`, ...(dryRun ? {} : { told: await told(), said: rung(stuck, (await import('./packs.mjs')).DIR) }) };
  // before the owner's interview nothing can be researched or built: a paid cycle would only say so (I-20261220-68)
  const now = agenda.build({ loop: 'make' });
  const top = now.rows[0];
  const prompt = promptFor(now, agenda);
  if (top?.kind === 'kickoff' && /waiting for the owner's interview/.test(top.what)) return { ran: false, halts: true, reason: 'the team waits for your interview: run /ask kickoff in Claude Code in this folder. No cycle started, nothing booked.' };
  // a failed run's stop holds (I-20261220-87): plain kit run (cron's) pays for nothing new on it, no cycle, and no
  // judge round when the stop is the judge's own failure, until its next try is due (I-20261220-89: 1h, 2h, 4h, then
  // every 8h); `--retry` is the owner's try now. It clears as before too: a run that works, a cycle logged in an open
  // session, another driver in the config. A driver that never started (its spawn failed) cost nothing, and is tried again
  const failed = stops().find((x) => x.key?.startsWith('failed:') && x.halts && !x.never);
  const probe = Boolean(failed && (retry || failed.due <= clock().getTime()));
  if (failed && !probe && !dryRun && (!top?.judge || failed.named)) return { ran: false, halts: true, reason: `headless runs are stopped: ${failed.why}. ${failed.how} To try now: ./kit run --retry (or log a cycle in an open session, or name another driver in team/config.json).`, told: await told() };
  // a product round first, in its own process: a cycle may not record a verdict, and a judge in its Bash call dies at
  // the tool's timeout (B-20261220-18). One round per kit run; the next run starts a cycle
  if (top?.judge) return dryRun ? { ran: false, reason: `dry run: would judge ${top.judge} first (kit judge run ${top.judge} --kind product, in its own process), and start no cycle` } : judgeFirst(top.judge, c, probe);
  const plan = cycles > 1 ? `dry run: up to ${cycles} cycles; the first would work "${top?.what || 'an empty agenda'}", and each later one the agenda's top row when it starts` : 'dry run';
  if (dryRun) return { ran: false, reason: plan, ...command(c.agent, prompt, b.run.toFixed(2)), cycleBudget: b.run };
  const before = ledger.cycles().length;
  let r;
  try {
    r = await runAgent({ prompt, agent: c.agent, budgetUsd: b.run, stage: 'loop', note: 'kit run', attribute: () => attributeCycle(before), env: { KIT_RUN: '1' } });
  } catch (e) {
    // a driver that cannot start (not on PATH, as under cron or launchd) stops headless runs, told like a failed run;
    // it never ran, so it is no cycle
    if (!e.notStarted) throw e;
    const why = e.message.replace(/(?:[A-Za-z]:)?[\\/]\S*[\\/]/g, ''); // names the command, not its folders
    runFailed(why, driver(c.agent), { never: true });
    return { ran: false, ok: false, halts: true, reason: `could not start the cycle: ${why}`, told: await told() };
  }
  // a failed run stops headless runs while its driver is the configured one, until a run works; a failed probe
  // records its own line, counted as told, so the owner is not rung again for the stop
  if (failed && !r.ok) {
    runFailed(r.result || `exit ${r.exit}`, driver(c.agent), { told: true });
    return { ran: true, ...r, retryFailed: nextTry(), told: [] };
  }
  runFailed(r.ok ? null : r.result || `exit ${r.exit}`, driver(c.agent));
  // a cycle that ran and logged no make row of its own is still a cycle: a quiet tick on the top row it was given,
  // which counts toward stuck (I-20261220-84: a silent driver ran paid cycles with no stop). A failed run is its own stop
  if (r.ok && !ledger.cycles().slice(before).some((x) => (x.loop || 'make') === 'make')) {
    const progress = await import('./progress.mjs');
    ledger.logCycle({ note: 'the cycle logged nothing', done: ['quiet'], loop: 'make', top: agenda.build({ loop: 'make' }).rows[0], ...progress.tick('make') });
  }
  const said = await told();
  // a cycle that made the team stuck (its ring is in `said`) ends the run on that stop, non-zero (I-20261220-90)
  const stuckNow = stops().find((x) => x.state === 'stuck' && x.loop === 'make');
  return { ran: true, ...r, told: said, ...(stuckNow ? { halts: true, stuck: `the team is stuck: ${stuckNow.why}. ${stuckNow.how}` } : {}) };
}

/** When the team tries a failed run again on its own, HH:MM. */
const nextTry = () => stops().find((x) => String(x.key).startsWith('failed:'))?.nextTry || 'the next kit run';

/** Run the product judge on `id` (judge.mjs imports this module, so it is imported here when needed). A judge that
 * fails or records no verdict stops headless runs like a failed run, named as the judge's; one that records a verdict
 * is a run that worked, so it clears an earlier failure. */
async function judgeFirst(id, c, probe = false) {
  const judge = await import('./judge.mjs');
  let r;
  try {
    r = await judge.run(id, { kind: 'product' });
  } catch (e) {
    r = { ok: false, result: e.message };
  }
  if (!r.ok || !r.verdict) {
    const why = `the product judge failed on ${id}: ${String(r.result || '').trim().split('\n').filter(Boolean).at(-1) || `no verdict (exit ${r.exit})`}`;
    // a failed probe (--retry on a held stop) records its line as told: no second ring (I-20261220-87)
    runFailed(why, driver(c.agent), { named: true, told: probe });
    return { ran: false, ok: false, halts: true, reason: why, ...(probe ? { retryFailed: nextTry(), told: [] } : { told: await told() }) };
  }
  runFailed(null, driver(c.agent));
  return { ran: false, judged: id, reason: `judged ${id} in its own process (product: ${r.verdict.verdict}). No cycle this run: the next kit run starts one.`, told: await told() };
}

/** Bill a cycle to the bet it worked on, when its log names exactly one; otherwise to the loop itself. */
export function attributeCycle(before) {
  const logged = ledger.cycles().slice(before);
  const text = logged.map((c) => `${c.note} ${c.next || ''}`).join(' ');
  const ids = [...new Set(text.match(/B-\d{8}-\d{2}/g) || [])];
  const done = logged.flatMap((c) => c.done || []);
  const stage = ['build', 'design', 'research', 'test', 'review', 'release'].find((s) => done.includes(s)) || 'loop';
  return ids.length === 1 ? { bet: ids[0], stage } : { bet: '', stage: 'loop' };
}
