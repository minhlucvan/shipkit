// What the owner sees. The owner judges the product, not the process: the brief leads with deliveries waiting for
// their verdict, then what the team delivered and how it was received, then what it cost. The loop's internals
// (agenda, cycles, checks) are one line at the end for when something looks wrong.
import * as agenda from './agenda.mjs';
import * as vault from './vault.mjs';
import * as bets from './bets.mjs';
import * as doorbell from './doorbell.mjs';
import * as inbox from './inbox.mjs';
import * as judge from './judge.mjs';
import * as ledger from './ledger.mjs';
import * as outbox from './outbox.mjs';
import { usd } from './store.mjs';

/** How the team delivers: acceptance, rework, cost per accepted feature, whether bets paid off. */
export function scorecard() {
  const deliveries = outbox.all().filter((r) => r.kind === 'release' && r.bet);
  const decided = deliveries.filter((r) => r.decision);
  const accepted = decided.filter((r) => r.decision === 'approved');
  const firstTry = new Set();
  const seen = new Set();
  for (const r of [...decided].sort((a, b) => (a.decided < b.decided ? -1 : 1))) {
    if (!seen.has(r.bet) && r.decision === 'approved') firstTry.add(r.bet);
    seen.add(r.bet);
  }
  const all = bets.all();
  const reworks = all.reduce((n, b) => n + (b.history || []).filter((h) => h.note?.startsWith('rework')).length, 0);
  const acceptedBets = [...new Set(accepted.map((r) => r.bet))];
  // every agent dollar in the window (the whole ledger, as the scorecard counts every acceptance), booked to a bet
  // or not: with several bets in progress, session spend goes to no bet and still bought these features
  const spent = ledger.costRows().filter((r) => r.who === 'agent').reduce((s, r) => s + (r.usd || 0), 0);
  const cal = bets.calibration();
  return {
    delivered: decided.length,
    accepted: accepted.length,
    acceptedFirstTry: firstTry.size,
    acceptRate: decided.length ? accepted.length / decided.length : null,
    reworks,
    usdPerAccepted: acceptedBets.length ? spent / acceptedBets.length : null,
    graded: cal.graded,
    hitRate: cal.hitRate,
    calibration: cal,
    judgeVerdicts: judge.verdicts().length,
    dropped: all.filter((b) => b.stage === 'dropped').length,
    lessons: vault.stats(),
  };
}

export function build({ days = 7 } = {}) {
  agenda.settleStuck();
  const open = outbox.openItems();
  return {
    deliveries: open.filter((r) => r.kind === 'release').map((r) => ({ id: r.id, bet: r.bet, title: r.title, detail: r.detail })),
    questions: open.filter((r) => r.kind !== 'release').map((r) => ({ id: r.id, kind: r.kind, title: r.title, recommend: r.recommend })),
    inProgress: bets.ranked().map((b) => ({ id: b.id, stage: b.stage, title: b.title })),
    feedbackOpen: inbox.openItems().filter((r) => ['feedback', 'bug'].includes(r.kind)).length,
    scorecard: scorecard(),
    spend: ledger.summary({ by: 'stage', days }),
    spentToday: ledger.spentToday(),
    loopTop: agenda.build().rows[0] || null,
    stops: doorbell.stops(),
    days,
  };
}

const pct = (x) => (x == null ? '-' : `${Math.round(x * 100)}%`);

export function render(b) {
  const out = [];
  out.push(`Ready for you (${b.deliveries.length}):`);
  for (const r of b.deliveries) out.push(`  ${r.id} ${r.title}\n    ${r.detail.split('\n').join('\n    ')}`);
  if (!b.deliveries.length) out.push('  nothing to try yet');
  if (b.questions.length) {
    out.push(`Questions only you can answer (${b.questions.length}):`);
    for (const r of b.questions) out.push(`  ${r.id} ${r.title}${r.recommend ? ` · recommend: ${r.recommend}` : ''}`);
  }
  out.push('Being built:');
  for (const r of b.inProgress) out.push(`  ${r.id} ${r.stage.padEnd(10)} ${r.title}`);
  if (!b.inProgress.length) out.push('  nothing: tell /ask what you want next');
  const s = b.scorecard;
  out.push(
    `Track record: ${s.delivered} delivered, ${s.accepted} accepted (${pct(s.acceptRate)}), ${s.acceptedFirstTry} first try, ${s.reworks} reworks, ` +
      `${s.usdPerAccepted == null ? '-' : usd(s.usdPerAccepted)} per accepted feature; ${s.graded} graded, ${pct(s.hitRate)} hit their metric`,
  );
  out.push(`Your feedback waiting to be worked: ${b.feedbackOpen}`);
  out.push(`Spent: ${usd(b.spend.total.usd)} over ${b.days} days, ${usd(b.spentToday)} today; your time ${b.spend.total.ownerMinutes} min`);
  // A halting stop stops everything; a failed headless run with interactive cycles logging since stops only those.
  const halt = (b.stops || []).find((x) => x.halts);
  const headless = (b.stops || []).filter((x) => !x.halts).map((x) => ` · headless runs stopped: ${x.why}. ${x.how}`).join('');
  if (halt) out.push(`Loop ${halt.loop ? `${halt.loop} ` : ''}is ${halt.state || 'stopped'}: ${halt.why}. ${halt.how}`);
  else if (b.loopTop) out.push(`Loop is on${headless ? ' (interactive)' : ''}: P${b.loopTop.p} ${b.loopTop.what}${headless}`);
  return out.join('\n');
}

/** The scorecard as the owner reads it: one line each, lessons in words. */
export function renderScorecard(s) {
  const word = (k, v) => (v == null ? '-' : k === 'lessons' ? `${v.open} open, ${v.absorbed} absorbed` : typeof v === 'number' ? +v.toFixed(3) : v);
  const rows = Object.entries(s).filter(([k]) => k !== 'calibration').map(([k, v]) => `${k.padEnd(18)} ${word(k, v)}`);
  const cal = s.calibration;
  return [...rows, `calibration        confidence x${cal.confidenceFactor.toFixed(2)}${cal.active ? '' : ' (not active yet)'}, cost x${cal.costRatio?.toFixed(2) ?? '-'}`].join('\n');
}
