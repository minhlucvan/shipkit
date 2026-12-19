// The knowledge vault and the lessons queue.
// Vault: team/knowledge/ holds typed notes (frontmatter: type, title, date, status, source, checked) linked with
// [[wikilinks]] and reached from `00 Index.md`, whose table between the auto markers is rebuilt by `kit kb index`.
// The code is the record; the vault holds what the code cannot say, designed before it is filled.
// Lessons: a queue, not an archive. At most `lessonsCap` open; a lesson leaves the queue only by naming the step
// it changed and the commit that changed it. "A lesson without a changed step is a note."
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { append, config, file, localDate, merged, nextId, now, root } from './store.mjs';

export const TYPES = {
  map: { dir: '.', why: 'where things live; how to run, test and ship (one note: map.md)' },
  area: { dir: 'areas', why: 'one part of the code or product: what it does, its rules, its traps' },
  decision: { dir: 'decisions', why: 'a choice that outlives a bet: context, decision, consequences' },
  user: { dir: 'users', why: 'one kind of user, from evidence: who, their job to be done, today\'s cost, their own words' },
  rival: { dir: 'rivals', why: 'a product users could choose instead: price, what users praise and hate, where we beat it' },
  domain: { dir: 'domain', why: 'a rule of the business or of a customer that the code must respect' },
  source: { dir: 'sources', why: 'the digest of a ticket, thread, email or document, linked to the original' },
};
const STATUS = ['current', 'stale', 'superseded'];
const SKIP = new Set(['README.md', '00 Index.md']);
const INDEX = '00 Index.md';
const AUTO = /<!-- auto:start -->[\s\S]*?<!-- auto:end -->/;

const kdir = () => file('team', 'knowledge');
const slug = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

function walk(d, out = []) {
  if (!fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'templates') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.md') && !SKIP.has(e.name)) out.push(p);
  }
  return out;
}

export function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const o = {};
  for (const l of m[1].split('\n')) {
    const i = l.indexOf(':');
    if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim();
  }
  return o;
}

export function notes() {
  return walk(kdir()).map((p) => {
    const text = fs.readFileSync(p, 'utf8');
    return { file: path.relative(root(), p), name: path.basename(p, '.md'), meta: frontmatter(text) || {}, text };
  });
}

export function create(type, title, { source = '' } = {}) {
  if (!TYPES[type]) throw new Error(`type must be one of: ${Object.entries(TYPES).map(([k, v]) => `${k} (${v.why})`).join('; ')}`);
  if (!String(title || '').trim()) throw new Error('give the note a title');
  if (!String(source).trim()) throw new Error('--source: the file, commit, ticket, thread or email this comes from, with its date');
  const dir = path.join(kdir(), TYPES[type].dir);
  const name = type === 'map' ? 'map' : type === 'decision' ? `${String(walk(dir).length + 1).padStart(3, '0')}-${slug(title)}` : slug(title);
  const p = path.join(dir, `${name}.md`);
  if (fs.existsSync(p)) throw new Error(`${path.relative(root(), p)} exists: update it instead`);
  const tpl = path.join(kdir(), 'templates', `${type}.md`);
  const body = fs.existsSync(tpl) ? fs.readFileSync(tpl, 'utf8').replace(/^---\n[\s\S]*?\n---\n?/, '') : `\n# ${title}\n`;
  fs.mkdirSync(dir, { recursive: true });
  const d = localDate();
  fs.writeFileSync(p, `---\ntype: ${type}\ntitle: ${title.trim()}\ndate: ${d}\nstatus: current\nsource: ${source.trim()}\nchecked: ${d}\n---\n${body.replaceAll('{{title}}', title.trim())}`);
  index();
  return path.relative(root(), p);
}

function table() {
  const rows = notes().filter((n) => n.meta.type);
  const out = [];
  for (const t of Object.keys(TYPES)) {
    const of = rows.filter((n) => n.meta.type === t).sort((a, b) => a.name.localeCompare(b.name));
    if (!of.length) continue;
    out.push(`\n**${t}** (${TYPES[t].why})\n`);
    for (const n of of) out.push(`- [[${n.name}]] ${n.meta.title || ''}${n.meta.status && n.meta.status !== 'current' ? ` (${n.meta.status})` : ''}`);
  }
  return `<!-- auto:start -->\n${out.join('\n').trim() || '_no notes yet_'}\n<!-- auto:end -->`;
}

export function index() {
  const p = path.join(kdir(), INDEX);
  const head = '# Index\n\nStart here. One line per note; open only what the work needs. Rebuilt by `./kit kb index`.\n\n';
  const s = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : `${head}<!-- auto:start -->\n<!-- auto:end -->\n`;
  fs.writeFileSync(p, AUTO.test(s) ? s.replace(AUTO, table()) : `${s}\n${table()}\n`);
  return path.relative(root(), p);
}

/** For kit check: every note typed and sourced, every [[link]] resolves, the index is current. */
export function problems() {
  const out = [];
  const all = notes();
  const names = new Set(all.map((n) => n.name));
  for (const n of all) {
    const m = n.meta;
    if (!m.type) {
      if (!/^(Source|Sources):\s*\S/im.test(n.text)) out.push({ file: n.file, why: 'a note without frontmatter (type, source) cannot be found or trusted', fix: './kit kb new TYPE "TITLE" --source S, and move the text there; or delete it' });
      continue;
    }
    if (!TYPES[m.type]) out.push({ file: n.file, why: `unknown note type "${m.type}"`, fix: `use one of ${Object.keys(TYPES).join(', ')}` });
    if (!m.source) out.push({ file: n.file, why: 'no source: a note that cannot be checked cannot be trusted', fix: 'add "source: <file, commit, ticket, thread or email, with date>"' });
    if (m.status && !STATUS.includes(m.status)) out.push({ file: n.file, why: `status must be ${STATUS.join(', ')}`, fix: 'fix the frontmatter' });
    for (const [, link] of n.text.matchAll(/\[\[([^\]|#]+)/g)) {
      if (!names.has(link.trim()) && !fs.existsSync(file(link.trim()))) out.push({ file: n.file, why: `[[${link}]] links to nothing`, fix: 'point it at an existing note or file, or remove it' });
    }
  }
  const ix = path.join(kdir(), INDEX);
  if (all.some((n) => n.meta.type)) {
    const cur = fs.existsSync(ix) ? (fs.readFileSync(ix, 'utf8').match(AUTO) || [''])[0] : '';
    if (cur !== table()) out.push({ file: `team/knowledge/${INDEX}`, why: 'the index does not list the notes as they are', fix: './kit kb index' });
  }
  return out;
}

/** Notes due a recheck: checked longer ago than `recheckDays`, or marked stale. */
export function stale() {
  const days = config().recheckDays ?? 60;
  const cut = new Date();
  cut.setDate(cut.getDate() - days);
  const before = localDate(cut);
  return notes().filter((n) => n.meta.type && (n.meta.status === 'stale' || (n.meta.status !== 'superseded' && (n.meta.checked || n.meta.date || '') < before)));
}

// ---------------------------------------------------------------- lessons
const LESSONS = 'team/ledger/lessons.jsonl';
export const lessons = () => [...merged(LESSONS).values()];
export const openLessons = () => lessons().filter((l) => l.status === 'open');

export function learn(symptom, { evidence = '', bet = '', from = 'loop' } = {}) {
  if (!String(symptom || '').trim()) throw new Error('say what went wrong, as it was seen');
  if (!String(evidence).trim()) throw new Error('--evidence: where it was seen (a verdict, the owner\'s words, a log line, a commit)');
  const id = nextId('L', merged(LESSONS).keys());
  return append(LESSONS, { id, ts: now(), symptom: symptom.trim(), evidence: evidence.trim(), bet, from, status: 'open' });
}

export function absorb(id, { step = '', commit = '' } = {}) {
  const l = merged(LESSONS).get(id);
  if (!l) throw new Error(`no lesson ${id}`);
  if (l.status !== 'open') throw new Error(`${id} is ${l.status}`);
  if (!step || !commit) throw new Error('--step FILE (the check, tool, skill or rule that now catches it) and --commit SHA (the commit that changed it)');
  let changed = [];
  try {
    changed = execFileSync('git', ['show', '--name-only', '--format=', commit], { cwd: root(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  } catch {
    throw new Error(`${commit} is not a commit here`);
  }
  if (!changed.includes(step)) throw new Error(`${commit} does not change ${step}: a lesson without a changed step is a note`);
  return append(LESSONS, { id, status: 'absorbed', step, commit, absorbed: now() });
}

export function dropLesson(id, { note = '' } = {}) {
  if (!String(note).trim()) throw new Error('--note: why this is not a lesson (noise, one-off, already caught by ...)');
  return append(LESSONS, { id, status: 'dropped', note, closed: now() });
}

export function stats() {
  const all = lessons();
  const absorbed = all.filter((l) => l.status === 'absorbed').length;
  const open = all.filter((l) => l.status === 'open').length;
  return { open, absorbed, rate: absorbed + open ? absorbed / (absorbed + open) : null };
}

export function tasks() {
  const c = config();
  const cap = c.lessonsCap ?? 20;
  const open = openLessons();
  const rows = [];
  if (open.length > cap) rows.push({ p: 0, kind: 'lessons', what: `${open.length} open lessons, over the cap of ${cap}`, why: 'a queue that only grows is a diary', cmd: 'absorb or drop the oldest until under the cap' });
  for (const l of open.slice(0, 3)) {
    rows.push({ p: 2, kind: 'lesson', what: `${l.id} ${l.symptom}`, why: `seen: ${l.evidence}`, cmd: `change the step that should have caught it (a check, then a tool, then a skill step, prose last), commit, then ./kit lesson absorb ${l.id} --step FILE --commit SHA` });
  }
  return rows;
}
