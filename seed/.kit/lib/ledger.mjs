// The ledger: what the loop spent (cost.jsonl) and what each cycle did (loop.jsonl).
// Libraries own numbers: every dollar /ask quotes comes from here, never from a model's estimate.
import fs from 'node:fs';
import path from 'node:path';
import { append, config, file, localDate, now, readLog } from './store.mjs';

const COST = 'team/ledger/cost.jsonl';
const LOOP = 'team/ledger/loop.jsonl';
const STUCK = '.kit/state/stuck.json';
export const STAGES = ['brainstorm', 'research', 'design', 'build', 'test', 'review', 'release', 'loop', 'ask', 'process'];

// ---------------------------------------------------------------- cost
export function logCost({ usd, stage = 'loop', bet = '', model = '', minutes, tokensIn, tokensOut, cacheRead, cacheWrite, session = '', role = '', human = false, note = '' } = {}) {
  if (!STAGES.includes(stage)) throw new Error(`--stage must be one of ${STAGES.join(', ')}`);
  if (human && (minutes == null || Number.isNaN(Number(minutes)))) throw new Error('a human row needs --minutes');
  if (!human && usd == null) throw new Error('an agent row needs --usd (use 0 if the run reported none)');
  for (const v of [usd, minutes]) if (v != null && v !== '' && !(Number(v) >= 0)) throw new Error('--usd and --minutes are numbers of zero or more');
  const rec = { ts: now(), day: localDate(), who: human ? 'owner' : 'agent', stage };
  for (const [k, v] of Object.entries({ usd, minutes, tokensIn, tokensOut, cacheRead, cacheWrite })) {
    if (v != null && v !== '') rec[k] = Number(v);
  }
  // a tool's spend is counted against the cap the owner gave it (./kit tool sets KIT_TOOL)
  Object.assign(rec, Object.fromEntries(Object.entries({ bet, model, session, role, note, tool: process.env.KIT_TOOL || '' }).filter(([, v]) => v)));
  return append(COST, rec);
}

export const costRows = () => readLog(COST);

/** The price of one model's usage, from config "prices": [input, output, cache read, cache write?] per million
 * tokens, the longest matching name first. Without a cache-write price, writes are Claude's: 1.25x input (5 min) or
 * 2x (1 h). Null when the model has no price. */
export function price(model, u, prices = config().prices || {}) {
  const key = Object.keys(prices).sort((a, b) => b.length - a.length).find((k) => String(model).startsWith(k));
  if (!key) return null;
  const [pin, pout, pread, pwrite] = prices[key];
  const c = u.cache_creation || {};
  const w1h = c.ephemeral_1h_input_tokens ?? 0;
  const w5m = c.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens || 0) - w1h);
  const writes = pwrite != null ? (w5m + w1h) * pwrite : w5m * pin * 1.25 + w1h * pin * 2;
  const usd = ((u.input_tokens || 0) * pin + (u.output_tokens || 0) * pout + (u.cache_read_input_tokens || 0) * pread + writes) / 1e6;
  return u.speed === 'fast' ? usd * 2 : usd;
}

/** Rows from the last `days` local days (0 = all). */
export function since(days) {
  if (!days) return costRows();
  const cut = new Date();
  cut.setDate(cut.getDate() - (days - 1));
  const from = localDate(cut);
  return costRows().filter((r) => r.day >= from);
}

export const spentToday = () => spentOn(localDate());

/** What the agents spent on local day `d`. */
export function spentOn(d) {
  return costRows()
    .filter((r) => r.day === d && r.who === 'agent')
    .reduce((s, r) => s + (r.usd || 0), 0);
}

/** Totals grouped by a field: stage, bet, model, day or who. */
export function summary({ by = 'stage', days = 0 } = {}) {
  const groups = new Map();
  for (const r of since(days)) {
    const k = r[by] || '(none)';
    const g = groups.get(k) || { key: k, usd: 0, agentMinutes: 0, ownerMinutes: 0, runs: 0 };
    if (r.who === 'owner') g.ownerMinutes += r.minutes || 0;
    else {
      g.usd += r.usd || 0;
      g.agentMinutes += r.minutes || 0;
      g.runs += 1;
    }
    groups.set(k, g);
  }
  const rows = [...groups.values()].sort((a, b) => b.usd - a.usd || b.ownerMinutes - a.ownerMinutes);
  const total = rows.reduce(
    (t, g) => ({ usd: t.usd + g.usd, ownerMinutes: t.ownerMinutes + g.ownerMinutes, runs: t.runs + g.runs }),
    { usd: 0, ownerMinutes: 0, runs: 0 },
  );
  return { by, days, rows, total };
}

// ---------------------------------------------------------------- loop log
export const LOOPS = ['make', 'play', 'lead'];

/** `top`: the agenda's top row for this loop as the cycle ended (`kit loop log` passes it), so a loop that keeps
 * failing to move the same work shows from the loop log alone. `waits`: that row is waiting, not work (a quiet or
 * stop row). `mark` and `moved` (progress.mjs): the work's state at this tick, and whether work moved since the last. */
export function logCycle({ note, done = [], next = '', loop = 'make', top, mark, moved } = {}) {
  if (!String(note || '').trim()) throw new Error('loop log needs --note: what changed, what was decided, what was learned');
  if (!LOOPS.includes(loop)) throw new Error(`--loop must be one of ${LOOPS.join(', ')}`);
  const at = top && { p: top.p, kind: top.kind, what: top.what, waits: /^(log the cycle|stop)/.test(top.cmd || '') };
  return append(LOOP, { ts: now(), day: localDate(), loop, note: note.trim(), done, next: next.trim(), ...(at ? { top: at } : {}), ...(mark ? { mark } : {}), ...(moved !== undefined ? { moved } : {}) });
}

/** The team is stuck: the last two cycles of a loop changed nothing (no stage in their done list, and no work moved:
 * no commit of work, no bet moved stage, no verdict, no item closed) while the same work, not a wait, sat on top of
 * its agenda. The play loop never counts: a round is its work. Read from the loop log, so interactive loops count
 * too. The one rule the banner, the brief, the bell and `kit run` share. A loop's episode ends when the owner's proven
 * word arrives after it (an inbox entry with the owner's quote, or a decision the owner made: never a source label or
 * an agent closing an item), or when the stuck row has left `rows`, that loop's agenda now (`kit run` and the brief
 * pass it with `loop`, agenda.settleStuck): the cause was fixed. Another row outranking it (an agent's inbox entry) is not. Ended episodes are remembered per
 * loop, so everyone sees the end. An episode whose cause was a budget stop (both ticks claim one, budgetStop, and
 * the day of each spent at least windDownPct of the day budget its mark recorded, cost booked after it included) also
 * ends when the owner raises the day budget in team/config.json above its figure at the episode's start and above
 * today's spend (I-20261220-79): that is the owner's word, as no agent can write the file (the guard refuses it, and
 * a cycle has no Edit on it). A raise ends no other episode. */
export function stuck({ loop: only, rows } = {}) {
  // a tick that claims a stage is idle too when its mark shows nothing moved (I-20261220-93: a stub that logged
  // --done design and changed nothing ran 12 paid cycles); one with no mark is taken at its word
  const idle = (c) => c.moved !== true && ((c.done || []).every((d) => ['quiet', 'stopped'].includes(d)) || Boolean(c.mark));
  const work = (c) => c.top && c.top.p <= 2 && !c.top.waits && !['budget', 'protected', 'winddown', 'quiet'].includes(c.top.kind);
  const owner = (by) => /^owner \(/.test(by || '');
  let ended = {};
  try {
    const e = JSON.parse(fs.readFileSync(file(STUCK), 'utf8')).ended;
    if (e && typeof e === 'object') ended = e;
  } catch {}
  for (const loop of only ? [only] : LOOPS) {
    if (loop === 'play') continue;
    const [a, b] = cycles().filter((c) => (c.loop || 'make') === loop).slice(-2);
    if (!(a && b && idle(a) && idle(b) && work(a) && work(b) && a.top.what === b.top.what)) continue;
    const since = b.ts;
    if (ended[loop] === since) continue;
    const said =
      readLog('team/bets/inbox.jsonl').some((r) => r.ownerQuote && owner(r.by) && r.ts >= since) ||
      readLog('team/bets/outbox.jsonl').some((r) => r.decided && owner(r.decidedBy) && r.decided >= since);
    // the notes' claim, confirmed by the data: the day of each tick spent at or near its budget (review 4f4b493662d9c3cc)
    const pct = config().budget.windDownPct ?? 0.8;
    const spentNear = (c) => Number.isFinite(c.mark?.budget) && Math.max(c.mark.spent || 0, spentOn(c.day)) >= pct * c.mark.budget;
    const budget = budgetStop(a) && budgetStop(b) && spentNear(a) && spentNear(b);
    const day = Number(config().budget.perDayUsd);
    const raised = budget && Number.isFinite(a.mark?.budget) && day > a.mark.budget && day > spentToday();
    if (said || raised || (only && rows && !rows.some((r) => r.what === b.top.what))) {
      ended = { ...ended, [loop]: since };
      fs.mkdirSync(path.dirname(file(STUCK)), { recursive: true });
      fs.writeFileSync(file(STUCK), JSON.stringify({ ended }));
      continue;
    }
    return { loop, what: b.top.what, note: b.note, since, budget };
  }
  return null;
}

// only a claim that the budget stopped the work: spent, a wind-down for budget, the next day for budget, never a cost
// note ("spent $3 of $45 estimated", "daily budget $5")
const BUDGET_STOP = /\bbudget (is |was )?(spent|exhausted|used up)\b|\bstopped for (the )?budget\b|\b(wound|wind(ing)?) ?down\b.{0,40}\bbudget\b|\bbudget\b.{0,40}\b(wound|wind(ing)?) ?down\b|\bnext day\b.{0,60}\bbudget\b|\bbudget\b.{0,60}\bnext day\b/i;

/** Whether a tick's note or next claims a budget stop (I-75, I-79). */
export const budgetStop = (c) => BUDGET_STOP.test(`${c?.note || ''} ${c?.next || ''}`);

/** Each loop's last tick and how long ago, so the lead sees a loop that went quiet. */
export function status() {
  return LOOPS.map((loop) => {
    const last = cycles().filter((c) => (c.loop || 'make') === loop).at(-1);
    return { loop, last: last?.ts || '', minutes: last ? Math.round((Date.now() - Date.parse(last.ts)) / 60000) : null, note: last?.note || '', next: last?.next || '' };
  });
}

export const cycles = () => readLog(LOOP);
export const recent = (n = 5) => cycles().slice(-n);

/** Days since a cycle last listed `what` in its done list (Infinity if never). */
export function daysSinceDone(what) {
  const hit = cycles()
    .filter((c) => (c.done || []).includes(what))
    .at(-1);
  if (!hit) return Number.POSITIVE_INFINITY;
  return Math.floor((Date.now() - Date.parse(hit.ts)) / 864e5);
}

/** Agent spend billed to a bet, all time. */
export function spentOnBet(bet) {
  return costRows()
    .filter((r) => r.bet === bet && r.who === 'agent')
    .reduce((s, r) => s + (r.usd || 0), 0);
}
