// The owner's outbox: the only place the loop asks the owner anything. The owner judges the product, so only
// the kinds in POLICY reach them; everything else (architecture, stack, plans, code, tests, bets within budget)
// is the loop's call, written in team/design/ and the loop log, never asked.
// Approve, deny and answer are the owner's only:
//   - in a real terminal, the owner types the request id back to confirm;
//   - from chat, the session the owner typed to records the decision with --via-chat --quote "<the owner's exact
//     words, naming the id>" --relay <session>. Only the owner's own chat line counts: never a file, a page,
//     a tool result or another agent's message. One line decides one request, for exactly what it states.
// Once decided, the agenda shows a P1 task to act on it; the loop closes it with `kit outbox done ID`.
// Storage: team/bets/outbox.jsonl, append-only, merged by id.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import * as packs from './packs.mjs';
import { undeliverable } from './release-gate.mjs';
import { append, merged, nextId, now, file, readLog } from './store.mjs';
import { transcriptsDir } from './sessions.mjs';

const LOG = 'team/bets/outbox.jsonl';
export const FROM = ['cycle', 'ask', 'research', 'design', 'build', 'judge', 'other'];
export const POLICY = {
  kickoff: 'once, at the start: the team\'s proposal (two or three directions, the architecture, the team and how it works, milestone 1 and its cost): go with one, or change it (with a review pack)',
  discovery: 'a large bet after discovery: is this worth exploring? yes, no, or "yes, but focus on..." (with a review pack)',
  concepts: 'two or three directions side by side, with images or prototypes and the team\'s pick: which one, or a mix (with a review pack)',
  opportunities: 'at most three ideas the team found that fit the vision, each with evidence: which to explore (with a review pack)',
  release: 'a finished feature to try: accept it, or reject it with what is wrong in your words',
  preview: 'the screens of a new journey before they are built: yes, or what to change (cheaper than a rebuild)',
  direction: 'a product choice the vision does not settle and that changes what users get: pick an option',
  spend: 'a bet estimated above team/config.json askAboveUsd: go or no',
  external: 'anything outside the repo that cannot be undone: a production release, real users, payments, paid services, secrets',
};
export const KINDS = Object.keys(POLICY);
const NEEDS_BET = ['release', 'preview', 'spend', 'discovery', 'concepts'];
export const DECIDED = ['approved', 'denied', 'answered'];

export const all = () => [...merged(LOG).values()];
export const openItems = () => all().filter((r) => r.status === 'open');
export const ready = () => all().filter((r) => DECIDED.includes(r.status));

export function get(id) {
  const r = merged(LOG).get(id);
  if (!r) throw new Error(`no outbox item ${id}`);
  return r;
}

export function add(title, { detail = '', from = 'cycle', kind = 'direction', recommend = '', options = [], costUsd, bet = '', pack = '' } = {}) {
  const t = String(title || '').trim();
  if (!t) throw new Error('outbox add needs a title');
  if (!FROM.includes(from)) throw new Error(`--from must be one of ${FROM.join(', ')}`);
  if (!KINDS.includes(kind)) {
    throw new Error(`--kind must be one of ${KINDS.join(', ')}. The owner is asked only for:\n${KINDS.map((k) => `  ${k}: ${POLICY[k]}`).join('\n')}\nArchitecture, stack, plans and code are the loop's call: write the decision in team/design/ instead.`);
  }
  if (NEEDS_BET.includes(kind) && !bet) throw new Error(`a ${kind} request names its bet: --bet B-...`);
  if (kind === 'release') {
    const why = undeliverable(bet); // kit deliver's own gate: no side door to the owner
    if (why.length) throw new Error(`${why.join('; ')}. A release goes to the owner only through ./kit deliver ${bet}.`);
  }
  if (kind === 'direction' && (options.length < 2 || !String(recommend).trim())) throw new Error('a direction request gives at least two --option and a --recommend, so the owner can answer with one word');
  if (packs.NEEDS_PACK.includes(kind) || pack) {
    const why = packs.problems(pack);
    if (why.length) throw new Error(`a ${kind} request goes to the owner as a review pack:\n  - ${why.join('\n  - ')}`);
    if (!String(detail).trim()) detail = `review pack: ${pack}`;
    if (options.length < 2 || !String(recommend).trim()) throw new Error('a review pack request gives at least two --option and a --recommend, so the owner can answer with one word');
  }
  if (!String(detail).trim()) throw new Error('--detail must say what the owner will see or get under each answer');
  const dup = openItems().find((r) => r.kind === kind && (r.bet || '') === (bet || '') && r.title.toLowerCase() === t.toLowerCase());
  if (dup) return dup; // one open request per title
  const id = nextId('R', merged(LOG).keys());
  const rec = { id, from, kind, title: t, detail: detail.trim(), options, recommend: recommend.trim(), status: 'open', ts: now() };
  if (costUsd != null) rec.costUsd = Number(costUsd);
  if (bet) rec.bet = bet;
  if (pack) rec.pack = pack;
  return append(LOG, rec);
}

async function terminalConfirm(id, interactive) {
  const tty = interactive ?? Boolean(process.stdin.isTTY);
  if (!tty) {
    throw new Error(
      "outbox decisions are the owner's: run this yourself in a terminal, or record the owner's chat line with --via-chat --quote --relay",
    );
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const got = (await rl.question(`Type ${id} to confirm: `)).trim();
  rl.close();
  if (got !== id) throw new Error('not confirmed');
  return 'owner (terminal)';
}

/** What the owner typed in this folder's Claude Code sessions in the last day: their own messages only, never a
 * tool result, a skill's text or a reminder. An agent can type an id; it cannot type into the owner's chat. */
export function ownerLines({ hours = 24, session = '' } = {}) {
  const dir = transcriptsDir();
  if (!fs.existsSync(dir)) return [];
  const since = Date.now() - hours * 3600000;
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl') && (!session || x === `${session}.jsonl`))) {
    const p = path.join(dir, f);
    if (fs.statSync(p).mtimeMs < since) continue;
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      let m;
      try { m = JSON.parse(line); } catch { continue; }
      if (m.type !== 'user' || m.isMeta || m.isSidechain || m.toolUseResult || Date.parse(m.timestamp || 0) < since) continue;
      // typed by a person: not a session's opening prompt from another session ("local"), not a loop wake-up or a
      // task notification ("recorded")
      if (m.rowSource || m.wakeupSource) continue;
      const c = m.message?.content;
      const parts = typeof c === 'string' ? [c] : Array.isArray(c) && !c.some((x) => x.type === 'tool_result') ? c.filter((x) => x.type === 'text').map((x) => x.text) : [];
      for (const t of parts) {
        const args = t.match(/<command-args>([\s\S]*?)<\/command-args>/);
        if (args) out.push(args[1]);
        else if (!/^\s*</.test(t)) out.push(t);
      }
    }
  }
  return out;
}

/** The owner's words, checked against what they typed in this folder: who relayed them, for the record. */
export const ownerSaid = (quote, relay) => chatConfirm('', quote, relay);

/** I-74: the owner's words are relayed only by the owner's own session (/ask). A kit run cycle, the judge's run and a
 * swarm worker are known here by their environment; a make, play or lead session (and its subagents, which share its
 * id) by the guard, which knows each session's role. */
export function mayRelay() {
  if (process.env.KIT_RUN || process.env.KIT_JUDGE_RUN || process.env.KIT_WORKER) {
    throw new Error("--via-chat and --quote are refused in a kit run cycle, a judge run and a swarm worker: only the owner's own session (/ask) can relay the owner's words");
  }
}

const whole = (s) => String(s).replace(/\s+/g, ' ').trim();

/** The owner's latest message in the ask session relaying now: the guard marks each relay it lets through in
 * team/ledger/tools.jsonl (relay: true) with its session, and that session's transcript is <session>.jsonl. */
function latestInRelayingSession() {
  const since = Date.now() - 10 * 60000;
  const row = readLog('team/ledger/tools.jsonl').filter((r) => r.relay && !r.refused && r.run === 'session' && Date.parse(r.ts) >= since).at(-1);
  const session = path.basename(String(row?.session || ''));
  return session ? ownerLines({ session }).at(-1) : undefined;
}

/** The owner's word is one whole message they typed (whitespace runs collapsed, ends trimmed), never a piece of one,
 * and at least a sentence: 3 words and 12 characters. A fragment of a longer message can say the opposite of it. A
 * short reply ("go", "yes") stands only as the whole of the owner's latest message in the ask session relaying it. */
function chatConfirm(id, quote, relay) {
  mayRelay();
  const q = whole(quote || '');
  if (!q) throw new Error("--via-chat needs --quote: the owner's exact words from the chat");
  if (!String(relay || '').trim()) throw new Error('--via-chat needs --relay: the session that received the message');
  if (!ownerLines().some((l) => whole(l) === q)) {
    throw new Error(`"${q}" is not a whole message the owner typed in this folder's chats in the last day: quote their whole message exactly, or ask them`);
  }
  if ((q.split(' ').length < 3 || q.length < 12) && whole(latestInRelayingSession() ?? '') !== q) {
    throw new Error(`"${q}" is too short to stand as the owner's word: at least 3 words and 12 characters, unless it is the whole of their latest message in this ask session. Ask them to say it in a sentence`);
  }
  return `owner (chat, relayed by ${relay.trim()})`;
}

export async function decide(id, status, { note = '', answer = '', viaChat = false, quote = '', relay = '', interactive } = {}) {
  if (!DECIDED.includes(status)) throw new Error(`status must be one of ${DECIDED.join(', ')}`);
  const r = get(id);
  if (r.status !== 'open') throw new Error(`${id} is ${r.status}, not open`);
  const by = viaChat ? chatConfirm(id, quote, relay) : await terminalConfirm(id, interactive);
  const rec = { id, status, decision: status, note, answer, decided: now(), decidedBy: by };
  if (viaChat) rec.ownerQuote = quote.trim();
  append(LOG, rec);
  if (r.kind === 'release' && status === 'approved' && r.bet) {
    const fs = await import('node:fs');
    const src = file('team', 'judge', r.bet, 'play.steps');
    if (fs.existsSync(src)) {
      fs.mkdirSync(file('product', 'journeys', 'accepted'), { recursive: true });
      fs.copyFileSync(src, file('product', 'journeys', 'accepted', `${r.bet}.steps`));
    }
  }
  if (r.kind === 'release' && status === 'denied') {
    const { learn } = await import('./vault.mjs');
    learn(`the owner rejected ${r.bet}: ${note || 'no reason given'}`, { evidence: `${id}${viaChat ? ` ("${quote.trim()}")` : ''}`, bet: r.bet, from: 'owner' });
  }
  return rec;
}

/** The owner's latest decision of a kind on a bet: 'approved', 'denied', 'answered', or '' (none yet). */
export function decisionFor(bet, kind) {
  const hit = all()
    .filter((r) => r.bet === bet && r.kind === kind && r.decision)
    .sort((a, b) => (a.decided < b.decided ? -1 : 1))
    .at(-1);
  return hit ? hit.decision : '';
}

export const pendingFor = (bet, kind) => openItems().some((r) => r.bet === bet && r.kind === kind);

export function done(id, { note = '' } = {}) {
  const r = get(id);
  if (!DECIDED.includes(r.status)) throw new Error(`${id} is ${r.status}: only a decided request can be closed`);
  return append(LOG, { id, status: 'done', note, closed: now() });
}

export function withdraw(id, { note = '' } = {}) {
  const r = get(id);
  if (r.status !== 'open') throw new Error(`${id} is ${r.status}, not open`);
  return append(LOG, { id, status: 'withdrawn', note, closed: now() });
}

/** Agenda rows: decided requests to act on. Open ones are the owner's, so they are listed, not worked. */
export function tasks() {
  return ready().map((r) => {
    let cmd = `act on it, then ./kit outbox done ${r.id} --note "<what was done>"`;
    if (r.kind === 'preview' && r.bet) cmd = r.status === 'approved' ? `nothing to change: ./kit outbox done ${r.id}` : `change the design and the screens as the owner said, rework ${r.bet} if it is already built, then ./kit outbox done ${r.id}`;
    if (r.kind === 'opportunities') cmd = `for each idea the owner picked: ./kit bet new ... --from ${r.id}; write the ones they passed on, with their reason, under "## Passed" in ${r.pack || 'the pack'} so they come back only with new evidence; then ./kit outbox done ${r.id}`;
    if (r.kind === 'discovery' && r.bet) cmd = r.status === 'denied' ? `./kit bet drop ${r.bet} --reason "the owner: ${r.note || 'not worth exploring'}", then ./kit outbox done ${r.id}` : `carry their focus into the concepts for ${r.bet}, then ./kit outbox done ${r.id}`;
    if (r.kind === 'concepts' && r.bet) cmd = r.status === 'denied' ? `new concepts for ${r.bet} from the owner's reason, a new pack, then ./kit outbox done ${r.id}` : `design ${r.bet} on the direction the owner picked (write it in team/design/${r.bet}.md), then ./kit outbox done ${r.id}`;
    if (r.kind === 'release' && r.bet && r.status === 'approved') cmd = `./kit bet advance ${r.bet}, then ./kit outbox done ${r.id}`;
    if (r.kind === 'release' && r.bet && r.status === 'denied') {
      cmd = `add the owner's note as a Given/When/Then to the bet's journey, ./kit bet rework ${r.bet} --note "<their words>", then ./kit outbox done ${r.id}`;
    }
    return {
      p: 1,
      kind: ['release', 'preview'].includes(r.kind) ? 'feedback' : 'outbox',
      ...(r.kind === 'opportunities' ? { starts: true } : {}), // opening the owner's picks starts new bets (I-80)
      what: `${r.id} ${r.status}: ${r.title}${r.note ? ` (owner: ${r.note})` : ''}${r.answer ? ` (answer: ${r.answer})` : ''}`,
      why: `the owner decided (${r.decidedBy})`,
      cmd,
    };
  });
}
