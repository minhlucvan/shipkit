// The team: a large bet built by several workers, delivered as one. `kit swarm` is the team lead. Before any
// worker starts, the lead decides five things and shows them in `kit swarm lead`:
//   order      parts wait for the parts they need (`after`); parts run in waves, each wave merged and checked
//              before the next starts. Contracts come first and are the lead's own work, committed before wave 1.
//   place      each part lives in one repo (its paths are repos/<repo>/...). A wave of one part is built in the repo
//              itself: no worktree, no reinstall. A wave of several gets one git worktree per part, in
//              repos/.work/, branched in the part's repo from the merged result of the wave before.
//   tooling    each worktree gets the stack's dependencies linked from its repo (`swarm.linkDeps`), then
//              `swarm.setup` (the stack pack's install or build step) before the worker starts.
//   test resources  each worker gets its own port range and database name (PORT, KIT_PORT_BASE, KIT_DB), so
//              parallel test runs do not collide; a resource only one may use at a time (a browser, a shared
//              service) is taken with `./kit lock NAME -- <command>`.
//   cost       each part carries its own estimate; the lead runs a wave only if its parts fit today's budget,
//              runs at most `swarm.maxWorkers` at once, and gives each worker its part's estimate as its cap.
// A finished part is accepted only if it changed nothing outside its paths. One failure stops the team before
// the next wave; nothing half-merged goes on. After the last wave the whole bet goes through review, the judge
// and delivery as one piece.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as bets from './bets.mjs';
import * as check from './check.mjs';
import { dirty } from './commit.mjs';
import * as outbox from './outbox.mjs';
import * as repos from './repos.mjs';
import { budgetFor, runAgent } from './run.mjs';
import { config, file, root } from './store.mjs';

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const repoDir = (part) => repos.get(part.repo).dir;
/** The part's paths inside its repo. */
const inRepo = (part) => part.touches.map((t) => t.split('/').slice(2).join('/'));

/** "api:repos/web/app/core/orders,repos/web/app/adapters/orders;after=store+auth;usd=2" → { name, touches, after, usd } */
export function parsePart(s) {
  const [head, ...opts] = String(s).split(';');
  const i = head.indexOf(':');
  if (i < 1) throw new Error(`--part "${s}" must look like name:repos/web/app/x,repos/web/app/y;after=a+b;usd=2`);
  const part = { name: head.slice(0, i).trim(), touches: head.slice(i + 1).split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean), after: [], usd: 0 };
  for (const o of opts) {
    const [k, v = ''] = o.split('=').map((x) => x.trim());
    if (k === 'after') part.after = v.split('+').filter(Boolean);
    else if (k === 'usd') part.usd = Number(v);
    else throw new Error(`unknown part option "${k}": use after= or usd=`);
  }
  return part;
}

export const plan = (bet, specs) => bets.setParts(bet, specs.map(parsePart));

export const owns = (touches, f) => touches.some((t) => f === t || f.startsWith(`${t}/`));

/** Parallel work is earned: the last `swarm.earnAfter` deliveries were each accepted on their first try. */
export function earned() {
  const n = config().swarm.earnAfter ?? 3;
  const firsts = [];
  const seen = new Set();
  for (const r of outbox.all().filter((x) => x.kind === 'release' && x.bet && x.decision).sort((a, b) => (a.decided < b.decided ? -1 : 1))) {
    if (seen.has(r.bet)) continue;
    seen.add(r.bet);
    firsts.push(r.decision === 'approved');
  }
  const last = firsts.slice(-n);
  return { ok: n === 0 || (last.length === n && last.every(Boolean)), need: n, streak: last.reverse().findIndex((x) => !x) === -1 ? last.length : last.findIndex((x) => !x) };
}

/** The lead's plan: waves, where each part is built, its resources, and whether it fits the budget. */
export function lead(betId) {
  const b = bets.get(betId);
  if (!b.parts?.length) throw new Error(`${betId} has no parts: kit swarm plan ${betId} --part "name:repos/<repo>/...;usd=N" --part ...`);
  const c = config();
  const left = budgetFor(Infinity).left;
  let slot = 0;
  let need = 0;
  const waves = bets.waves(b.parts).map((wave, w) => {
    const place = wave.length === 1 ? 'folder' : 'worktree';
    const parts = wave.map((p) => {
      const s = slot++ % c.swarm.maxWorkers;
      const port = c.swarm.portBase + s * c.swarm.portsPerWorker;
      const db = `${c.name || 'app'}_${b.id}_${p.name}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
      return { ...p, place, env: { KIT_WORKER: p.name, PORT: String(port), KIT_PORT_BASE: String(port), KIT_DB: db } };
    });
    const usd = wave.reduce((s, p) => s + p.usd, 0);
    need += usd;
    return { wave: w + 1, place, parallel: Math.min(wave.length, c.swarm.maxWorkers), usd, parts };
  });
  const trust = earned();
  if (!trust.ok) for (const w of waves) w.parallel = 1;
  return { bet: b.id, trust, waves, usd: need, budgetLeft: left, fits: need <= left, setup: c.swarm.setup || '(none: the stack pack sets it)', linkDeps: c.swarm.linkDeps || [] };
}

export function renderLead(l) {
  const out = [`${l.bet}: ${l.waves.length} waves, $${l.usd} estimated, $${l.budgetLeft.toFixed(2)} left today${l.fits ? '' : ' (does not fit today: the lead stops at the wave that runs out and resumes tomorrow)'}`];
  if (!l.trust.ok) out.push(`parallel work not earned yet (${l.trust.streak} of the last ${l.trust.need} deliveries accepted first try): parts run one at a time, in order`);
  out.push(`tooling per worktree: link ${l.linkDeps.join(', ') || 'nothing'}, then ${l.setup}`);
  for (const w of l.waves) {
    out.push(`wave ${w.wave}: ${w.parts.length} part(s) in ${w.place === 'folder' ? 'the repo itself' : `${w.parallel} parallel worktrees`}, $${w.usd}`);
    for (const p of w.parts) out.push(`  ${p.name.padEnd(14)} $${p.usd}  port ${p.env.PORT}  db ${p.env.KIT_DB}  owns ${p.touches.join(', ')}${p.after.length ? `  after ${p.after.join(', ')}` : ''}`);
  }
  return out.join('\n');
}

export function workerPrompt(b, part, others, at = `repos/${part.repo}`) {
  return `You are one worker in a team building bet ${b.id} ("${b.title}"). Others build the other parts.
Your part: "${part.name}", in repo ${part.repo}. You own exactly these paths and may change nothing else: ${part.touches.join(', ')}.
Your checkout of ${part.repo} is ${at}: edit there and nowhere else.
Other parts (do not touch): ${others.map((o) => `${o.name} (${o.touches.join(', ')})`).join('; ') || 'none'}.
Read CLAUDE.md (Architecture), team/design/${b.id}.md and the contracts: the contracts are fixed for this team.
If a contract is wrong or missing, stop and say so; do not change it.
Test resources: your port range starts at $PORT and your database is named $KIT_DB; use them so your tests do
not collide with other workers. For anything only one may use at a time, run: ./kit lock <name> -- <command>.
Work test first: write the failing test for your part against the contract, run it red, make it green.
Copy the exemplars named in team/rules/${part.repo}.json. When \`./kit check --repo ${part.repo}\` is green, commit:
  ./kit commit --repo ${part.repo} -m "${b.id} ${part.name}: <what it does>"
Your budget is about $${part.usd}. Finish with one line: DONE, or BLOCKED: <why>.`;
}

function prepareWorktree(b, part) {
  const c = config();
  const repo = repoDir(part);
  const dir = file('repos', '.work', `${b.id}-${part.name}`);
  const branch = `swarm/${b.id}/${part.name}`;
  if (fs.existsSync(dir)) git(['worktree', 'remove', '--force', dir], repo);
  try {
    git(['branch', '-D', branch], repo);
  } catch {}
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  git(['worktree', 'add', '-b', branch, dir, 'HEAD'], repo);
  for (const d of c.swarm.linkDeps || []) {
    const src = path.join(repo, d);
    if (fs.existsSync(src) && !fs.existsSync(path.join(dir, d))) fs.symlinkSync(src, path.join(dir, d));
  }
  if (c.swarm.setup) {
    const r = spawnSync(c.swarm.setup, { cwd: dir, shell: true, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`swarm.setup failed in ${part.name}: ${(r.stderr || r.stdout).slice(-300)}`);
  }
  return { dir, branch };
}

async function build(b, part, others, ctx) {
  const before = git(['rev-parse', 'HEAD'], repoDir(part));
  const { dir, branch } = part.place === 'folder' ? { dir: repoDir(part), branch: '' } : prepareWorktree(b, part);
  const budget = budgetFor(part.usd);
  if (budget.left <= 0) return { part: part.name, place: part.place, ok: false, why: 'the daily budget is spent' };
  const at = path.relative(root(), dir) || '.';
  const r = await runAgent({
    prompt: workerPrompt(b, part, others, at),
    agent: config().agent,
    budgetUsd: budget.run,
    bet: b.id,
    stage: 'build',
    note: `team ${part.name} (${part.place})`,
    env: { ...part.env, KIT_LOCK_DIR: ctx.lockDir, KIT_LOG_ROOT: root(), KIT_ROOT: root(), ...(branch ? { KIT_WORKTREE: `${part.repo}=${dir}` } : {}) },
  });
  const head = git(['rev-parse', 'HEAD'], dir);
  const changed = head === before ? [] : git(['diff', '--name-only', `${before}..${head}`], dir).split('\n').filter(Boolean);
  const outside = changed.filter((f) => !owns(inRepo(part), f));
  const blocked = /BLOCKED:/.test(r.result || '');
  const ok = r.ok && !blocked && changed.length > 0 && outside.length === 0;
  const why = !r.ok ? 'the worker failed or ran out of budget' : blocked ? r.result.slice(r.result.indexOf('BLOCKED:')) : !changed.length ? 'nothing committed' : outside.length ? `changed paths it does not own: ${outside.map((f) => `repos/${part.repo}/${f}`).join(', ')}` : '';
  return { part: part.name, repo: part.repo, place: part.place, ok, why, branch, dir, changed, usd: r.usd };
}

/** Run the plan wave by wave. */
export async function run(betId, { dryRun = false } = {}) {
  const b = bets.get(betId);
  if (b.stage !== 'building') throw new Error(`${betId} is ${b.stage}: start the build first (kit bet advance ${betId})`);
  const l = lead(betId);
  if (dryRun) return { lead: l, prompts: b.parts.map((p) => ({ part: p.name, prompt: workerPrompt(b, p, b.parts.filter((o) => o !== p)) })) };
  for (const p of b.parts) if (!repos.head(p.repo)) throw new Error(`repo ${p.repo} has no commit yet: the lead commits the contracts first`);
  const open = dirty();
  if (open.length) throw new Error(`the lead commits the contracts and design before the team starts; uncommitted:\n  ${open.join('\n  ')}`);
  const ctx = { lockDir: path.join(root(), '.kit', 'state', 'locks') };
  const reports = [];
  for (const w of l.waves) {
    if (budgetFor(Infinity).left < w.usd) return { lead: l, merged: false, reports, why: `wave ${w.wave} needs $${w.usd}, more than is left today: it resumes with kit swarm run ${betId}` };
    const queue = [...w.parts];
    const got = [];
    const slot = async () => {
      while (queue.length) {
        const p = queue.shift();
        got.push(await build(b, p, b.parts.filter((o) => o.name !== p.name), ctx));
      }
    };
    await Promise.all(Array.from({ length: w.place === 'folder' ? 1 : w.parallel }, slot));
    reports.push(...got);
    if (got.some((r) => !r.ok)) return { lead: l, merged: false, reports, why: `wave ${w.wave}: a part failed; nothing from this wave was merged` };
    // the merge may span repos: each one touched goes back to where it was if anything fails
    const touched = [...new Set(got.map((r) => r.repo))];
    const pre = Object.fromEntries(touched.map((n) => [n, git(['rev-parse', 'HEAD'], repos.get(n).dir)]));
    const undo = () => {
      for (const n of touched) git(['reset', '--keep', pre[n]], repos.get(n).dir);
    };
    for (const r of got.filter((x) => x.branch)) {
      const cwd = repos.get(r.repo).dir;
      try {
        git(['merge', '--no-ff', '-m', `${b.id}: merge part ${r.part}`, r.branch], cwd);
      } catch (e) {
        try {
          git(['merge', '--abort'], cwd);
        } catch {}
        undo();
        return { lead: l, merged: false, reports, why: `merging ${r.part} conflicted: ${e.message.split('\n')[0]}` };
      }
    }
    for (const r of got.filter((x) => x.branch)) {
      const cwd = repos.get(r.repo).dir;
      git(['worktree', 'remove', '--force', r.dir], cwd);
      git(['branch', '-D', r.branch], cwd);
    }
    const whole = check.render(check.runStatic(), check.runCommands());
    if (!whole.ok) undo();
    if (!whole.ok) return { lead: l, merged: false, reports, why: `after wave ${w.wave} kit check is red:\n${whole.text}` };
  }
  return { lead: l, merged: true, reports, checkGreen: true };
}

/** Run a command while holding a named lock, so one test resource is used by one worker at a time. */
export function lock(name, cmd, { waitMs = 600000 } = {}) {
  if (!/^[a-z0-9-]+$/.test(String(name))) throw new Error('kit lock NAME -- COMMAND: NAME in lowercase letters, digits and dashes');
  if (!cmd.length) throw new Error('kit lock NAME -- COMMAND');
  const dir = path.join(process.env.KIT_LOCK_DIR || path.join(root(), '.kit', 'state', 'locks'), name);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const end = Date.now() + waitMs;
  for (;;) {
    try {
      fs.mkdirSync(dir);
      break;
    } catch {
      let age = 0;
      try {
        age = Date.now() - fs.statSync(dir).mtimeMs;
      } catch {}
      if (age > waitMs) fs.rmSync(dir, { recursive: true, force: true });
      else if (Date.now() > end) throw new Error(`lock ${name} still held after ${waitMs / 1000}s`);
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    }
  }
  try {
    return spawnSync(cmd[0], cmd.slice(1), { stdio: 'inherit' }).status ?? 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
