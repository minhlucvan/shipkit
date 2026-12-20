// The team's repos. The team folder holds the process (product/, team/); everything the team makes lives in
// repos/, one git repository each, with a kind:
//   code       the product's code: layers, the stack's commands, kit check, the floor, the reviewer, the judge
//   prototype  a clickable prototype: served and judged like a product, previewed to the owner before code
//   design     screens and the design system
//   doc        documents for users or the team
// team/repos.json registers them ({ "web": { "kind": "code", "path": "repos/web" } }, written by ./kit only), and
// team/rules/<repo>.json holds each one's rules: layers, caps, exemplars, its commands and how to start it. A repo
// made elsewhere is linked, not moved: repos/<name> becomes a link to it and nothing inside it changes.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { file, root } from './store.mjs';

export const KINDS = ['code', 'prototype', 'design', 'doc'];
const REG = 'team/repos.json';
const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'repos');
// git's empty tree: the base of a repo that did not exist when a bet started
export const EMPTY = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

const readJson = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : d);
const writeJson = (p, x) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `${JSON.stringify(x, null, 2)}\n`);
};

export const registry = () => readJson(file(REG), {});

/** A swarm worker checks and commits in its own worktree: KIT_WORKTREE="name=/abs/dir". */
function override(name) {
  const [n, d] = String(process.env.KIT_WORKTREE || '').split('=');
  return n === name && d ? d : '';
}

/** Every registered repo: { name, kind, dir (absolute), linked }. */
export function list() {
  return Object.entries(registry()).map(([name, r]) => ({ name, kind: r.kind, linked: r.linked || '', dir: override(name) || path.resolve(root(), r.path) }));
}

export function get(name) {
  const r = list().find((x) => x.name === name);
  if (!r) throw new Error(`no repo "${name}" in ${REG}: ${list().map((x) => x.name).join(', ') || 'none yet (./kit repo new NAME --kind code)'}`);
  return r;
}

export const rulesFile = (name) => file('team', 'rules', `${name}.json`);
export const rules = (name) => readJson(rulesFile(name), {});

export function git(name, args) {
  const cwd = name === '.' ? root() : get(name).dir;
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function head(name) {
  try {
    return git(name, ['rev-parse', 'HEAD']);
  } catch {
    return '';
  }
}

/** HEAD of the team folder ('.') and of every repo with a commit. */
export function heads() {
  const out = {};
  for (const n of ['.', ...list().map((r) => r.name)]) {
    const h = head(n);
    if (h) out[n] = h;
  }
  return out;
}

/** A repo-relative path as the team sees it. */
export const show = (name, f) => (name && name !== '.' ? `${name}:${f}` : f);

const NAME = /^[a-z][a-z0-9-]*$/;

/** The port of a repo's app: fixed per team folder and repo, so two projects on one machine do not collide on
 * the same default. The app reads it from $PORT; its rules' url carries it. */
export function port(name, teamRoot = root()) {
  return 5100 + (crypto.createHash('sha1').update(`${teamRoot}\0${name}`).digest().readUInt32BE(0) % 800);
}

/** These rules with their app url moved to the repo's own port. */
export function withPort(rules, name, teamRoot = root()) {
  if (!rules?.app?.url) return rules;
  return { ...rules, app: { ...rules.app, url: rules.app.url.replace(/:\d+(?=\/|$)/, `:${port(name, teamRoot)}`) } };
}

function register(name, rec, rulesInit) {
  if (!NAME.test(String(name || ''))) throw new Error('a repo name is lowercase letters, digits and dashes');
  if (!KINDS.includes(rec.kind)) throw new Error(`--kind must be one of ${KINDS.join(', ')}`);
  const reg = registry();
  if (reg[name]) throw new Error(`repo "${name}" is already registered`);
  writeJson(file(REG), { ...reg, [name]: rec });
  if (!fs.existsSync(rulesFile(name))) writeJson(rulesFile(name), withPort(rulesInit, name));
}

const gitIn = (dir) => (a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function author(g) {
  const who = (k, d) => {
    try {
      return g(['config', k]) || d;
    } catch {
      return d;
    }
  };
  return ['-c', `user.name=${who('user.name', 'shipkit')}`, '-c', `user.email=${who('user.email', 'shipkit@localhost')}`];
}

function commitAll(dir, message) {
  const g = gitIn(dir);
  g(['add', '-A']);
  g([...author(g), 'commit', '-qm', message]);
}

/** The team folder's git, when it has one with a first commit; null otherwise (an init still in progress). */
function teamGit() {
  const g = gitIn(root());
  try {
    return g(['rev-parse', '--show-toplevel']) === fs.realpathSync(root()) && g(['rev-parse', '--verify', '-q', 'HEAD']) ? g : null;
  } catch {
    return null;
  }
}

/** A new repo in repos/NAME from the kind's template, with its own git and its rules in team/rules/NAME.json. */
export function create(name, { kind = 'code', git: init = true } = {}) {
  const dir = file('repos', name);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`repos/${name} exists and is not empty: link it instead`);
  const tpl = path.join(TEMPLATES, kind);
  const rulesInit = readJson(path.join(tpl, 'rules.json'), {});
  // the registration is the kit's own write: it is committed right after it is written, before anything else can
  // fail, so a cycle cut off here never leaves a protected file dirty (that stops every loop). A tracked file someone
  // already edited is theirs: refuse, never sweep it into the kit's commit. A rules file already written for this
  // repo is input (register keeps it) and goes in with the registration.
  const g = init ? teamGit() : null;
  const own = [REG, path.relative(root(), rulesFile(name))];
  const status = g ? execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=no', '--', ...own], { cwd: root(), encoding: 'utf8' }) : '';
  const dirty = status.split('\0').filter((l) => /^.. /.test(l)).map((l) => l.slice(3));
  if (dirty.length) throw new Error(`${dirty.join(' and ')} has an uncommitted edit: commit it (./kit commit) or revert it first, so the kit does not commit it as its own`);
  register(name, { kind, path: `repos/${name}` }, rulesInit);
  if (g) {
    g(['add', '--', ...own]);
    g([...author(g), 'commit', '-qm', `kit: repo ${name} (${kind})`, '--', ...own]);
  }
  fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(tpl)) fs.cpSync(tpl, dir, { recursive: true, filter: (s) => path.relative(tpl, s) !== 'rules.json' });
  if (init) {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    commitAll(dir, `${name}: a ${kind} repo, started by the team`);
  }
  return { name, kind, dir };
}

/** What an existing repo already runs, so the team detects before it asks. */
export function detect(target) {
  const has = (f) => fs.existsSync(path.join(target, f));
  const commands = [];
  const allowedTools = [];
  const roots = ['src', 'lib', 'app', 'packages', 'apps', 'server', 'client', 'api', 'web'].filter((d) => has(d) && fs.statSync(path.join(target, d)).isDirectory());
  if (has('package.json')) {
    const scripts = readJson(path.join(target, 'package.json'), {}).scripts || {};
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : 'npm';
    for (const s of ['lint', 'typecheck', 'test']) if (scripts[s]) commands.push(`${pm} run ${s}`);
    allowedTools.push('Bash(node *)', `Bash(${pm} *)`, 'Bash(npx *)');
  }
  if (has('pyproject.toml') || has('requirements.txt') || has('setup.py')) {
    const py = has('pyproject.toml') ? fs.readFileSync(path.join(target, 'pyproject.toml'), 'utf8') : '';
    if (/ruff/.test(py)) commands.push('ruff check .');
    if (/mypy/.test(py)) commands.push('mypy .');
    commands.push(/pytest/.test(py) || has('pytest.ini') || has('conftest.py') ? 'python3 -m pytest -q' : "python3 -m unittest discover -p 'test_*.py'");
    allowedTools.push('Bash(python3 *)', 'Bash(pytest *)', 'Bash(ruff *)', 'Bash(mypy *)');
  }
  return { roots: roots.length ? roots : ['.'], commands, allowedTools };
}

/**
 * Link a repo that lives elsewhere: registered, reachable as repos/NAME, its rules detected into team/rules/NAME.json.
 * Nothing inside it is written. The owner links (it opens a folder outside the team's to the loop).
 */
export function link(name, target, { kind = 'code' } = {}) {
  const abs = path.resolve(target);
  if (!fs.existsSync(path.join(abs, '.git'))) throw new Error(`${abs} is not a git repository: a linked repo keeps its own history`);
  if (path.relative(root(), abs).split(path.sep)[0] !== '..' && !path.relative(root(), abs).startsWith('repos')) throw new Error('a repo inside the team folder belongs in repos/');
  const d = kind === 'code' ? detect(abs) : { roots: ['.'], commands: [], allowedTools: [] };
  const base = readJson(path.join(TEMPLATES, kind, 'rules.json'), {});
  const rulesInit = kind === 'code' ? { ...base, roots: d.roots, layers: [], pure: {}, aliases: {}, maxLines: { default: 400 }, commands: d.commands, exemplars: {} } : base;
  register(name, { kind, path: abs, linked: new Date().toISOString().slice(0, 10) }, rulesInit);
  const at = file('repos', name);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  if (!fs.existsSync(at)) fs.symlinkSync(abs, at);
  // the session may read and edit the linked folder: it is outside the team folder
  const sp = file('.claude', 'settings.json');
  const s = readJson(sp, {});
  s.permissions = s.permissions || {};
  s.permissions.additionalDirectories = [...new Set([...(s.permissions.additionalDirectories || []), abs])];
  writeJson(sp, s);
  return { name, kind, dir: abs, detected: d };
}
