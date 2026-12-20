// Quality before delivery, from two agents that did not build the work:
//   code     the reviewer reads the bet's diff in every repo (`kit diff`) against CLAUDE.md's architecture rules
//            and team/rules/<repo>.json; it cannot edit anything
//   product  the judge uses the running product like the user in the bet's journey; it cannot read repos/,
//            team/research/, team/design/ or team/bets/, only product/ and the product itself
// A verdict counts only when the run that produced it was started by `kit judge run`: each run gets a one-time
// token in its environment, and the parent confirms the verdict carrying that token. A builder cannot record
// its own pass. Storage: team/ledger/verdicts.jsonl (kit only).
//
// Then `kit deliver` hands the feature to the owner through the outbox. The owner's yes or no, with their note,
// is the last word; how often the judge agreed with them is on the scorecard.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import { apps } from './app.mjs';
import * as bets from './bets.mjs';
import * as ledger from './ledger.mjs';
import * as outbox from './outbox.mjs';
import * as quality from './quality.mjs';
import { latest, undeliverable, verdicts } from './release-gate.mjs';
import * as repos from './repos.mjs';
import { budgetFor, runAgent } from './run.mjs';
import { append, config, file, now, readLog, root } from './store.mjs';

const LOG = 'team/ledger/verdicts.jsonl';
export const KINDS = ['code', 'product'];

/** The player's scores: "task=8,feel=6,..." with every dimension of this product's gate (product/quality.md), 1 to 10. */
export function parseScores(text, q = quality.load()) {
  const dims = Object.keys(q.dims);
  const s = {};
  for (const part of String(text || '').split(/[,\s]+/).filter(Boolean)) {
    const [k, v] = part.split('=');
    if (!dims.includes(k)) throw new Error(`--scores: unknown dimension "${k}": ${dims.join(', ')}`);
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new Error(`--scores: ${k} must be a whole number from 1 to 10`);
    s[k] = n;
  }
  const missing = dims.filter((d) => !(d in s));
  if (missing.length) throw new Error(`a product verdict scores every dimension: --scores "${dims.map((d) => `${d}=N`).join(',')}" (missing ${missing.join(', ')})`);
  return s;
}

/** A product pass needs every score at the bar: a player cannot pass work they scored below it. */
function scored(kind, verdict, scores) {
  if (kind !== 'product') return { verdict };
  const q = quality.load();
  const s = parseScores(scores, q);
  const low = Object.entries(s).filter(([, v]) => v < q.bar).map(([k, v]) => `${k} ${v}`);
  if (verdict === 'pass' && low.length) throw new Error(`below the bar (${q.bar}): ${low.join(', ')}: record it as fail, with what would raise each`);
  return { verdict, scores: s };
}

/** Called by the judging agent itself (./kit judge record). Needs the run token from its environment. */
export function record(bet, { kind, verdict, notes = '', evidence = '', run = '', scores = '' } = {}) {
  if (run) return recordSession(bet, { kind, verdict, notes, evidence, run, scores });
  bets.get(bet);
  if (!KINDS.includes(kind)) throw new Error(`--kind must be ${KINDS.join(' or ')}`);
  if (!['pass', 'fail'].includes(verdict)) throw new Error('--verdict must be pass or fail');
  if (!String(notes).trim()) throw new Error('--notes must say what was checked and what was found (file:line or the step that failed)');
  const token = process.env.KIT_JUDGE_RUN;
  if (!token) throw new Error('a verdict is recorded only from inside `kit judge run`: the builder cannot judge its own work');
  if (process.env.KIT_JUDGE_KIND !== kind || process.env.KIT_JUDGE_BET !== bet) throw new Error(`this run judges ${process.env.KIT_JUDGE_KIND} for ${process.env.KIT_JUDGE_BET} only`);
  return append(LOG, { type: 'verdict', ts: now(), bet, kind, ...scored(kind, verdict, scores), notes: notes.trim(), evidence, token });
}

function confirm(token, meta) {
  const v = readLog(LOG).filter((r) => r.type === 'verdict' && r.token === token && r.bet === meta.bet && r.kind === meta.kind).at(-1);
  if (!v) return null;
  append(LOG, { type: 'confirm', ts: now(), token, ...meta });
  return v;
}

/** Confirmed verdicts, newest last, each with its position in the log. */
/** In an open session the judge is a fresh subagent that uses the session's own browser. `start` issues a one-use
 * run id for one bet and kind; the verdict recorded with it is confirmed at once and marked via 'session'. Weaker
 * than `kit judge run` (the session that built the work can see the id), so the brief shows which way it came. */
/** The last round started on this build that has no verdict yet: it was cut off (budget, a crash) and resumes. */
export function paused(bet, kind = 'product') {
  const log = readLog(LOG);
  const s = log.filter((r) => r.type === 'start' && r.bet === bet && r.kind === kind).at(-1);
  if (!s || log.some((r) => r.type === 'verdict' && r.token === s.token) || s.head !== codeState()) return null;
  if (Date.now() - Date.parse(s.ts) < 30 * 60000) return null; // still being played
  return s;
}

export async function start(bet, { kind, fresh = false }) {
  if (process.env.KIT_RUN) throw new Error(`under kit run a subagent cannot record a verdict: run ./kit judge run ${bet} --kind ${kind || 'product'}, which starts the judge in its own process`);
  const b = bets.get(bet);
  if (!KINDS.includes(kind)) throw new Error(`--kind must be ${KINDS.join(' or ')}`);
  if (!bets.IN_PROGRESS.includes(b.stage)) throw new Error(`${bet} is ${b.stage}: only a bet in progress is judged`);
  const resume = fresh ? null : paused(bet, kind);
  const token = resume ? resume.token : crypto.randomBytes(8).toString('hex');
  if (!resume) append(LOG, { type: 'start', ts: now(), token, bet, kind, head: codeState() });
  let url = '';
  if (kind === 'product') url = (await appUp({ fresh: true })).urls.map((u) => u.url).join(' ');
  let prompt = (kind === 'code' ? codePrompt(b) : productPrompt(b, config(), { session: true })).replaceAll(`./kit judge record ${bet} --kind ${kind}`, `./kit judge record ${bet} --kind ${kind} --run ${token}`);
  if (resume) prompt = `RESUMING an interrupted round (run ${token}, started ${resume.ts}, same build). Read what it saved under team/judge/${bet}/ first; replay only enough to see the state again, play what it had not reached, then score the whole round.\n\n${prompt}`;
  return { token, url, prompt, resumed: Boolean(resume), model: config().models?.player || '' };
}

function recordSession(bet, { kind, verdict, notes, evidence, run, scores }) {
  const s = readLog(LOG).find((r) => r.type === 'start' && r.token === run);
  if (!s || s.bet !== bet || s.kind !== kind) throw new Error(`run ${run} was not started for ${kind} on ${bet}: ./kit judge start ${bet} --kind ${kind}`);
  if (readLog(LOG).some((r) => r.type === 'verdict' && r.token === run)) throw new Error(`run ${run} already has its verdict: start a new one`);
  if (!['pass', 'fail'].includes(verdict)) throw new Error('--verdict must be pass or fail');
  if (!String(notes).trim()) throw new Error('--notes must say what was checked and what was found');
  // a round scores one build: one that changed under the player is not a round
  if (s.head && codeState() !== s.head) throw new Error(`the build changed during run ${run} (it started on ${String(s.head).slice(0, 12)}): its scores mix two builds; start a new round on this one`);
  const v = append(LOG, { type: 'verdict', ts: now(), bet, kind, ...scored(kind, verdict, scores), notes: notes.trim(), evidence, token: run });
  append(LOG, { type: 'confirm', ts: now(), token: run, bet, kind, head: s.head, via: 'session' });
  return v;
}

const PID = (repo) => file('.kit', 'state', `app-${repo}.pid`);
/** Something listens at the url's host and port. A TCP probe: fetch on a closing server can crash Node itself. */
const answers = (url) =>
  new Promise((resolve) => {
    const u = new URL(url);
    const sock = net.connect({ host: u.hostname, port: Number(u.port || (u.protocol === 'https:' ? 443 : 80)) });
    const done = (ok) => {
      sock.destroy();
      resolve(ok);
    };
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
    sock.setTimeout(1000, () => done(false));
  });

/** Stop every app the kit started. Returns how many it stopped. */
export async function appDown() {
  let n = 0;
  for (const a of apps()) {
    if (!fs.existsSync(PID(a.repo))) continue;
    const pid = Number(fs.readFileSync(PID(a.repo), 'utf8'));
    fs.rmSync(PID(a.repo));
    try {
      process.kill(-pid);
      n++;
    } catch {
      continue;
    }
    for (let i = 0; i < 50 && (await answers(a.url)); i++) await new Promise((r) => setTimeout(r, 100));
  }
  return n;
}

/** Start this build of every app (each repo with an "app" in its rules) in the background. `fresh` restarts the
 * ones the kit started earlier, so a judge never tests an old build; a server the kit did not start is refused
 * rather than judged. Returns { urls: [{ repo, url }], started }. */
export async function appUp({ fresh = false } = {}) {
  const list = apps();
  if (fresh) await appDown();
  let started = false;
  for (const a of list) {
    if (await answers(a.url)) {
      if (fs.existsSync(PID(a.repo))) continue;
      if (fresh) throw new Error(`something the kit did not start already answers at ${a.url}: stop it, so the judge sees this build`);
      continue;
    }
    if (!a.start) throw new Error(`team/rules/${a.repo}.json "app" has a url but no start command`);
    const p = spawn(a.start, { cwd: a.dir, shell: true, stdio: 'ignore', detached: true, env: { ...process.env, KIT_TEAM: root(), PORT: new URL(a.url).port || process.env.PORT || '' } });
    p.unref();
    fs.mkdirSync(file('.kit', 'state'), { recursive: true });
    fs.writeFileSync(PID(a.repo), String(p.pid));
    started = true;
    if (!(await waitFor(a.url))) {
      await appDown();
      throw new Error(`${a.repo} did not answer at ${a.url} within 60s after: ${a.start} (team/rules/${a.repo}.json "app")`);
    }
  }
  return { urls: list.map((a) => ({ repo: a.repo, url: a.url })), started };
}

/** What the work is now: the team folder's and every repo's HEAD, plus a hash of uncommitted changes outside the
 * kit's own state. A verdict on another state is stale. */
const OWN = ['team/ledger', 'team/bets', 'team/judge', '.kit', 'repos']; // the team folder's record, not its work

export function codeState() {
  const parts = [];
  for (const n of ['.', ...repos.list().map((r) => r.name)]) {
    try {
      const head = repos.git(n, ['rev-parse', 'HEAD']);
      const ex = n === '.' ? ['--', '.', ...OWN.map((d) => `:(exclude)${d}`)] : ['--', '.'];
      const dirty = repos.git(n, ['diff', 'HEAD', ...ex]) + repos.git(n, ['ls-files', '--others', '--exclude-standard', ...ex]);
      parts.push(`${n}@${dirty ? `${head}+${crypto.createHash('sha1').update(dirty).digest('hex').slice(0, 12)}` : head}`);
    } catch {}
  }
  return parts.join(' ');
}

/** Whether the work changed from code state `was` to now (I-20261220-80): a repo's head moved or its uncommitted
 * changes differ, or the team folder moved in files outside its own record. A commit of the loop log alone is no
 * change (`kit commit` stages it every cycle). */
export function changedSince(was) {
  if (!was) return true;
  const parse = (s) => new Map(String(s).split(' ').filter(Boolean).map((p) => [p.slice(0, p.indexOf('@')), p.slice(p.indexOf('@') + 1)]));
  const [a, b] = [parse(was), parse(codeState())];
  return [...new Set([...a.keys(), ...b.keys()])].some((n) => {
    if (a.get(n) === b.get(n)) return false;
    if (n !== '.' || !a.get(n) || !b.get(n)) return true;
    const [ha, da = ''] = a.get(n).split('+');
    const [hb, db = ''] = b.get(n).split('+');
    if (da !== db) return true;
    try {
      return repos.git('.', ['diff', '--name-only', ha, hb]).split('\n').filter(Boolean).some((f) => !OWN.some((d) => f === d || f.startsWith(`${d}/`)));
    } catch {
      return true;
    }
  });
}

/** The bet's whole change: the team folder and each repo since the bet's bases, for the reviewer. */
export function diff(betId) {
  const b = bets.get(betId);
  const bases = typeof b.base === 'string' ? { '.': b.base } : b.base || {};
  const out = [];
  for (const n of ['.', ...repos.list().map((r) => r.name)]) {
    const r = repos.list().find((x) => x.name === n);
    if (n !== '.' && !(n in bases) && r?.linked) continue;
    const base = bases[n] || repos.EMPTY;
    const ex = n === '.' ? ['--', '.', ':(exclude)team/ledger', ':(exclude)team/bets', ':(exclude)team/judge', ':(exclude).kit', ':(exclude)repos'] : [];
    try {
      const text = repos.git(n, ['diff', '--no-color', base, ...ex]);
      const fresh = repos.git(n, ['ls-files', '--others', '--exclude-standard', ...(ex.length ? ex : [])]);
      if (text || fresh) out.push(`### ${n === '.' ? 'team folder' : `repo ${n} (${r.kind}, ${r.dir})`} since ${base.slice(0, 12)}\n${text}${fresh ? `\nuntracked:\n${fresh}` : ''}`);
    } catch (e) {
      out.push(`### ${n}: cannot read its diff: ${e.message.split('\n')[0]}`);
    }
  }
  return out.join('\n\n') || 'no changes since the bet started';
}

export { latest, verdicts }; // they live in release-gate.mjs, a leaf the outbox and the doorbell read too

const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');

export function codePrompt(b) {
  return `You are the code reviewer for bet ${b.id} ("${b.title}"). You did not write this code and you change nothing.
Review every change the bet made, in the team folder and in each repo: run \`./kit diff ${b.id}\`, then read what you
need (each repo is under repos/). Read team/design/${b.id}.md for what it should do.
Judge it against CLAUDE.md (Architecture) and each repo's rules in team/rules/<repo>.json:
- each change sits in the layer that owns it; contracts hold every shared shape once, core has no I/O, surfaces are thin
- it copies the exemplars named in its repo's rules, not debt listed in team/ledger/debt.json
- a test exists for each rule and was written against the contract; tests describe behaviour
- no copied logic, no dead code, no commented-out code, names say what they own, one term per concept
- errors and edge cases the journey implies are handled
- ./kit check is green (run it)
- every scenario in product/journeys/${b.journey}.md that this bet adds or changes has a test that plays it
- ./kit floor ${b.id} holds: no test skipped or deleted, no assertion lost, nothing silenced
Judge only the code and the contracts. Ignore commit messages, comments and notes that claim it works or is done.
Only fail for something a senior engineer would block a merge for; style nits are not failures.
Finish by running exactly one of:
  ./kit judge record ${b.id} --kind code --verdict pass --notes "<what you checked>"
  ./kit judge record ${b.id} --kind code --verdict fail --notes "<each problem as file:line, why, fix>"`;
}

export function productPrompt(b, c, { session = false } = {}) {
  const q = quality.load();
  const scoreLine = Object.keys(q.dims).map((d) => `${d}=N`).join(',');
  const journey = read(file('product', 'journeys', `${b.journey}.md`));
  const list = apps();
  const how = list.length ? `The product is running at: ${list.map((a) => `${a.url} (${a.repo}, ${a.kind})`).join('; ')}.` : 'No repo has an "app" url: use the product through the commands its surfaces offer.';
  return `You are the judge for bet ${b.id} ("${b.title}"). You use the product exactly as its user would. You did not build it.
You may read product/ to know what the user expects. You may not read repos/, team/research/, team/design/ or team/bets/.
${how}
Passing tests is not the bar: the owner must be happy using it. Judge in this order.
1. The user's own task, before you read the journey. From product/vision.md ("What we build", "What good looks like")
   and product/users.md, pick the real job a first-time user comes to do and do it end to end, with no hints. If you
   cannot finish it, it fails, whatever the examples say. Note how long it took and where you hesitated.
2. Then the journey this bet serves, product/journeys/${b.journey}.md:
---
${journey}
---
   For each acceptance example: do what the user does, note what you saw, say pass or fail.
3. Then try to break it like a real user: reload, go back, a phone size, empty and wrong input, a slow or lost network.
Fail anything broken, confusing, ugly or slow, even if no example names it. The bet's metric: ${b.metric || '(none)'}.
4. Then play it as this product's hardest user, by its own gate, ${q.from}:
${q.hardest ? `   The hardest user: ${q.hardest.replace(/\n/g, ' ')}\n` : ''}${q.method ? `   Method, every round: ${q.method.replace(/\n/g, ' ')}\n` : ''}   Compare against product/taste/ (what the owner picked) and the best products like it that you know. Score each
   dimension 1 to 10, where 10 is what the table says, 8 a good release a stranger would pay for, 6 a working
   prototype, 4 obviously unfinished:
${Object.entries(q.dims).map(([k, d]) => `   - ${k}: 10 = ${d.ten}${d.how ? `; test: ${d.how}` : ''}`).join('\n')}
   Score what you saw, never what you were told. You are hard to please: a score of ${q.bar} or more means you would
   choose this over what you use today. The bar is ${q.bar} on every dimension; below it, the verdict is fail.
   In --notes, list what holds each low score back, worst first, each as: what you did, what you felt, what the
   best product does instead, and the screenshot. These become the builder's next work.
Write your play-through of 1 and 2 as a replayable script, team/judge/${b.id}/play.steps: one browse step a line
(goto, type, click, select, press, wait) with an "expect SELECTOR TEXT" line for everything the user must see.
Run it with ./kit browse --file team/judge/${b.id}/play.steps; it must pass. When the owner accepts the feature,
it is replayed in every check from then on, so what they accepted cannot quietly break.
${session ? 'Use it through your browser tools (navigate, click, type, screenshot), as a user would; if you have none, use' : 'Use it through a real browser:'} ./kit browse "goto <url>" "type <selector> <text>" "click <selector>" "text" "shot <name>"
--out team/judge/${b.id} (./kit browse alone lists the steps: size 375x812 for a phone, pdf for print, offline on, reload).
Find selectors with "eval document.body.innerHTML.slice(0, 4000)"; storage survives between calls, like a returning
user. Check it on a laptop and a phone size, and anything the vision promises (print, offline, saved work).
Save evidence under team/judge/${b.id}/: notes.md with each step and what you saw, and the screenshots. No evidence, no pass.
Finish by running exactly one of:
  ./kit judge record ${b.id} --kind product --verdict pass --scores "${scoreLine}" --evidence team/judge/${b.id}/ --notes "<each example: what you did, what you saw>"
  ./kit judge record ${b.id} --kind product --verdict fail --scores "${scoreLine}" --evidence team/judge/${b.id}/ --notes "<worst first: what you did, felt, what polished does instead>"`;
}

async function waitFor(url, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await answers(url)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

/** Start the reviewer or the judge on a bet, then confirm its verdict. */
export async function run(bet, { kind }) {
  const b = bets.get(bet);
  if (!KINDS.includes(kind)) throw new Error(`--kind must be ${KINDS.join(' or ')}`);
  if (!bets.IN_PROGRESS.includes(b.stage)) throw new Error(`${bet} is ${b.stage}: only a bet in progress is judged`);
  const c = config();
  const agent = kind === 'code' ? c.reviewer : c.judge;
  const budget = budgetFor(agent.perRunUsd);
  if (budget.left <= 0) throw new Error('the daily budget is spent');
  const app = kind === 'product' ? await appUp({ fresh: true }) : null;
  const token = crypto.randomBytes(16).toString('hex');
  const head = codeState();
  try {
    const prompt = kind === 'code' ? codePrompt(b) : productPrompt(b, c);
    const r = await runAgent({ prompt, agent, budgetUsd: budget.run, bet, stage: kind === 'code' ? 'review' : 'test', note: `judge ${kind}`, env: { KIT_JUDGE_RUN: token, KIT_JUDGE_KIND: kind, KIT_JUDGE_BET: bet } });
    const v = confirm(token, { bet, kind, usd: r.usd, head });
    return { ...r, verdict: v };
  } finally {
    if (app?.started) await appDown();
  }
}

/** Hand a judged bet to the owner, through the release gate every release request goes through. */
export function deliver(bet) {
  const why = undeliverable(bet);
  if (why.length) throw new Error(why.join('; '));
  const b = bets.get(bet);
  const p = latest(bet, 'product');
  const detail = [
    `What: ${b.problem}`,
    `Journey: product/journeys/${b.journey}.md`,
    apps().length ? `Try it: run \`./kit app\`, then open ${apps().map((a) => a.url).join(' and ')}` : 'Try it: see judge evidence',
    p ? `The judge: ${p.notes}${p.evidence ? ` (evidence: ${p.evidence})` : ''}` : '',
    `Cost so far: $${ledger.spentOnBet(bet).toFixed(2)} of $${b.costUsd} estimated`,
    'Accept it, or reject it with what is wrong in your words: your note becomes the next acceptance example.',
  ]
    .filter(Boolean)
    .join('\n');
  return outbox.add(`Delivered: ${b.title}`, { kind: 'release', bet, from: 'judge', detail, recommend: 'accept' });
}

/** The play loop's rounds on a bet: each product verdict's scores, its weakest dimension, and whether quality is
 * stuck (three rounds and the weakest score has not risen), which the lead turns into a change of approach. */
export function rounds(bet) {
  const b = bets.get(bet);
  const rows = verdicts(bet, b.verdictsFrom || 0).filter((v) => v.kind === 'product' && v.scores);
  const out = rows.map((v) => {
    const [weak, low] = Object.entries(v.scores).sort((a, c) => a[1] - c[1])[0];
    return { ts: v.ts, verdict: v.verdict, scores: v.scores, weakest: weak, min: low };
  });
  const last3 = out.slice(-3);
  const stuck = last3.length === 3 && last3[2].verdict !== 'pass' && last3[2].min <= last3[0].min;
  return { bar: quality.load().bar, rounds: out, stuck };
}

/** How often the judge's pass matched the owner's verdict on a delivery. */
export function agreement() {
  const deliveries = outbox.all().filter((r) => r.kind === 'release' && r.bet && r.decision);
  const rows = deliveries.map((r) => ({ bet: r.bet, owner: r.decision === 'approved' ? 'pass' : 'fail' }));
  const agreed = rows.filter((r) => r.owner === 'pass').length;
  return { deliveries: rows.length, accepted: agreed, rate: rows.length ? agreed / rows.length : null };
}
