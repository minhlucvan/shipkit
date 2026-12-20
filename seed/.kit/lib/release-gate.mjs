// The release gate: whether a bet may go to the owner to try, and whether the judge played it. A leaf (store only):
// `kit deliver` (judge.mjs) and every release request (outbox.mjs) ask the same question without importing each
// other, and the doorbell reads the judge's pass from here. It reads the bets log and the confirmed verdict rows.
import { merged, readLog } from './store.mjs';

const BETS = 'team/bets/bets.jsonl';
const VERDICTS = 'team/ledger/verdicts.jsonl';

const bet = (id) => merged(BETS).get(id) || null;

/** Confirmed verdicts (a verdict row whose token a kit-started run confirmed), from log row `from` on. */
export function verdicts(id, from = 0) {
  const rows = readLog(VERDICTS).map((r, i) => ({ ...r, i }));
  const ok = new Map(rows.filter((r) => r.type === 'confirm').map((r) => [r.token, r]));
  const same = (r) => ok.has(r.token) && ok.get(r.token).bet === r.bet && ok.get(r.token).kind === r.kind;
  return rows.filter((r) => r.i >= from && r.type === 'verdict' && same(r) && (!id || r.bet === id)).map(({ i, ...r }) => ({ ...r, head: ok.get(r.token).head || '' }));
}

/** The latest confirmed verdict of a kind since the bet's build (re)started. */
export function latest(id, kind) {
  const b = bet(id);
  if (!b) throw new Error(`no bet ${id}`);
  return verdicts(id, b.verdictsFrom || 0).filter((v) => v.kind === kind).at(-1) || null;
}

/** Why a bet cannot go to the owner to try (empty: it can): deliver's rule, it exists and is judged. */
export function undeliverable(id) {
  const b = bet(id);
  if (!b) return [`no bet ${id}`];
  if (b.stage !== 'judged') return [`${id} is ${b.stage}: only a judged bet is delivered`];
  return [];
}

/** Whether the judge's product pass is recorded for the bet's current build (a small no-UI bet has none). */
export const productPass = (id) => Boolean(id && bet(id) && latest(id, 'product')?.verdict === 'pass');
