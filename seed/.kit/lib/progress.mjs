// What a tick moved. `kit loop log` keeps a mark of the work's state with each tick, so stuck counts only ticks that
// changed nothing: no commit of work in the team folder or a repo, no bet that moved stage, no new verdict, no inbox
// or outbox item closed. A team-folder commit that only carries the kit's own record (KIT_STATE) is not work; a new
// bet or an inbox entry is not a move (an agent writing one is not progress, I-20261220-58). Nor is what the loop
// files and closes itself while it is not moving (review 952934b5b2f9221c): an agent's inbox item, outbox item or
// bet that did not exist yet when the loop stopped moving, then closed, withdrawn or dropped, never counts. One that
// existed then, one the owner filed (with the owner's proof), or one the owner decided, does. Ids, not times: the kit's clock is in seconds.
import crypto from 'node:crypto';
import fs from 'node:fs';
import * as bets from './bets.mjs';
import { KIT_STATE } from './commit.mjs';
import * as inbox from './inbox.mjs';
import * as ledger from './ledger.mjs';
import * as outbox from './outbox.mjs';
import * as repos from './repos.mjs';
import { config, file, readLog } from './store.mjs';

/** The day budget in team/config.json now and what today spent, so a raise is seen against a stuck episode's start
 * and a budget stop is checked against the spend (I-20261220-79). */
function dayBudget() {
  try {
    const d = Number(config().budget.perDayUsd);
    return Number.isFinite(d) ? { budget: d, spent: ledger.spentToday() } : {};
  } catch {
    return {};
  }
}

/** Each active bet's own research and design docs, as a short hash (I-20261220-83): writing them is that bet's work,
 * committed or not yet. */
function docs() {
  const out = {};
  for (const b of bets.all().filter((x) => bets.ACTIVE.includes(x.stage))) {
    const text = ['research', 'design'].map((d) => file('team', d, `${b.id}.md`)).filter((p) => fs.existsSync(p)).map((p) => fs.readFileSync(p, 'utf8'));
    if (text.length) out[b.id] = crypto.createHash('sha1').update(text.join('\0')).digest('hex').slice(0, 12);
  }
  return out;
}

/** The work's state now: each repo's head, each bet's stage and docs, the verdict count, the open inbox and outbox
 * items, the day's budget and spend. */
export function mark() {
  return {
    heads: Object.fromEntries(['.', ...repos.list().map((r) => r.name)].map((n) => [n, repos.head(n) || ''])),
    stages: Object.fromEntries(bets.all().map((b) => [b.id, b.stage])),
    docs: docs(),
    verdicts: readLog('team/ledger/verdicts.jsonl').length,
    open: [...inbox.openItems(), ...outbox.openItems()].map((r) => r.id),
    ...dayBudget(),
  };
}

/** Commits from `from` to `to` in the team folder that touch more than the kit's record. */
function work(from, to) {
  if (!from) return true;
  try {
    return repos.git('.', ['diff', '--name-only', from, to]).split('\n').filter(Boolean).some((f) => !KIT_STATE.some((d) => f === d || f.startsWith(`${d}/`)));
  } catch {
    return true;
  }
}

/** Whether work moved from mark `a` to mark `b`; undefined with no earlier mark. `base`: the mark taken when the loop
 * stopped moving; what an agent filed after it and closed by now is the loop's own churn, not a move. */
export function moved(a, b, base = a) {
  if (!a?.heads || !b?.heads) return undefined;
  const rows = new Map([...inbox.all(), ...outbox.all(), ...bets.all()].map((r) => [r.id, r]));
  const known = new Set([...(base?.open || []), ...Object.keys(base?.stages || {})]);
  const counts = (id) => {
    const r = rows.get(id) || {};
    // the owner's only with the owner's proof, as ledger.stuck reads it: a --source label is the agent's to write
    return known.has(id) || (Boolean(r.ownerQuote) && /^owner \(/.test(r.by || '')) || Boolean(r.decidedBy);
  };
  if (Object.entries(a.stages || {}).some(([id, s]) => b.stages[id] && b.stages[id] !== s && (b.stages[id] !== 'dropped' || counts(id)))) return true;
  if (b.verdicts !== a.verdicts) return true;
  const open = new Set(b.open || []);
  if ((a.open || []).some((id) => !open.has(id) && counts(id))) return true;
  return Object.entries(b.heads).some(([n, h]) => h !== (a.heads[n] || '') && (n !== '.' || work(a.heads[n], h)));
}

/** For `kit loop log`: this tick's mark, and whether work moved since the loop's last tick (or any loop's, for a
 * loop's first). The loop stopped moving at its first tick after its last one that moved (or at its last tick, when
 * that one moved): that tick's mark is the base. Never fails a log: an unreadable state gives no mark. */
export function tick(loop) {
  try {
    const now = mark();
    const all = ledger.cycles();
    const mine = all.filter((c) => (c.loop || 'make') === loop);
    const prev = mine.at(-1) || all.at(-1);
    const base = (mine[mine.findLastIndex((c) => c.moved === true) + 1] || prev)?.mark;
    return { mark: now, moved: moved(prev?.mark, now, base) };
  } catch {
    return {};
  }
}
