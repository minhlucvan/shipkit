// The floor: a change may raise the bar, never lower it. An autonomous team under pressure to get green has
// cheap ways to cheat: skip or delete a test, drop assertions, silence a linter or type checker, or loosen a rule
// in team/rules/<repo>.json. `kit floor` reads the diff of the team folder and of each repo since its base (a bet's
// bases, or BASE for one repo) and fails on any of them. It runs at the review gate, so nothing that lowered the
// floor reaches the owner. Exit 0 clean, 1 lowered, 2 could not run.
// A deliberate, justified exception is made by the owner, not the team.
import fs from 'node:fs';
import path from 'node:path';
import * as quality from './quality.mjs';
import * as repos from './repos.mjs';
import { file } from './store.mjs';

const TEST_FILE = /(^|\/)(test_[^/]+\.py|[^/]+_test\.py|[^/]+\.(test|spec)\.[cm]?[jt]sx?|__tests__\/.+)$/;
const SKIP = [
  [/\b(it|test|describe)\.(skip|todo)\(|\bx(it|describe|test)\(|\{\s*skip:\s*true/, 'a test is skipped'],
  [/\b(it|test|describe)\.only\(|\bf(it|describe)\(/, 'a test is focused with .only: the rest silently stop running'],
  [/@(unittest\.)?skip|pytest\.mark\.(skip|xfail)|self\.skipTest\(/, 'a test is skipped'],
];
const SILENCE = [
  [/eslint-disable|biome-ignore|@ts-ignore|@ts-nocheck|@ts-expect-error/, 'a linter or type error is silenced'],
  [/#\s*(type:\s*ignore|noqa|pragma:\s*no cover)|#\s*pylint:\s*disable/, 'a linter or type error is silenced'],
];
const PLACEHOLDER = [[/\b(TODO|FIXME|XXX)\b|not implemented|NotImplementedError|placeholder/i, 'a placeholder or TODO was added: finish it, or leave it out and say so in the hand-off']];
const ASSERT = /\bassert\b|\bexpect\(|\bself\.assert[A-Z]|\.should\b/;


/** Parse `git diff -U0` into { file: { added: [line], removed: [line], deleted, isNew } }. */
export function parseDiff(text) {
  const files = {};
  let cur = null;
  for (const l of text.split('\n')) {
    if (l.startsWith('diff --git ')) {
      cur = { added: [], removed: [], deleted: false, isNew: false };
      files[l.split(' b/').pop()] = cur;
    } else if (!cur) continue;
    else if (l.startsWith('deleted file')) cur.deleted = true;
    else if (l.startsWith('new file')) cur.isNew = true;
    else if (l.startsWith('+') && !l.startsWith('+++')) cur.added.push(l.slice(1));
    else if (l.startsWith('-') && !l.startsWith('---')) cur.removed.push(l.slice(1));
  }
  return files;
}

function rulesAt(rev, rel) {
  try {
    return JSON.parse(repos.git('.', ['show', `${rev}:${rel}`]));
  } catch {
    return null;
  }
}

// the kit's own state and the repos (each scanned in its own git) are not the team folder's diff
const TEAM_EX = ['.', ':(exclude)team/ledger', ':(exclude)team/bets', ':(exclude)team/judge', ':(exclude).kit', ':(exclude)repos'];

/** Ways team/rules.json got looser between two versions. */
export function loosened(a, b) {
  if (!a || !b) return [];
  const out = [];
  const may = (x) => Object.fromEntries((x.layers || []).map((l) => [l.name, new Set(l.may)]));
  const ma = may(a);
  const mb = may(b);
  for (const [name, set] of Object.entries(ma)) {
    if (!mb[name]) out.push(`layer "${name}" was removed`);
    else for (const m of mb[name]) if (!set.has(m)) out.push(`layer "${name}" may now import "${m}"`);
  }
  for (const [k, v] of Object.entries(a.maxLines || {})) if ((b.maxLines?.[k] ?? Infinity) > v) out.push(`maxLines "${k}" went up from ${v}`);
  for (const [k, v] of Object.entries(a.pure || {})) {
    const nb = b.pure?.[k];
    if (!nb) out.push(`"${k}" is no longer pure`);
    else for (const t of [...(v.imports || []), ...(v.tokens || [])]) if (![...(nb.imports || []), ...(nb.tokens || [])].includes(t)) out.push(`"${k}" may now use ${t}`);
  }
  const ex = (x) => new Set((x.exceptions || []).map((e) => `${e.path}::${e.rule}`));
  const ea = ex(a);
  for (const e of ex(b)) if (!ea.has(e)) out.push(`a new exception: ${e}`);
  for (const c of a.commands || []) if (!(b.commands || []).includes(c)) out.push(`stack command dropped: ${c}`);
  return out;
}

/** One git folder ('.' is the team folder) since its base. */
function scanOne(name, base) {
  const ex = name === '.' ? TEAM_EX : ['.'];
  let text;
  try {
    repos.git(name, ['rev-parse', '--verify', `${base}^{tree}`]);
    text = repos.git(name, ['diff', '-U0', '--no-color', '--no-renames', base, '--', ...ex]);
  } catch (e) {
    return { error: `cannot read the diff of ${name === '.' ? 'the team folder' : name} since ${base}: ${e.message.split('\n')[0]}` };
  }
  const findings = [];
  const files = parseDiff(text);
  const dir = name === '.' ? file() : repos.get(name).dir;
  for (const f of repos.git(name, ['ls-files', '--others', '--exclude-standard', '--', ...ex]).split('\n').filter(Boolean)) {
    try {
      files[f] = { added: fs.readFileSync(path.join(dir, f), 'utf8').split('\n'), removed: [], deleted: false };
    } catch {}
  }
  const at = (f) => repos.show(name === '.' ? '' : name, f);
  for (const [f, d] of Object.entries(files)) {
    const isTest = TEST_FILE.test(f);
    const subject = f.replace(/\.(test|spec)(\.[^.]+)$/, '$2').replace(/(^|\/)test_([^/]+)$/, '$1$2').replace(/(^|\/)([^/]+)_test(\.py)$/, '$1$2$3');
    if (isTest && d.deleted && !(subject !== f && files[subject]?.deleted)) findings.push({ file: at(f), why: 'a test file was deleted', fix: 'restore it; if the behaviour is gone, remove its scenario from the journey in the same change and say so' });
    for (const [re, why] of [...SKIP, ...SILENCE, ...(/\.(md|txt|json)$/.test(f) ? [] : PLACEHOLDER)]) {
      const hit = d.added.find((l) => re.test(l));
      if (hit) findings.push({ file: at(f), why, line: hit.trim().slice(0, 120), fix: 'fix the code or the test instead' });
    }
    if (isTest && !d.deleted) {
      const lost = d.removed.filter((l) => ASSERT.test(l)).length - d.added.filter((l) => ASSERT.test(l)).length;
      if (lost > 0) findings.push({ file: at(f), why: `${lost} assertion(s) removed and not replaced`, fix: 'keep the assertion, or replace it with a stronger one' });
    }
  }
  if (name === '.') {
    let before = null;
    try {
      before = repos.git('.', ['show', `${base}:product/quality.md`]);
    } catch {}
    const qp = file('product', 'quality.md');
    const gone = fs.existsSync(qp) ? quality.dropped(before, fs.readFileSync(qp, 'utf8')) : before && !quality.parse(before).template ? ['the whole file'] : [];
    if (gone.length) findings.push({ file: 'product/quality.md', why: `the quality gate got softer: dropped ${gone.join(', ')}`, fix: "restore it; a dimension is sharpened or added, and only the owner drops one" });
    const dirRules = file('team', 'rules');
    const now = fs.existsSync(dirRules) ? fs.readdirSync(dirRules).filter((f) => f.endsWith('.json')) : [];
    for (const f of now) {
      const rel = `team/rules/${f}`;
      for (const why of loosened(rulesAt(base, rel), JSON.parse(fs.readFileSync(path.join(dirRules, f), 'utf8')))) findings.push({ file: rel, why: `a rule got looser: ${why}`, fix: "revert it; loosening a rule is the owner's call" });
    }
  }
  return { findings };
}

/**
 * bases: { '.': sha, repo: sha } (a bet's bases) or a string (the team folder and every repo at that revision,
 * e.g. HEAD). A repo the team made after the bases were taken is scanned from empty; a repo linked later is not
 * the bet's work and is skipped.
 */
export function scan(bases = 'HEAD') {
  const all = ['.', ...repos.list().map((r) => r.name)];
  const plan = typeof bases === 'string' ? all.map((n) => [n, bases]) : Object.entries(bases);
  if (typeof bases !== 'string') {
    for (const r of repos.list()) if (!(r.name in bases) && !r.linked) plan.push([r.name, repos.EMPTY]);
  }
  const findings = [];
  const errors = [];
  for (const [name, base] of plan) {
    if (name === '.' && !repos.head('.')) continue;
    if (name !== '.' && !repos.list().some((r) => r.name === name)) continue;
    const r = scanOne(name, base);
    if (r.error) errors.push(r.error);
    else findings.push(...r.findings);
  }
  if (errors.length) return { ok: null, findings, error: errors.join('; ') };
  return { ok: findings.length === 0, findings };
}

export function render(r) {
  if (r.ok === null) return `floor: could not run: ${r.error}`;
  if (r.ok) return 'floor: held (no test skipped or deleted, no assertion lost, nothing silenced or left as a placeholder, no rule loosened)';
  return `${r.findings.map((x) => `LOWERED ${x.file}: ${x.why}${x.line ? `\n     ${x.line}` : ''}\n     fix: ${x.fix}`).join('\n')}\nfloor: lowered`;
}
