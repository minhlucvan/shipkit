// The owner's inbox: ideas, questions, feedback and bugs captured by /ask (or typed with `kit inbox add`).
// /ask is read-and-capture only; what it cannot answer, or anything the owner wants acted on, lands here.
// The loop's agenda lists open items (feedback and bugs P1, ideas and questions P2) and closes them with
// `kit inbox done ID --note "<what happened>"`. Storage: team/bets/inbox.jsonl, append-only, merged by id.
import { append, merged, nextId, now } from './store.mjs';

const LOG = 'team/bets/inbox.jsonl';
export const KINDS = ['idea', 'question', 'feedback', 'bug'];

export const all = () => [...merged(LOG).values()];
export const openItems = () => all().filter((r) => r.status === 'open');

export const FOR = ['make', 'play'];

/** `source` is a label, 'agent' unless said otherwise. `proof`: the owner's own words, checked against what they typed
 * (outbox.ownerSaid, as outbox decisions are): { by, quote }. Only an entry with it is the owner's word. */
export function add(text, { kind = 'idea', source = 'agent', for: to = 'make', proof } = {}) {
  if (!FOR.includes(to)) throw new Error(`--for must be ${FOR.join(' or ')}`);
  const t = String(text || '').trim();
  if (!t) throw new Error('inbox add needs text');
  if (!KINDS.includes(kind)) throw new Error(`--kind must be one of ${KINDS.join(', ')}`);
  const id = nextId('I', merged(LOG).keys());
  return append(LOG, { id, kind, text: t, source, status: 'open', ts: now(), ...(to === 'play' ? { for: 'play' } : {}), ...(proof ? { by: proof.by, ownerQuote: proof.quote } : {}) });
}

export function done(id, { note = '', drop = false } = {}) {
  const r = merged(LOG).get(id);
  if (!r) throw new Error(`no inbox item ${id}`);
  if (r.status !== 'open') throw new Error(`${id} is already ${r.status}`);
  return append(LOG, { id, status: drop ? 'dropped' : 'done', note, closed: now() });
}

/** Agenda rows for open items. */
export function tasks() {
  return openItems().map((r) => ({
    p: r.kind === 'bug' || r.kind === 'feedback' ? 1 : 2,
    kind: 'inbox',
    loop: r.for || 'make',
    what: `${r.id} [${r.kind}] ${r.text.slice(0, 140)}`,
    why: `the owner's inbox (${r.source})`,
    cmd: `./kit inbox done ${r.id} --note "<answer, or where it went>"`,
  }));
}
