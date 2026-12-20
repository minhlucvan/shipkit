// `kit check`: the one command that says whether the work is done, across the team folder and every repo in
// team/repos.json (or one, with --repo). Rules live here and in team/rules/<repo>.json, not in prose: an agent
// copies the code nearest to it, so the boundaries must be enforced, not described. Per repo:
//
//   boundary    an import from a layer its rules do not allow (dynamic imports and require included)
//   purity      I/O imported or used inside a pure layer (core, contracts)
//   size        a file over its line cap (surfaces are thin: 150)
//   reference   a link in a README (code) or any document (other kinds) to a file that no longer exists
//   exemplar    an exemplar named in its rules that does not exist
//   command     the repo's own lint, types and tests ("commands"), run in the repo, last
// For the team folder: links in CLAUDE.md and the vault, and tools without tests. Then `kit replay` when any repo
// can be opened by a user.
//
// Every finding says why and how to fix it. Existing debt is listed in team/ledger/debt.json by file and rule; a count
// may fall (`--ratchet` lowers the baseline) but never rise. Exceptions are by exact path, with a reason and what
// would make the exception wrong. A part that cannot run says so: nothing passes silently.
import * as grow from './grow.mjs';
import * as vault from './vault.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as repos from './repos.mjs';
import { file, root } from './store.mjs';

const JS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.mts', '.cts']);
const PY = new Set(['.py']);
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.venv', '__pycache__', '.next', 'coverage']);
const DEBT = 'team/ledger/debt.json';

/** The repos a check covers: { name, kind, dir, rules }. */
export function targets(only = '') {
  const all = repos.list().map((r) => ({ ...r, rules: { layers: [], ...repos.rules(r.name) } }));
  if (!only) return all;
  return [all.find((r) => r.name === only) || repos.get(only)];
}

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

const relTo = (dir, p) => path.relative(dir, p).split(path.sep).join('/');

/** Remove comments so a rule written in a comment never trips the check. Line count is kept. */
export function stripComments(src, ext) {
  const keepLines = (m) => m.replace(/[^\n]/g, '');
  if (PY.has(ext)) return src.replace(/(^|[^'"\w])#.*$/gm, '$1');
  return src.replace(/\/\*[\s\S]*?\*\//g, keepLines).replace(/(^|[^:'"\w])\/\/.*$/gm, '$1');
}

/** Import specifiers with their line numbers. */
export function imports(src, ext) {
  const out = [];
  const lines = src.split('\n');
  const res = JS.has(ext)
    ? [/\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g]
    : [/^\s*from\s+([\w.]+)\s+import\b/g, /^\s*import\s+([\w.]+(?:\s*,\s*[\w.]+)*)/g];
  lines.forEach((line, i) => {
    for (const re of res) {
      re.lastIndex = 0;
      for (let m = re.exec(line); m; m = re.exec(line)) {
        for (const spec of m[1].split(',')) out.push({ spec: spec.trim(), line: i + 1 });
      }
    }
  });
  return out;
}

/** A specifier as a project path ('app/core/x'), or null for an external package. */
export function resolve(spec, fromFile, ext, rules) {
  if (PY.has(ext)) {
    if (spec.startsWith('.')) {
      const dots = spec.match(/^\.+/)[0].length;
      let d = path.posix.dirname(fromFile);
      for (let i = 1; i < dots; i++) d = path.posix.dirname(d);
      return path.posix.join(d, spec.slice(dots).replaceAll('.', '/'));
    }
    const p = spec.replaceAll('.', '/');
    return rules.layers.some((l) => p === l.path || p.startsWith(`${l.path}/`)) || p.startsWith('app/') ? p : null;
  }
  if (spec.startsWith('.')) return path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  for (const [alias, target] of Object.entries(rules.aliases || {})) {
    if (alias.endsWith('/') && spec.startsWith(alias)) return target + spec.slice(alias.length);
  }
  return null;
}

const layerOf = (p, rules) =>
  rules.layers.filter((l) => p === l.path || p.startsWith(`${l.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];

const longest = (p, map) =>
  Object.keys(map)
    .filter((k) => k !== 'default' && (p === k || p.startsWith(`${k}/`)))
    .sort((a, b) => b.length - a.length)[0];

const EXAMPLE = /^\s*(\/\/|"""|#)\s*Exemplar:/;

/** The starter example teaches the layers until real code exists; then it is dead code agents would copy. */
function exampleLeft(t) {
  const rules = t.rules;
  const src = (rules.roots || []).flatMap((d) => [...walk(path.join(t.dir, d))]).filter((p) => (JS.has(path.extname(p)) || PY.has(path.extname(p))) && fs.statSync(p).size > 0);
  const ex = src.filter((p) => EXAMPLE.test(fs.readFileSync(p, 'utf8').split('\n')[0]));
  if (!ex.length || ex.length === src.length) return [];
  return ex.map((p) => ({ rule: 'example', repo: t.name, file: relTo(t.dir, p), line: 1, why: 'the starter example is still here next to real code: agents copy what they see', fix: `point team/rules/${t.name}.json "exemplars" at your own files, then delete the example with its test (a surface you kept: drop its "Exemplar:" first line)` }));
}

function scanSource(t) {
  const rules = t.rules;
  const findings = [];
  const notes = [];
  let other = 0;
  for (const abs of (rules.roots || []).flatMap((d) => [...walk(path.join(t.dir, d))])) {
    const ext = path.extname(abs);
    const f = relTo(t.dir, abs);
    if (f.endsWith('README.md') || path.basename(f).startsWith('.')) continue;
    if (!JS.has(ext) && !PY.has(ext)) {
      if (/\.(go|rs|java|kt|rb|php|cs|swift|c|cc|cpp|h)$/.test(f)) other++;
      continue;
    }
    const raw = fs.readFileSync(abs, 'utf8');
    const src = stripComments(raw, ext);
    const from = layerOf(f, rules);

    const n = raw.split('\n').length;
    const capKey = longest(f, rules.maxLines || {});
    const cap = capKey ? rules.maxLines[capKey] : rules.maxLines?.default;
    if (cap && n > cap) {
      findings.push({ rule: 'size', repo: t.name, file: f, line: 1, why: `${n} lines, over the cap of ${cap}${capKey ? ` for ${capKey}` : ''}`, fix: from?.name === 'surfaces' ? 'move rules into core and I/O into adapters; a surface only composes' : 'split it by what each part owns' });
    }
    if (!from) continue;

    const pure = rules.pure?.[from.path];
    for (const { spec, line } of imports(src, ext)) {
      const target = resolve(spec, f, ext, rules);
      if (target) {
        const to = layerOf(target, rules);
        if (to && to.name !== from.name && !from.may.includes(to.name)) {
          findings.push({ rule: 'boundary', repo: t.name, file: f, line, why: `${from.name} imports ${to.name} (${spec}); ${from.name} may import only ${from.may.join(', ') || 'nothing'}`, fix: to.name === 'surfaces' || (rules.layers.indexOf(to) > rules.layers.indexOf(from)) ? 'invert it: put the shared shape in the contracts, or pass the dependency in from the layer above' : `import it through an allowed layer` });
        }
      } else if (pure?.imports?.includes(spec) || pure?.imports?.includes(spec.split('.')[0])) {
        findings.push({ rule: 'purity', repo: t.name, file: f, line, why: `${from.name} is pure but imports ${spec}`, fix: `move the I/O into an adapter and pass its result into ${from.name}` });
      }
    }
    if (pure?.tokens) {
      src.split('\n').forEach((text, i) => {
        for (const tok of pure.tokens) {
          if (text.includes(tok)) findings.push({ rule: 'purity', repo: t.name, file: f, line: i + 1, why: `${from.name} is pure but uses ${tok}`, fix: 'read it in an adapter or a surface and pass the value in' });
        }
      });
    }
  }
  if (other) notes.push(`${t.name}: ${other} source files in languages kit check does not parse (it covers JS/TS and Python): their imports were not checked`);
  return { findings, notes };
}

function linkFindings(abs, dir, repo) {
  const findings = [];
  if (!fs.existsSync(abs)) return findings;
  const text = fs.readFileSync(abs, 'utf8').replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ''));
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      const link = m[1];
      if (/^[a-z]+:/i.test(link)) continue;
      if (!fs.existsSync(path.resolve(path.dirname(abs), decodeURIComponent(link)))) {
        findings.push({ rule: 'reference', repo, file: relTo(dir, abs), line: i + 1, why: `links to ${link}, which does not exist`, fix: 'point the link at the file that owns this now, or remove the sentence' });
      }
    }
  });
  return findings;
}

/** The team folder: the constitution's and the vault's links, the vault's notes, the tools' tests. */
function scanTeam() {
  const findings = [];
  for (const x of vault.problems()) findings.push({ rule: 'knowledge', line: 1, ...x });
  const docs = [file('CLAUDE.md'), ...[...walk(file('team', 'knowledge'))].filter((p) => p.endsWith('.md') && !p.includes(`${path.sep}templates${path.sep}`))];
  for (const abs of docs) findings.push(...linkFindings(abs, root(), ''));
  return [...findings, ...grow.untested()];
}

function scanDocs(t) {
  const findings = [];
  const docs = t.kind === 'code' ? (t.rules.roots || []).flatMap((d) => [...walk(path.join(t.dir, d))]).filter((p) => p.endsWith('README.md')) : [...walk(t.dir)].filter((p) => p.endsWith('.md'));
  for (const abs of docs) findings.push(...linkFindings(abs, t.dir, t.name));
  for (const [what, p] of Object.entries(t.rules.exemplars || {})) {
    if (!fs.existsSync(path.join(t.dir, p))) findings.push({ rule: 'exemplar', repo: t.name, file: p, line: 1, why: `exemplar "${what}" in team/rules/${t.name}.json points at ${p}, which does not exist`, fix: 'name the file a new one should copy, or drop the entry' });
  }
  return findings;
}

function applyExceptions(findings, t) {
  const ex = t.rules.exceptions || [];
  const hit = (e, f) => (e.path.endsWith('/') ? f.startsWith(e.path) : e.path === f);
  return findings.filter((x) => !ex.some((e) => hit(e, x.file) && (!e.rule || e.rule === x.rule)));
}

const debtKey = (x) => `${repos.show(x.repo, x.file)}::${x.rule}`;

function counts(findings) {
  const c = {};
  for (const x of findings) c[debtKey(x)] = (c[debtKey(x)] || 0) + 1;
  return c;
}

export function readDebt() {
  const p = file(DEBT);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
}

/** Static part: the team folder, then each repo's boundaries, purity, size, references and exemplars. */
export function runStatic({ repo = '', teamOnly = false } = {}) {
  const all = repo ? [] : scanTeam();
  const notes = [];
  for (const t of teamOnly ? [] : targets(repo)) {
    const src = t.kind === 'code' ? scanSource(t) : { findings: [], notes: [] };
    notes.push(...src.notes);
    all.push(...applyExceptions([...src.findings, ...scanDocs(t), ...(t.kind === 'code' ? exampleLeft(t) : [])], t));
  }
  if (!repo && !teamOnly && !repos.list().length) notes.push('no repos yet: ./kit repo new NAME --kind code|prototype|design|doc');
  const debt = readDebt();
  const now = counts(all);
  const failing = [];
  const known = [];
  for (const [k, n] of Object.entries(now)) {
    const xs = all.filter((x) => debtKey(x) === k);
    if (n > (debt[k] || 0)) failing.push(...xs);
    else known.push(...xs);
  }
  return { failing, known, notes, counts: now, debt };
}

/** One of a repo's declared commands, run in the repo's folder. Only commands from its rules ever reach this shell. */
const runIn = (t, cmd, stdio = 'pipe') => spawnSync(cmd, { cwd: t.dir, shell: true, encoding: 'utf8', env: { ...process.env, KIT_TEAM: root() }, maxBuffer: 32 * 1024 * 1024, stdio });

export function runCommands({ repo = '' } = {}) {
  const out = [];
  for (const t of targets(repo)) {
    if (t.kind === 'code' && !t.rules.commands?.length) out.push({ cmd: `${t.name}: (none)`, ok: null, note: `${t.name}: no commands in team/rules/${t.name}.json: lint, types and tests were not run. Add them when it gets a stack.` });
    for (const cmd of t.rules.commands || []) {
      const p = runIn(t, cmd);
      const tail = `${p.stdout || ''}${p.stderr || ''}`.trim().split('\n').slice(-15).join('\n');
      out.push({ cmd: `${t.name}: ${cmd}`, ok: p.status === 0, exit: p.status, tail });
    }
  }
  const opens = targets(repo).some((t) => t.rules.app?.url);
  if (opens && process.env.KIT_NO_REPLAY !== '1') {
    const cli = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'cli.mjs');
    const p = spawnSync('node', [cli, 'replay'], { cwd: root(), encoding: 'utf8', env: { ...process.env, KIT_ROOT: root() }, timeout: 600000 });
    const text = `${p.stdout || ''}${p.stderr || ''}`.trim();
    if (/^note:/.test(text)) out.push({ cmd: './kit replay', ok: null, note: text.slice(6) });
    else out.push({ cmd: './kit replay (each app in a real browser: loads clean, and every accepted journey still works)', ok: p.status === 0, exit: p.status, tail: text.split('\n').slice(-15).join('\n') });
  }
  return out;
}

const TEST = /test|spec|jest|mocha/i;

/** `kit test --repo R`: the repo's test command (the entries of its "commands" that name test, spec, jest or mocha),
 * run in its folder, the output shown and the exit code passed back, so an agent that may run only ./kit can run the
 * tests. It takes --repo and nothing else: no argument reaches a shell, so it never runs a command the rules do not
 * declare. Returns the exit code. */
export function runTests(extra = [], flags = {}) {
  if (extra.length || Object.keys(flags).some((k) => k !== 'repo') || typeof flags.repo !== 'string' || !flags.repo) {
    throw new Error('kit test takes only --repo R: it runs the test command team/rules/R.json declares, and nothing else');
  }
  const [t] = targets(flags.repo);
  const cmds = (t.rules.commands || []).filter((c) => TEST.test(c));
  if (!cmds.length) throw new Error(`no test command in team/rules/${t.name}.json "commands" (${(t.rules.commands || []).join('; ') || 'none'}): add the one that runs the repo's tests`);
  for (const cmd of cmds) {
    console.log(`${t.name}: ${cmd}`);
    const p = runIn(t, cmd, 'inherit');
    if (p.status !== 0) return p.status ?? 1;
  }
  return 0;
}

/** Lower the debt baseline to today's counts (never raises it). `adopt` records today's counts once for a linked
 * repo (code that existed before the team) that has no baseline yet. */
export function ratchet({ adopt = false, repo = '' } = {}) {
  const debt = readDebt();
  const next = {};
  if (adopt) {
    const linked = targets(repo).filter((t) => t.linked && t.kind === 'code');
    if (!linked.length) throw new Error('a debt baseline is only for code that existed before the team (a linked repo); new code must pass');
    const fresh = linked.filter((t) => !Object.keys(debt).some((k) => k.startsWith(`${t.name}:`)));
    if (!fresh.length) throw new Error('a debt baseline already exists: it can only go down (kit check --ratchet)');
    Object.assign(next, debt);
    for (const t of fresh) for (const [k, n] of Object.entries(runStatic({ repo: t.name }).counts)) next[k] = n;
  } else {
    const { counts: now } = runStatic();
    for (const [k, n] of Object.entries(debt)) if ((now[k] || 0) > 0) next[k] = Math.min(n, now[k]);
  }
  fs.mkdirSync(path.dirname(file(DEBT)), { recursive: true });
  fs.writeFileSync(file(DEBT), `${JSON.stringify(next, null, 2)}\n`);
  return { before: debt, after: next };
}

export function render(s, cmds = []) {
  const out = [];
  for (const x of s.failing) out.push(`FAIL ${x.rule} ${repos.show(x.repo, x.file)}:${x.line}\n     why: ${x.why}\n     fix: ${x.fix}`);
  if (s.known.length) out.push(`debt (listed in ${DEBT}, not a precedent: do not copy it): ${s.known.length} findings`);
  for (const n of s.notes) out.push(`note: ${n}`);
  for (const c of cmds) {
    if (c.ok === null) out.push(`note: ${c.note}`);
    else out.push(`${c.ok ? 'pass' : 'FAIL'} ${c.cmd}${c.ok ? '' : ` (exit ${c.exit})\n${c.tail}`}`);
  }
  const ok = s.failing.length === 0 && cmds.every((c) => c.ok !== false);
  out.push(ok ? 'check: green' : 'check: red');
  return { text: out.join('\n'), ok };
}
