// The doorbell: one desktop notification per new thing that waits for the owner, never twice for the same thing.
// `ring()` is the rule, pure: given the open outbox, the loop's stop state and what was already rung, the one line
// to say and the portal anchor its click lands on, or null. `bell()` reads and writes: what was rung, when, and the
// last cycle end it saw live in .kit/state/notified.json (kit state, not the team ledger). It rings at a cycle's
// end (`cycleEnded()`: a loop log since the last look), so a cycle's filings ring once, and at once for a stop.
// macOS `display notification` takes only a body, a title, a subtitle and a sound (StandardAdditions.sdef): no click
// target. So the click lands through a door, one per anchor, <portal>/bell-<anchor>.html, redirecting to
// index.html#<anchor>; the notification and the returned lines name it in full (only the spoken text is ever cut).
// The lines are returned always: where no desktop notification can show (Linux, notifications off), the caller
// prints them, and the lead passes them on.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as ledger from './ledger.mjs';
import { protectedEdits } from './protected.mjs';
import { productPass } from './release-gate.mjs';
import { clock, config, file, hhmm, localDate, now, usd } from './store.mjs';

const STATE = () => file('.kit', 'state', 'notified.json');
/** No desktop notification: switched off, or under a test. */
export const quiet = () => Boolean(config().notify?.desktop === false || process.env.NODE_TEST_CONTEXT || process.env.KIT_NO_NOTIFY);

const end = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);
const rec = (r) => (r.recommend ? ` The team recommends: ${end(r.recommend)}` : '');
/** Every outbox kind (outbox.POLICY): what it asks of the owner, counted as try, look or decide, and its line.
 * Only true decisions say "Your call"; review packs are things to look at. */
const KIND = {
  // "played" only when the judge's product pass is recorded; a small no-UI bet is delivered on review and checks
  release: ['try', (r) => `Ready to try: ${r.title}. ${r.played ? 'The judge played it first.' : 'Reviewed and checked.'}`],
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

const stopKey = (s) => `stop:${s.day}:${s.key}`;

/** The one message to ring, or null. items: outbox records; stopped: { why, next, day, key } or null; rung: keys
 * told. A stop is keyed by its day and its key (the cap it hit, or the protected file), so a raised cap that is hit
 * again, or a second protected file, rings again. */
export function ring({ items = [], stopped = null, rung = [] } = {}) {
  const fresh = items.filter((r) => r.status === 'open' && !rung.includes(r.id));
  const stop = stopped && !rung.includes(stopKey(stopped)) ? stopped : null;
  const keys = [...fresh.map((r) => r.id), ...(stop ? [stopKey(stop)] : [])];
  if (!keys.length) return null;
  const halt = stop ? `${stop.say || 'The team stopped'}: ${stop.why}. ${stop.next}` : '';
  if (!fresh.length) return { say: halt, land: '#banner', keys };
  const trim = (t) => (t.length <= 40 ? t : `${t.slice(0, 40).replace(/\s+\S*$/, '')}…`);
  const named = (w) => fresh.filter((r) => kind(r)[0] === w).map((r) => trim(r.title));
  const say =
    fresh.length === 1
      ? kind(fresh[0])[1](fresh[0])
      : `${fresh.length} things wait for you: ${COUNT.filter(([w]) => named(w).length).map(([w, s]) => `${named(w).length} ${s} (${named(w).join(', ')})`).join(', ')}.`;
  return { say: [say, halt].filter(Boolean).join(' '), land: fresh.length === 1 && !stop ? `#${fresh[0].id}` : '#turn', keys };
}

/** Whether the loop is stopped on today's budget, and why: the same reason `kit run` gives. */
export function stopState() {
  const cap = config().budget.perDayUsd;
  const spent = ledger.spentToday();
  if (spent < cap) return null;
  return { why: `daily budget spent: ${usd(spent)} of ${usd(cap)}`, next: "It starts again tomorrow, or raise today's cap.", how: `It starts again tomorrow, or raise today's cap (now ${usd(cap)}) and the team goes on today.`, day: localDate(), key: cap };
}

const PROVIDER = /\b40[12]\b|insufficient|balance|credit|quota|billing|unauthori[sz]ed|api key|rate.?limit|overloaded/i;

/** A headless run that failed stops headless runs while its driver (the agent and model, or command, `kit run` used)
 * is still the configured one. `kit run` calls this after each run: with the run's output when it failed, with null
 * when it worked, which clears it (a run that works is a run on the configured driver). An interactive loop log
 * clears nothing: it says nothing about the provider. `named`: the output already names what failed (the judge's
 * round), so the stop does not put the driver's name in front of it. `never`: the driver never started (its process
 * could not be started), so nothing was paid and kit run may try it again. `told`: a failed probe (`--retry`, or kit
 * run's own try when it is due); the stop takes its line, counted as rung, so the owner is not rung again for the
 * same stop (I-20261220-87), and the next try moves out (I-20261220-89): 1h after the failure, then 2h, 4h, and every
 * 8h, so a driver that keeps failing pays for at most a handful of runs a day. */
export function runFailed(output, driver, { named = false, never = false, told = false } = {}) {
  const state = read();
  let failed = state.failed;
  let rung = state.rung || [];
  if (output != null) {
    const line = String(output).trim().split('\n').filter(Boolean).at(-1) || 'no output';
    const t = clock().getTime();
    const was = told ? state.failed : undefined; // a probe goes on with the same episode
    const probes = was ? (was.probes ?? 0) + 1 : 0;
    const times = { since: was?.since ?? t, due: t + Math.min(2 ** probes, 8) * 3600000, probes };
    failed = { line: line.slice(0, 160), driver, day: localDate(), cycles: ledger.cycles().length, ...times, ...(named ? { named } : {}), ...(never ? { never } : {}) };
    if (told) rung = [...rung, stopKey({ day: failed.day, key: `failed:${driver}:${failed.line}` })];
  } else failed = undefined;
  fs.mkdirSync(path.dirname(STATE()), { recursive: true });
  fs.writeFileSync(STATE(), JSON.stringify({ ...state, rung, failed }));
}

/** What a headless run runs on, as far as the kit knows: the agent and its model, or the command and its script,
 * and the provider's host when the environment points the agent elsewhere (ANTHROPIC_BASE_URL). */
export function driver(a) {
  const base = (s) => String(s).split(/[\\/]/).pop();
  const what = a.name === 'command' ? [a.cmd, ...(a.args || [])].map(base).join(' ') : [a.cmd || a.name, a.model].filter(Boolean).join(' ');
  let host = '';
  try {
    host = a.name !== 'command' && process.env.ANTHROPIC_BASE_URL ? ` (${new URL(process.env.ANTHROPIC_BASE_URL).host})` : '';
  } catch {}
  return `${what}${host}`;
}

/** Every stop now, as the agenda's P0 rows see them: each protected file with an uncommitted edit (keyed by its
 * file), headless runs that failed on the configured driver (keyed by driver and reason), then today's budget. `next` ends the
 * notification, `how` the banner. `halts`: nothing is working. A failed headless run halts the team only while no
 * cycle has been logged since it; after that interactive sessions are working, and only headless runs are stopped. */
export function stops() {
  const resume = 'It starts again when you commit or revert it.';
  const edits = protectedEdits().map((f) => ({ why: `${f} has an uncommitted edit`, next: resume, how: resume, day: localDate(), key: `protected:${f}`, halts: true }));
  const was = read().failed;
  // once the configuration names another driver, the old failure is about a driver no run uses
  const f = was?.driver === driver(config().agent || {}) ? was : undefined;
  // a paid failure: the team tries again on its own when it is due (I-20261220-89), so the line names that time and
  // the owner, on a phone, has nothing to type; a state from before the backoff is due at once
  const again = f && `the team tries again on its own at ${f.due ? hhmm(f.due) : 'the next kit run'}.`;
  const todo = f && (f.never ? 'Install it, or put it on the PATH kit run sees (cron and launchd see a short one), then start headless runs again.' : `${PROVIDER.test(f.line) ? 'Top up or check the provider account' : "Look at the last run's output"}: ${again}`);
  const failed = f && { why: f.named ? f.line : `${f.driver || 'kit run'} failed: ${f.line}`, next: todo, how: todo, day: f.day, key: `failed:${f.driver}:${f.line}`, title: 'Headless runs have stopped', say: 'Headless runs stopped', halts: ledger.cycles().length <= (f.cycles ?? 0), named: Boolean(f.named), never: Boolean(f.never), due: f.due ?? 0, ...(f.since ? { since: hhmm(f.since), nextTry: f.due ? hhmm(f.due) : '' } : {}) };
  const budget = stopState();
  const ask = 'Tell the team what to do in /ask.';
  const stuck = ledger.LOOPS.map((loop) => ledger.stuck({ loop })).filter(Boolean).map((st) => {
    const first = (st.note.match(/^.*?[.!?](?=\s|$)/)?.[0] || st.note).slice(0, 140);
    // a budget stop is the cause: the owner's door is the budget, which no agent can raise (I-20261220-79)
    const door = st.budget ? 'The daily budget stopped it: raise the budget in team/config.json (budget.perDayUsd) to let the team go on today.' : ask;
    return { why: `2 cycles in a row could not move "${st.what}" (last cycle: ${first})`, next: door, how: door, budget: st.budget, day: localDate(), key: `stuck:${st.loop}:${st.since}`, loop: st.loop, title: 'The team is stuck', say: 'The team is stuck', state: 'stuck', halts: true };
  });
  return [...edits, failed, budget && { ...budget, halts: true }, ...stuck].filter(Boolean);
}

/** A stop the bell already rang: its name and its door, to say it was told (never the whole line again); none if it
 * never rang it. */
export function rung(stop, dir) {
  if (!read().rung.includes(stopKey(stop))) return [];
  return [stop.say || 'The team stopped', `open ${file(dir, 'bell-banner.html')}  (lands on #banner)`];
}

/** The ids the last ring named: the portal marks them new at #turn. */
export const lastRung = () => read().last || [];

/** The osascript line: the spoken text is cut to fit, the door's path never is. */
export function script({ say, title, door }) {
  const q = (s) => `"${String(s).replace(/["\\]/g, '\\$&')}"`;
  return `display notification ${q(String(say).slice(0, 220))} with title ${q(title)} subtitle ${q(`open ${door}`)}`;
}

function read() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE(), 'utf8'));
    return Array.isArray(s) ? { rung: s } : s; // before B-20261220-05 the state was the list of ids
  } catch {
    return { rung: [] };
  }
}

/** A loop log since the bell last looked: a cycle ended, so it is time to ring. */
export const cycleEnded = () => ledger.cycles().length > (read().cycle ?? 0);

/** The desktop notification (macOS); false where none can show. */
export function desktopShow(text) {
  if (process.platform !== 'darwin') return false;
  try {
    execFileSync('osascript', ['-e', text], { stdio: 'ignore', timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

/** Ring the doorbell for what is new, and for the first stop not yet rung: remembers it, writes the door, shows
 * the notification through `show`. Returns the lines said, the last one how to open the portal where the click
 * lands; the caller prints them, so a ring no desktop can show still reaches the owner. */
export function bell({ items = [], desktop = true, dir, show = desktopShow }) {
  const was = read();
  const active = stops();
  // a stop that has cleared is forgotten, so the next one, even for the same reason, is new and rings
  const on = new Set(active.map(stopKey));
  const state = { ...was, rung: was.rung.filter((k) => !k.startsWith('stop:') || on.has(k)) };
  const stopped = active.find((s) => !state.rung.includes(stopKey(s))) || null;
  const told = items.map((r) => (r.kind === 'release' ? { ...r, played: productPass(r.bet) } : r));
  const got = ring({ items: told, stopped, rung: state.rung });
  const next = { ...state, cycle: ledger.cycles().length };
  const named = got ? got.keys.filter((k) => !k.startsWith('stop:')) : [];
  if (got) Object.assign(next, { rung: [...state.rung, ...got.keys], at: now() }, named.length ? { last: named } : {});
  fs.mkdirSync(path.dirname(STATE()), { recursive: true });
  fs.writeFileSync(STATE(), JSON.stringify(next));
  if (!got) return [];
  const door = file(dir, `bell-${got.land.slice(1)}.html`);
  fs.mkdirSync(path.dirname(door), { recursive: true });
  const to = `index.html${got.land}`;
  fs.writeFileSync(door, `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${to}"><a href="${to}">Open the portal</a>\n`);
  if (desktop && !quiet()) show(script({ say: got.say, title: path.basename(file()), door }));
  return [got.say, `open ${door}  (lands on ${got.land})`];
}
