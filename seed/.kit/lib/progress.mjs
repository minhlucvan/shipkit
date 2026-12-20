// What a tick moved. `kit loop log` keeps a mark of the work's state with each tick, so stuck counts only ticks that
// changed nothing: no commit of work in the team folder or a repo, no bet that moved stage, no new verdict, no inbox
// or outbox item closed. A team-folder commit that only carries the kit's own record (KIT_STATE) is not work; a new
// bet or an inbox entry is not a move (an agent writing one is not progress, I-20261220-58).
import * as bets from './bets.mjs';
import { KIT_STATE } from './commit.mjs';
import * as inbox from './inbox.mjs';
import * as ledger from './ledger.mjs';
import * as outbox from './outbox.mjs';
import * as repos from './repos.mjs';
import { readLog } from './store.mjs';

/** The work's state now. */
export function mark() {
  return {
    heads: Object.fromEntries(['.', ...repos.list().map((r) => r.name)].map((n) => [n, repos.head(n) || ''])),
    stages: Object.fromEntries(bets.all().map((b) => [b.id, b.stage])),
    verdicts: readLog('team/ledger/verdicts.jsonl').length,
    closed: inbox.all().filter((r) => r.status !== 'open').length + outbox.all().filter((r) => r.status !== 'open').length,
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

/** Whether work moved from mark `a` to mark `b`; undefined with no earlier mark. */
export function moved(a, b) {
  if (!a?.heads || !b?.heads) return undefined;
  if (Object.entries(a.stages || {}).some(([id, s]) => b.stages[id] && b.stages[id] !== s)) return true;
  if (b.verdicts !== a.verdicts || b.closed !== a.closed) return true;
  return Object.entries(b.heads).some(([n, h]) => h !== (a.heads[n] || '') && (n !== '.' || work(a.heads[n], h)));
}

/** For `kit loop log`: this tick's mark, and whether work moved since the loop's last tick (or any loop's, for a
 * loop's first). Never fails a log: an unreadable state gives no mark. */
export function tick(loop) {
  try {
    const now = mark();
    const all = ledger.cycles();
    const prev = all.filter((c) => (c.loop || 'make') === loop).at(-1) || all.at(-1);
    return { mark: now, moved: moved(prev?.mark, now) };
  } catch {
    return {};
  }
}
