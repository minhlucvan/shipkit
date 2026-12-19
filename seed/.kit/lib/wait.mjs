// `kit wait`: block until there is news for an idle loop (the owner answered or added something, or another loop
// logged a tick), so it sleeps on events instead of a clock. It returns the moment one changes, or after --max seconds. The cycle runs it in the background when only the owner can unblock it.
import fs from 'node:fs';
import { file } from './store.mjs';

// the owner's two channels, the owner's config (a raised budget restarts the work), and the loop log (one loop's tick is news for the others)
const WATCHED = ['team/bets/inbox.jsonl', 'team/bets/outbox.jsonl', 'team/ledger/loop.jsonl', 'team/config.json'];

const stamp = () =>
  WATCHED.map((f) => {
    try {
      const s = fs.statSync(file(f));
      return `${s.size}:${s.mtimeMs}`;
    } catch {
      return '-';
    }
  }).join('|');

/** Resolves with what changed, or null when --max runs out. */
export async function wait({ maxSeconds = 3600, everyMs = 2000 } = {}) {
  const before = stamp();
  const end = Date.now() + maxSeconds * 1000;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, everyMs));
    const now = stamp();
    if (now !== before) return WATCHED.filter((_, i) => before.split('|')[i] !== now.split('|')[i]);
  }
  return null;
}
