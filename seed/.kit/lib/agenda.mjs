// The agenda: what the loop should do next, in what order, and why. The loop never picks its own work;
// `/cycle` runs `kit agenda` first and works the list top-down. Priorities (lower first):
//   P0 health   over the daily budget (stop); the folder over its caps; kit check red (fix before anything else)
//   P1 owner    the owner's verdicts on deliveries; feedback and bugs in the inbox; a bet past its cost kill line
//   P2 build    the bet in progress, then the highest-scored bet; ideas and questions to turn into bets
//   P3 cadence  bets at their check date to grade; the weekly improvement pass; the monthly structure pass
//   P9 quiet    nothing to do: log a quiet cycle and stop
// The ranking is a proposal: the loop may override it with a reason written in the loop log.
import * as bets from './bets.mjs';
import * as check from './check.mjs';
import * as friction from './friction.mjs';
import * as inbox from './inbox.mjs';
import * as judge from './judge.mjs';
import * as quality from './quality.mjs';
import { apps } from './app.mjs';
import * as ledger from './ledger.mjs';
import * as kickoff from './kickoff.mjs';
import * as outbox from './outbox.mjs';
import { protectedEdits } from './protected.mjs';
import * as repos from './repos.mjs';
import * as vault from './vault.mjs';
import fs from 'node:fs';
import { config, file, usd } from './store.mjs';

export function build({ loop = '' } = {}) {
  const c = config();
  const rows = [];
  const spent = ledger.spentToday();
  for (const f of protectedEdits()) {
    rows.push({ p: 0, kind: 'protected', what: `${f} has an uncommitted edit`, why: 'the owner\'s files and the kit\'s config change only in a commit the owner made', cmd: 'stop: the cycle does not start until the owner commits or reverts it' });
  }
  if (spent >= c.budget.perDayUsd) {
    rows.push({ p: 0, kind: 'budget', what: `daily budget spent: ${usd(spent)} of ${usd(c.budget.perDayUsd)}`, why: 'team/config.json budget.perDayUsd', cmd: 'log the cycle as stopped and end it' });
  } else if (spent >= (c.budget.windDownPct ?? 0.8) * c.budget.perDayUsd) {
    rows.push({ p: 0, kind: 'winddown', what: `${usd(spent)} of ${usd(c.budget.perDayUsd)} spent today: wind down`, why: `past ${Math.round((c.budget.windDownPct ?? 0.8) * 100)}% of the day's budget, so nothing is cut off half done`, cmd: 'finish only what is in hand (a play round in flight, a build half done), commit it and log it; start nothing new today' });
  }
  const f = friction.measure();
  for (const x of f.findings) {
    rows.push({ p: 0, kind: 'friction', what: x, why: 'the folder must stay under its caps', cmd: 'remove or merge something, then ./kit friction' });
  }
  try {
    for (const x of check.runStatic().failing) {
      rows.push({ p: 0, kind: 'check', what: `${x.rule} ${x.file}:${x.line}: ${x.why}`, why: 'kit check is red: nothing new lands on a red tree', cmd: x.fix });
    }
  } catch (e) {
    rows.push({ p: 0, kind: 'check', what: `kit check cannot run: ${e.message}`, why: 'a check that cannot run is not a pass', cmd: 'restore team/repos.json and team/rules/' });
  }
  rows.push(...vault.tasks().filter((r) => r.p === 0));
  const map = fs.existsSync(file('team', 'knowledge', 'map.md')) ? fs.readFileSync(file('team', 'knowledge', 'map.md'), 'utf8') : '';
  for (const r of repos.list().filter((x) => x.linked && x.kind === 'code' && !map.includes(`repos/${x.name}`))) {
    rows.push({ p: 1, kind: 'learn', what: `repo ${r.name} was linked and the team has not learned it yet`, why: 'changing code you have not mapped is how regressions start', cmd: `/learn ${r.name}` });
  }
  // every project starts with a kickoff: the owner's interview, research, directions, architecture, the team; one sign-off
  const vision = file('product', 'vision.md');
  if (!fs.existsSync(file('product', 'brief.md')) && (!fs.existsSync(vision) || /<[^>\n]+>/.test(fs.readFileSync(vision, 'utf8')))) {
    rows.push({ p: 1, kind: 'vision', what: 'product/vision.md is still the template', why: 'nothing can be built before the owner gives the idea', cmd: 'log the cycle as quiet: "waiting for the idea in /ask"' });
  } else rows.push(...kickoff.tasks(bets.all()));
  const users = bets.all().filter((x) => bets.ACTIVE.includes(x.stage) && ['new', 'change'].includes(x.ui));
  if (users.length && quality.problem()) rows.push({ p: 1, kind: 'quality', what: quality.problem(), why: `${users[0].id} is built for users, and nothing says how this product is judged`, cmd: '/design: write product/quality.md (the hardest user, the method, the dimensions); the player scores by it' });
  let reworked = false; // a bet below the bar whose rework is done: its round comes before any new work
  for (const b of bets.all().filter((x) => bets.IN_PROGRESS.includes(x.stage))) {
    // the play loop's work: a round on every build that changed since the last one
    const played = judge.latest(b.id, 'product');
    // the work changed since its last round: not a commit of the kit's own record (review 4f4b493662d9c3cc)
    const changed = Boolean(played?.head) && judge.changedSince(played.head);
    const paused = judge.paused(b.id);
    // `judge`: a product round kit run starts itself between cycles (B-20261220-18)
    if (paused) rows.push({ p: 2, kind: 'play', loop: 'play', judge: b.id, what: `${b.id}: round ${paused.token} was interrupted on this build`, why: 'finish it rather than play it again from the start', cmd: process.env.KIT_RUN ? bets.howToJudge(b.id) : `./kit judge start ${b.id} --kind product (resumes it: the brief says what is saved)` });
    else if (apps().length && (!played || changed)) rows.push({ p: 2, kind: 'play', loop: 'play', judge: b.id, what: `${b.id}: ${played ? 'the build changed since the last round' : 'not played yet'}`, why: 'every build is played and scored before anyone calls it done', cmd: process.env.KIT_RUN ? bets.howToJudge(b.id) : `./kit judge start ${b.id} --kind product, then play it (a fresh subagent, unless the lead said to play it yourself)` });
    const r = judge.rounds(b.id);
    const last = r.rounds.at(-1);
    if (r.stuck) rows.push({ p: 1, kind: 'quality', what: `${b.id} quality is stuck: three play rounds and ${last.weakest} is still ${last.min} (bar ${r.bar})`, why: 'polishing the same approach again will not lift it', cmd: `change the approach for ${last.weakest} (stack, art, design), or ask the owner for a direction: ./kit judge rounds ${b.id}` });
    else if (last && last.verdict !== 'pass') {
      const below = `${b.id} plays below the bar: ${Object.entries(last.scores).filter(([, v]) => v < r.bar).map(([k, v]) => `${k} ${v}`).join(', ')} (bar ${r.bar})`;
      // I-20261220-80: once the work changed since the failed round the rework is done. Code review, then product:
      // the reviewer reads the rework (a cycle runs it), and only with its pass on this build is the row tagged for
      // the round kit run plays itself. On the same work, make reworks
      if (changed && (b.stage === 'reviewed' || apps().length)) {
        reworked = true;
        const code = judge.latest(b.id, 'code');
        const onThis = Boolean(code?.head) && !judge.changedSince(code.head); // the reviewer's verdict is on this build
        // a code fail on this build: fix it first, never pay the reviewer again on the same build (review 6be3d5d33d966c99)
        if (onThis && code.verdict === 'fail') rows.push({ p: 2, kind: 'quality', what: `${below}; reworked since that round: the reviewer failed the rework`, why: 'the reviewer read this build and failed it: a review of the same build says the same', cmd: `/build ${b.id}: fix what the reviewer listed (./kit judge list ${b.id}), commit, then ./kit judge run ${b.id} --kind code` });
        else if (onThis && code.verdict === 'pass') rows.push({ p: 2, kind: 'quality', judge: b.id, what: `${below}; reworked since that round: play it again`, why: 'the build changed since the failed round and the reviewer passed it: a round on it says whether the rework lifted it', cmd: process.env.KIT_RUN ? bets.howToJudge(b.id) : `./kit judge run ${b.id} --kind product (a round on the reworked build)` });
        else rows.push({ p: 2, kind: 'quality', what: `${below}; reworked since that round: the code review first`, why: 'code review, then product: the reworked build is read before it is played', cmd: `./kit judge run ${b.id} --kind code (the reviewer reads the rework; then kit run plays it)` });
      } else rows.push({ p: 2, kind: 'quality', what: below, why: 'the play loop scored it; the owner only sees work at the bar', cmd: `/build ${b.id}: fix what the player listed, worst first (./kit judge list ${b.id}), then play it again` });
    }
  }
  rows.push(...outbox.tasks(), ...inbox.tasks(), ...bets.tasks(), ...vault.tasks().filter((r) => r.p > 0));
  // a reviewed bet with no product verdict on this build needs a round (kit run starts it); with one, it advances
  for (const b of bets.all().filter((x) => x.stage === 'reviewed')) {
    const row = rows.find((r) => r.kind === 'bet' && r.what.startsWith(`${b.id} reviewed:`));
    const v = judge.latest(b.id, 'product');
    // after a failed round the quality row leads (rework, code review, then a round); a commit of the kit's own
    // record is no new build (review 4f4b493662d9c3cc)
    if (row && (!v || (v.verdict === 'pass' && v.head && judge.changedSince(v.head)))) row.judge = b.id;
    else if (row) row.cmd = `./kit bet advance ${b.id} (its product verdict is in on this build; a fail goes back with ./kit bet rework)`;
  }
  const since = ledger.daysSinceDone('weekly');
  if (since >= c.weeklyReviewDays && ledger.cycles().length > 0) {
    rows.push({ p: 3, kind: 'weekly', what: 'weekly brief and improvement pass', why: Number.isFinite(since) ? `last one ${since} days ago` : 'never run', cmd: './kit brief, then propose one process change at most (outbox if it touches a protected rule)' });
  }
  // the team proposes too: ideas nobody asked for that fit the vision, at most three, each with evidence
  const lastPitch = outbox.all().filter((r) => r.kind === 'opportunities').map((r) => r.ts).sort().at(-1);
  const pitchDays = lastPitch ? (Date.now() - Date.parse(lastPitch)) / 86400000 : Infinity;
  if (ledger.cycles().length > 0 && pitchDays >= (c.opportunitiesDays ?? 7) && kickoff.signedOff(bets.all())) {
    rows.push({ p: 3, kind: 'propose', what: 'the opportunities pack: ideas the team found that fit the vision', why: Number.isFinite(pitchDays) ? `last one ${Math.floor(pitchDays)} days ago` : 'never sent', cmd: '/research: look at vision gaps, the player\'s findings, users\' words and rivals; skip ideas passed before without new evidence; write team/packs/opportunities-<date>.md (each idea an option, with evidence), then ./kit outbox add "Opportunities" --kind opportunities --pack ... --option "explore 1" ... --recommend ...' });
  }
  const first = ledger.cycles()[0];
  const age = first ? Math.floor((Date.now() - Date.parse(first.ts)) / 86400000) : 0;
  const month = Math.min(ledger.daysSinceDone('monthly'), age);
  if (month >= (c.monthlyDays ?? 30)) {
    const st = vault.stale();
    rows.push({ p: 3, kind: 'monthly', what: `structure pass: ${st.length} knowledge note(s) due a recheck; the constitution and skills against their caps`, why: Number.isFinite(month) ? `last one ${month} days ago` : 'never run', cmd: '/improve monthly: recheck or delete stale notes, ./kit kb index, remove one rule, skill or document that no longer earns its place, delete dead code' });
  }
  // finish one before starting the next (I-20261220-80): while a reworked bet waits for its round, no new bet (the
  // next one, or the owner's picks to open), no opportunities pack and no weekly pass; what the owner must answer stays
  if (reworked) for (let k = rows.length - 1; k >= 0; k--) if (rows[k].starts || ['propose', 'weekly'].includes(rows[k].kind)) rows.splice(k, 1);
  // a loop sees its own rows: play its rounds and its steering, make everything else
  if (loop) for (let k = rows.length - 1; k >= 0; k--) if ((rows[k].loop || 'make') !== loop && rows[k].p > 0) rows.splice(k, 1);
  if (rows.length === 0) rows.push({ p: 9, kind: 'quiet', what: 'nothing on the agenda', why: 'inbox empty, no bets open, nothing from the owner', cmd: './kit loop log --note "quiet" --done quiet' });
  rows.sort((a, b) => a.p - b.p);
  const last = ledger.recent(1)[0];
  // a note that stopped for budget goes stale once the budget allows work (I-20261220-75): the rows win
  const staleStop = Boolean(last) && ledger.budgetStop(last) && !rows.some((r) => ['budget', 'winddown'].includes(r.kind));
  return { rows, waitingOnOwner: outbox.openItems().length, lastNext: last?.next || '', staleStop, spentToday: spent };
}

export const STALE_STOP = 'the last cycle stopped for budget; the budget now allows work: follow the rows';
export const ROWS_WIN = "the agenda's rows win over the last cycle's note: the note is context, the rows are what to do";

export { protectedEdits };

/** End each stuck episode whose row has left its loop's agenda: the cause was fixed (ledger.stuck remembers it).
 * kit run and the brief call it, so the owner's view clears without a run. */
export function settleStuck() {
  for (const loop of ledger.LOOPS) if (ledger.stuck({ loop })) ledger.stuck({ loop, rows: build({ loop }).rows });
}

export function render(a) {
  const out = [];
  if (a.staleStop) out.push(STALE_STOP);
  if (a.lastNext) out.push(`last cycle said next (context only: the rows below are what to do): ${a.lastNext}`);
  out.push(`spent today: ${usd(a.spentToday)} · waiting on the owner: ${a.waitingOnOwner}`);
  for (const r of a.rows) out.push(`P${r.p} ${r.kind.padEnd(8)} ${r.what}\n            why: ${r.why}\n            do:  ${r.cmd}`);
  return out.join('\n');
}
