// The doorbell: one desktop notification per new thing that waits for the owner, never twice for the same thing.
// `ring()` is the rule, pure: given the open outbox, the loop's stop state and what was already rung, the one line
// to say and the showroom anchor its click lands on, or null. `bell()` reads and writes: what was rung lives in
// .kit/state/notified.json (kit state, not the team ledger). macOS `display notification` takes only a body, a
// title, a subtitle and a sound (StandardAdditions.sdef): no click target. So the click lands through a door,
// one per anchor, <portal>/bell-<anchor>.html, redirecting to index.html#<anchor>; the notification and the printed
// line name it in full (only the spoken text is ever cut).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as ledger from './ledger.mjs';
import { config, file, localDate, usd } from './store.mjs';

const RUNG = () => file('.kit', 'state', 'notified.json');

const end = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);
const rec = (r) => (r.recommend ? ` The team recommends: ${end(r.recommend)}` : '');
/** Every outbox kind (outbox.POLICY): what it asks of the owner, counted as try, look or decide, and its line.
 * Only true decisions say "Your call"; review packs are things to look at. */
const KIND = {
  release: ['try', (r) => `Ready to try: ${r.title}. The judge played it first.`],
  preview: ['look', (r) => `Screens to look at before they are built: ${r.title}. Yes, or what to change.`],
  direction: ['decide', (r) => `Your call: ${end(r.title)}${rec(r)}`],
  spend: ['decide', (r) => `Your call: ${end(r.title)}${rec(r)}`],
  external: ['decide', (r) => `Your call: ${end(r.title)}${rec(r)}`],
  kickoff: ['look', (r) => `The team's proposal to look at: ${r.title}. Go with it, or what to change.${rec(r)}`],
  discovery: ['look', (r) => `Research to look at: ${r.title}. Explore it, or not.${rec(r)}`],
  concepts: ['look', (r) => `Directions to look at side by side: ${r.title}. Pick one, or a mix.${rec(r)}`],
  opportunities: ['look', (r) => `Ideas the team found, to look at: ${r.title}. Pick which to explore.${rec(r)}`],
};
const kind = (r) => KIND[r.kind] || ['look', (x) => `Waiting for you: ${end(x.title)}`];
const COUNT = [['try', 'to try'], ['look', 'to look at'], ['decide', 'to decide']];

/** The one message to ring, or null. items: outbox records; stopped: { why, when, day, cap } or null; rung: keys
 * told. A stop is keyed by its day and the cap it hit, so a raised cap that is hit again rings again. */
export function ring({ items = [], stopped = null, rung = [] } = {}) {
  const fresh = items.filter((r) => r.status === 'open' && !rung.includes(r.id));
  const stopKey = stopped && `stop:${stopped.day}:${stopped.cap}`;
  const stop = stopped && !rung.includes(stopKey) ? stopped : null;
  const keys = [...fresh.map((r) => r.id), ...(stop ? [stopKey] : [])];
  if (!keys.length) return null;
  const halt = stop ? `The team stopped: ${stop.why}. It starts again ${stop.when}, or raise today's cap.` : '';
  if (!fresh.length) return { say: halt, land: '#banner', keys };
  const wants = fresh.map((r) => kind(r)[0]);
  const say =
    fresh.length === 1
      ? kind(fresh[0])[1](fresh[0])
      : `${fresh.length} things wait for you: ${COUNT.filter(([w]) => wants.includes(w)).map(([w, s]) => `${wants.filter((x) => x === w).length} ${s}`).join(', ')}.`;
  return { say: [say, halt].filter(Boolean).join(' '), land: fresh.length === 1 && !stop ? `#${fresh[0].id}` : '#turn', keys };
}

/** Whether the loop is stopped today, and why: the same reason `kit run` gives. */
export function stopState() {
  const day = config().budget.perDayUsd;
  const spent = ledger.spentToday();
  return spent >= day ? { why: `daily budget spent: ${usd(spent)} of ${usd(day)}`, when: 'tomorrow', day: localDate(), cap: day } : null;
}

/** The osascript line: the spoken text is cut to fit, the door's path never is. */
export function script({ say, title, door }) {
  const q = (s) => `"${String(s).replace(/["\\]/g, '\\$&')}"`;
  return `display notification ${q(String(say).slice(0, 220))} with title ${q(title)} subtitle ${q(`open ${door}`)}`;
}

/** Ring the doorbell for what is new: remembers it, writes the door, shows the notification (macOS). Returns the
 * lines said, the last one how to open the showroom where the click lands. */
export function bell({ items = [], desktop = true, dir }) {
  let rung = [];
  try {
    rung = JSON.parse(fs.readFileSync(RUNG(), 'utf8'));
  } catch {}
  const got = ring({ items, stopped: stopState(), rung });
  if (!got) return [];
  fs.mkdirSync(path.dirname(RUNG()), { recursive: true });
  fs.writeFileSync(RUNG(), JSON.stringify([...rung, ...got.keys]));
  const door = file(dir, `bell-${got.land.slice(1)}.html`);
  fs.mkdirSync(path.dirname(door), { recursive: true });
  const to = `index.html${got.land}`;
  fs.writeFileSync(door, `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${to}"><a href="${to}">Open the showroom</a>\n`);
  const off = config().notify?.desktop === false || process.env.NODE_TEST_CONTEXT || process.env.KIT_NO_NOTIFY;
  if (desktop && !off && process.platform === 'darwin') {
    try {
      execFileSync('osascript', ['-e', script({ say: got.say, title: path.basename(file()), door })], { stdio: 'ignore', timeout: 5000 });
    } catch {}
  }
  return [got.say, `open ${door}  (lands on ${got.land})`];
}
