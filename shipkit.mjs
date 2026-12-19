#!/usr/bin/env node
// shipkit: create a team folder, adopt an existing repo, or update a team folder.
//
//   node shipkit.mjs <dir> --name <name> [--title "<Title>"] [--pack node|python] [--repo <name>]
//                    [--link [name=]<path>[:kind]]... [--no-git]
//   node shipkit.mjs --adopt <repo> [--team <dir>] [--name <name>] [--kind code]   a team for an existing repo
//   node shipkit.mjs --update <dir>
//
// A project is a team folder (CLAUDE.md, ./kit, product/, team/) plus repos/: everything the team makes, one git
// repository each, with a kind (code, prototype, design, doc), registered in team/repos.json with its rules in
// team/rules/<repo>.json. init copies seed/ and makes the first code repo, repos/<--repo, default app>, with the
// pack's files, commands and exemplars; with --link and no --pack it makes none. A linked repo stays where it is
// and nothing inside it changes. init refuses a non-empty target: an init is a create, never a merge.
//
// update replaces what the kit owns (.kit/ and ./kit), merges its settings (anchored deny rules replace the old
// unanchored ones), adds skills the project lacks, and lists the seed files the project has changed without
// touching them: the project's own lessons are kept, and the owner decides what to take.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SEED = path.join(HERE, 'seed');
const PACKS = path.join(HERE, 'packs');
export const packs = () => (fs.existsSync(PACKS) ? fs.readdirSync(PACKS).filter((p) => fs.existsSync(path.join(PACKS, p, 'pack.json'))) : []);

function* walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, x) => fs.writeFileSync(p, `${JSON.stringify(x, null, 2)}\n`);
export const kitVersion = () => fs.readFileSync(path.join(SEED, '.kit', 'VERSION'), 'utf8').trim();

/** Let an interactive session (`/loop /cycle`) run the same tools the headless runner may. */
function allow(target, tools) {
  if (!tools.length) return;
  const p = path.join(target, '.claude', 'settings.json');
  const s = fs.existsSync(p) ? readJson(p) : { permissions: {} };
  s.permissions = s.permissions || {};
  s.permissions.allow = [...new Set([...(s.permissions.allow || []), ...tools])];
  writeJson(p, s);
}

// "Edit(/team/ledger/**)" -> "Edit(team/ledger/**)": the unanchored form an older kit wrote, which also matched
// the same path anywhere below the folder (seed/.kit/ in a repo that develops a kit)
const unanchored = (rule) => rule.replace(/^(\w+)\(\//, '$1(');

/** The kit's settings (guard hook, deny, ask, allow) merged into a project's; its own entries stay. */
function mergeSettings(target) {
  const sp = path.join(target, '.claude', 'settings.json');
  const seed = readJson(path.join(SEED, '.claude', 'settings.json'));
  const mine = fs.existsSync(sp) ? readJson(sp) : {};
  const before = JSON.stringify(mine);
  mine.permissions = mine.permissions || {};
  for (const k of ['allow', 'deny', 'ask']) {
    const kit = seed.permissions[k] || [];
    const old = new Set(kit.filter((r) => unanchored(r) !== r).map(unanchored));
    mine.permissions[k] = [...new Set([...(mine.permissions[k] || []).filter((r) => !old.has(r)), ...kit])];
  }
  const theirs = (mine.hooks?.PreToolUse || []).filter((h) => !JSON.stringify(h).includes('.kit/hooks/guard.mjs'));
  mine.hooks = { ...(mine.hooks || {}), PreToolUse: [...theirs, ...seed.hooks.PreToolUse] };
  fs.mkdirSync(path.dirname(sp), { recursive: true });
  writeJson(sp, mine);
  return JSON.stringify(mine) !== before;
}

/** CHANGELOG.md sections newer than `from`, up to and including `to`. */
export function changelog(from, to) {
  const p = path.join(HERE, 'CHANGELOG.md');
  if (!fs.existsSync(p) || from === to) return '';
  const parts = fs.readFileSync(p, 'utf8').split(/^## /m).slice(1);
  const out = [];
  for (const part of parts) {
    const v = part.split(/\s/)[0];
    if (v === from) break;
    out.push(`## ${part.trim()}`);
  }
  return out.join('\n\n');
}

/** The kit's code, run against a team folder (its functions find the folder through KIT_ROOT). */
async function inTeam(target, fn) {
  const before = process.env.KIT_ROOT;
  process.env.KIT_ROOT = target;
  try {
    return fn(await import(path.join(SEED, '.kit', 'lib', 'repos.mjs')));
  } finally {
    if (before === undefined) delete process.env.KIT_ROOT;
    else process.env.KIT_ROOT = before;
  }
}

/** Tools a stack needs, for the headless agent and the open session alike. */
function addTools(target, tools, extra = {}) {
  const cp = path.join(target, 'team/config.json');
  const c = readJson(cp);
  for (const [k, v] of Object.entries(extra)) c[k] = typeof v === 'object' && !Array.isArray(v) ? { ...(c[k] || {}), ...v } : v;
  if (tools.length) c.agent = { ...(c.agent || {}), allowedTools: [...new Set([...(c.agent?.allowedTools || []), ...tools])] };
  writeJson(cp, c);
  allow(target, tools);
}

/** The pack's files into a code repo; its commands, exemplars and app into the repo's rules; its tools allowed. */
function applyPack(target, repo, pack) {
  const dir = path.join(PACKS, pack);
  if (!fs.existsSync(path.join(dir, 'pack.json'))) throw new Error(`no pack "${pack}": choose one of ${packs().join(', ')}`);
  const meta = readJson(path.join(dir, 'pack.json'));
  const into = path.join(target, 'repos', repo);
  for (const f of walk(dir)) {
    const rel = path.relative(dir, f);
    if (rel === 'pack.json') continue;
    fs.mkdirSync(path.dirname(path.join(into, rel)), { recursive: true });
    fs.copyFileSync(f, path.join(into, rel));
  }
  const rp = path.join(target, 'team', 'rules', `${repo}.json`);
  const r = readJson(rp);
  r.commands = [...(r.commands || []), ...(meta.rules?.commands || [])];
  r.exemplars = { ...(r.exemplars || {}), ...(meta.rules?.exemplars || {}) };
  if (meta.rules?.app) r.app = meta.rules.app;
  writeJson(rp, r);
  addTools(target, meta.allowedTools || [], meta.config || {});
  const cp = path.join(target, 'team/config.json');
  writeJson(cp, { ...readJson(cp), pack });
  return meta;
}

/** A file the team never edited: it is clean and its last commit is the kit's (made or updated by shipkit). */
function kitOwned(dir, rel) {
  if (!fs.existsSync(path.join(dir, '.git'))) return false;
  const g = (a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    if (g(['status', '--porcelain', '--', rel])) return false;
    const last = g(['log', '-1', '--format=%s', '--', rel]);
    return /^kit \S+ → \S+$/.test(last) || /: the team folder, from shipkit$/.test(last);
  } catch {
    return false;
  }
}

/** Commit just these paths, if the folder is a git repository and any of them changed. */
function commitPaths(dir, paths, message) {
  if (!fs.existsSync(path.join(dir, '.git'))) return false;
  const g = (a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const have = paths.filter((p) => fs.existsSync(path.join(dir, p)));
  g(['add', '-A', '--', ...have]);
  if (!g(['diff', '--cached', '--name-only', '--', ...have])) return false;
  const who = (k, d) => {
    try {
      return g(['config', k]) || d;
    } catch {
      return d;
    }
  };
  g(['-c', `user.name=${who('user.name', 'shipkit')}`, '-c', `user.email=${who('user.email', 'shipkit@localhost')}`, 'commit', '-qm', message, '--', ...have]);
  return true;
}

function commitAll(dir, message) {
  const who = (k, d) => {
    try {
      return execFileSync('git', ['config', k], { cwd: dir, encoding: 'utf8' }).trim() || d;
    } catch {
      return d;
    }
  };
  if (!fs.existsSync(path.join(dir, '.git'))) execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['-c', `user.name=${who('user.name', 'shipkit')}`, '-c', `user.email=${who('user.email', 'shipkit@localhost')}`, 'commit', '-qm', message], { cwd: dir });
}

/** "[name=]path[:kind]" */
export function parseLink(s) {
  const m = String(s).match(/^(?:([a-z][a-z0-9-]*)=)?(.*?)(?::(code|prototype|design|doc))?$/);
  return { name: m[1] || '', path: path.resolve(m[2]), kind: m[3] || 'code' };
}

const repoName = (p) => path.basename(p).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^[^a-z]+/, '') || 'repo';

export async function init(dir, { name, title, pack = '', repo = '', links = [], git = true } = {}) {
  if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error('--name must be lowercase letters, digits and dashes');
  const target = path.resolve(dir);
  if (fs.existsSync(target) && fs.readdirSync(target).length) throw new Error(`${target} is not empty`);
  for (const l of links) if (!fs.existsSync(path.join(l.path, '.git'))) throw new Error(`${l.path} is not a git repository: a linked repo keeps its own history`);
  const t = title || name.replace(/(^|-)([a-z])/g, (_, s, c) => `${s ? ' ' : ''}${c.toUpperCase()}`);
  fs.cpSync(SEED, target, { recursive: true });
  const cfg = path.join(target, 'team/config.json');
  writeJson(cfg, { ...readJson(cfg), kitVersion: kitVersion() });
  const made = pack || repo || !links.length ? repo || 'app' : '';
  const linked = [];
  await inTeam(target, (repos) => {
    if (made) repos.create(made, { kind: 'code', git: false });
    for (const l of links) linked.push(repos.link(l.name || repoName(l.path), l.path, { kind: l.kind }));
  });
  for (const r of linked) addTools(target, r.detected.allowedTools);
  const meta = made && pack ? applyPack(target, made, pack) : null;
  // the pack's app gets this project's own port (its url; the app reads $PORT when the kit starts it)
  if (meta?.rules?.app) await inTeam(target, (repos) => writeJson(path.join(target, 'team', 'rules', `${made}.json`), repos.withPort(readJson(path.join(target, 'team', 'rules', `${made}.json`)), made, target)));
  for (const f of walk(target)) {
    const rel = path.relative(target, f);
    if (rel.startsWith(`.kit${path.sep}`) || rel.startsWith(path.join('team', 'knowledge', 'templates'))) continue;
    const s = fs.readFileSync(f, 'utf8');
    if (s.includes('{{')) fs.writeFileSync(f, s.replaceAll('{{name}}', name).replaceAll('{{title}}', t));
  }
  fs.chmodSync(path.join(target, 'kit'), 0o755);
  if (git) {
    if (made) commitAll(path.join(target, 'repos', made), `${t}: start from shipkit${pack ? ` (${pack} pack)` : ''}`);
    commitAll(target, `${t}: the team folder, from shipkit`);
  }
  return { target, name, title: t, pack, repo: made, linked, about: meta?.about || '' };
}

/**
 * Adopt an existing repo: a team folder is made next to it (or at --team) and the repo is linked, not moved:
 * nothing inside it changes. The first cycles run /learn: map the code into layers, baseline its debt.
 */
export async function adopt(repoDir, { team = '', name = '', title = '', kind = 'code' } = {}) {
  const src = path.resolve(repoDir);
  if (!fs.existsSync(src)) throw new Error(`${src} does not exist`);
  const n = name || repoName(src);
  return init(path.resolve(team || `${src}-team`), { name: n, title, links: [{ path: src, kind }] });
}

export async function update(dir) {
  const target = path.resolve(dir);
  if (!fs.existsSync(path.join(target, 'team/config.json'))) throw new Error(`${target} is not a kit project (no team/config.json)`);
  if (fs.existsSync(path.join(target, 'team/rules.json')) && !fs.existsSync(path.join(target, 'team/repos.json'))) {
    throw new Error(`${target} has the 1.x layout (app/ and team/rules.json in one folder). Move the code into its own repo first:
  mkdir -p repos/app && git mv app repos/app/ (then git init it as its own repo, or keep it elsewhere and link it),
  write team/repos.json as {"app": {"kind": "code", "path": "repos/app"}} and move team/rules.json to team/rules/app.json`);
  }
  const replaced = [];
  for (const f of walk(path.join(SEED, '.kit'))) {
    const rel = path.relative(SEED, f);
    const dst = path.join(target, rel);
    if (!fs.existsSync(dst) || !fs.readFileSync(dst).equals(fs.readFileSync(f))) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(f, dst);
      replaced.push(rel);
    }
  }
  fs.copyFileSync(path.join(SEED, 'kit'), path.join(target, 'kit'));
  fs.chmodSync(path.join(target, 'kit'), 0o755);
  const differ = [];
  if (mergeSettings(target)) replaced.push('.claude/settings.json (kit rules and guard hook merged)');
  // files the kit no longer ships are removed: .kit/ is the kit's, not the project's
  for (const f of [...walk(path.join(target, '.kit'))].filter((x) => !x.includes(`${path.sep}state${path.sep}`))) {
    const rel = path.relative(target, f);
    if (!fs.existsSync(path.join(SEED, rel))) {
      fs.rmSync(f);
      replaced.push(`${rel} (removed: no longer in the kit)`);
    }
  }
  const from = readJson(path.join(target, 'team/config.json')).kitVersion || 'unknown';
  const to = kitVersion();
  for (const sub of [path.join('team', 'knowledge'), path.join('team', 'rules')]) {
    for (const f of walk(path.join(SEED, sub))) {
      const rel = path.relative(SEED, f);
      const dst = path.join(target, rel);
      if (!fs.existsSync(dst)) {
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(f, dst);
        replaced.push(`${rel} (new)`);
      }
    }
  }
  const distill = [];
  for (const f of walk(path.join(SEED, '.claude'))) {
    const rel = path.relative(SEED, f);
    if (rel === path.join('.claude', 'settings.json')) continue;
    const dst = path.join(target, rel);
    if (!fs.existsSync(dst)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(f, dst);
      replaced.push(`${rel} (new)`);
    } else if (!fs.readFileSync(dst).equals(fs.readFileSync(f))) {
      // the kit's skills are the kit's: the team's own rules live beside them in team/skills/<name>.md. A skill the
      // team edited in place (before 2.6.0) is kept once as team/skills/<name>.before-kit.md to distill, then replaced
      const skill = rel.match(/^\.claude[\/\\]skills[\/\\]([^\/\\]+)[\/\\]SKILL\.md$/);
      if (kitOwned(target, rel) || skill) {
        if (!kitOwned(target, rel)) {
          const keep = path.join(target, 'team', 'skills', `${skill[1]}.before-kit.md`);
          fs.mkdirSync(path.dirname(keep), { recursive: true });
          if (!fs.existsSync(keep)) fs.copyFileSync(dst, keep);
          distill.push(skill[1]);
        }
        fs.copyFileSync(f, dst);
        replaced.push(rel);
      } else {
        const ref = path.join(target, '.kit', 'state', 'kit-files', rel);
        fs.mkdirSync(path.dirname(ref), { recursive: true });
        fs.copyFileSync(f, ref);
        differ.push(`${rel} (edited by the team; the kit's version is in .kit/state/kit-files/${rel})`);
      }
    }
  }
  differ.push('CLAUDE.md (compare by hand: it holds project text)');
  const gi = path.join(target, '.gitignore');
  const g = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  // anchored to the top: an unanchored "repos/" also hid .kit/repos/, and a global "build/" hid the build skill
  const lines = g.split('\n').filter((l, i, all) => l || i < all.length - 1).map((l) => ({ 'repos/': '/repos/', '.kit/state/': '/.kit/state/' })[l] || l);
  const want = ['/.kit/state/', '/repos/', '!/.claude/skills/build/'].filter((x) => !lines.includes(x));
  const fixed = `${[...lines, ...want].join('\n')}\n`;
  if (fixed !== g) {
    fs.writeFileSync(gi, fixed);
    replaced.push('.gitignore (anchored, so .kit/repos/ and the build skill are tracked)');
  }
  // the agents' tool limits are the kit's and always apply (team/config.json only adds); old unanchored copies go
  const cp = path.join(target, 'team/config.json');
  const conf = readJson(cp);
  const { DEFAULT_CONFIG } = await import(path.join(SEED, '.kit', 'lib', 'store.mjs'));
  const dropped = [];
  for (const role of ['agent', 'reviewer', 'judge']) {
    if (!conf[role]) continue;
    for (const k of ['allowedTools', 'disallowedTools']) {
      const old = new Set(DEFAULT_CONFIG[role][k].map(unanchored));
      const keep = (conf[role][k] || []).filter((x) => !old.has(x) && !DEFAULT_CONFIG[role][k].includes(x));
      dropped.push(...(conf[role][k] || []).filter((x) => !keep.includes(x)).map((x) => `${role}.${k} ${x}`));
      conf[role][k] = keep;
    }
  }
  conf.kitVersion = to;
  writeJson(cp, conf);
  if (dropped.length) replaced.push(`team/config.json (the kit's own tool limits now apply by default; removed ${dropped.length} copies)`);
  // the team merges a kit change into a skill it edited: an inbox item, so the loop does it, not the owner
  const merge = differ.filter((d) => d.includes('(edited by the team')).map((d) => d.split(' ')[0]);
  {
    const before = process.env.KIT_ROOT;
    process.env.KIT_ROOT = target;
    try {
      const inbox = await import(path.join(SEED, '.kit', 'lib', 'inbox.mjs'));
      if (merge.length) inbox.add(`kit ${to} changed ${merge.join(', ')}, which the team edited: merge the kit's version (.kit/state/kit-files/<same path>) into ours; write the result to a scratch file, install it with ./kit agent adopt NAME --from <that file>, and commit`, { kind: 'idea', source: 'kit update' });
      // the old merge items are settled by moving the team's rules out of the kit's skills
      for (const r of inbox.openItems().filter((x) => x.source === 'kit update' && /which the team edited: (for each, )?merge/.test(x.text) && /\.claude\/skills\//.test(x.text))) inbox.done(r.id, { note: `kit ${to}: the team's skill rules move to team/skills/` });
      if (distill.length) inbox.add(`kit ${to} took back the skills ${distill.join(', ')}, which the team had edited in place. For each, compare team/skills/<name>.before-kit.md with .claude/skills/<name>/SKILL.md and write only the team's own rules (what it added or changed, and why) to team/skills/<name>.md, which the skill reads first; then delete the .before-kit file and commit. From now on the team improves its skills there, and kit updates never need a merge.`, { kind: 'idea', source: 'kit update' });
    } finally {
      if (before === undefined) delete process.env.KIT_ROOT;
      else process.env.KIT_ROOT = before;
    }
  }
  // the update is the owner's act: committed on its own, so the loop's "uncommitted owner file" stop is not tripped
  const committed = commitPaths(target, ['.kit', 'kit', '.claude', '.gitignore', 'team/config.json', 'team/knowledge', 'team/rules', 'team/bets/inbox.jsonl', 'team/skills'], `kit ${from} → ${to}`);
  return { target, replaced, differ, from, to, committed, changes: changelog(from, to) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (k) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const flags = (k) => args.flatMap((a, i) => (a === `--${k}` && args[i + 1] ? [args[i + 1]] : []));
  const VALUED = ['--name', '--title', '--pack', '--repo', '--link', '--team', '--kind', '--adopt', '--update'];
  try {
    if (args.includes('--adopt')) {
      const r = await adopt(flag('adopt') || '.', { team: flag('team'), name: flag('name'), title: flag('title'), kind: flag('kind') || 'code' });
      const l = r.linked[0];
      console.log(`made the team folder ${r.target} for ${l.dir}
  linked as repos/${l.name} (${l.kind}); nothing in it changed
  detected: roots ${l.detected.roots.join(', ')}; commands ${l.detected.commands.join(', ') || 'none found'}

next: open ${r.target} in Claude Code, then
  1. /ask here is what I want next: <goal, or the Jira project / channel to watch>
  2. /loop /lead       the first cycles run /learn: map the code, baseline its debt, then the first bet`);
    } else if (args.includes('--version')) {
      console.log(kitVersion());
    } else if (args.includes('--update')) {
      const r = await update(flag('update') || '.');
      console.log(`updated ${r.target} (kit ${r.from} → ${r.to})${r.changes ? `\n\n${r.changes}\n` : ''}\n  replaced: ${r.replaced.length ? r.replaced.join(', ') : 'nothing (already current)'}\n  yours, differs from the seed (not touched): ${r.differ.join(', ')}\n  ${r.committed ? 'committed in the team folder' : 'not committed (no git, or nothing changed)'}; then run: ./kit check`);
    } else {
      const dir = args.find((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
      if (!dir) throw new Error(`usage: node shipkit.mjs <dir> --name <name> [--title "<Title>"] [--pack ${packs().join('|')}] [--repo <name>] [--link [name=]<path>[:kind]]... [--no-git]\n       node shipkit.mjs --adopt <repo> [--team <dir>] [--name <name>]\n       node shipkit.mjs --update <dir>\n       node shipkit.mjs --version`);
      const r = await init(dir, { name: flag('name'), title: flag('title'), pack: flag('pack') || '', repo: flag('repo') || '', links: flags('link').map(parseLink), git: !args.includes('--no-git') });
      const what = [r.repo && `repos/${r.repo} (code${r.pack ? `, ${r.pack} pack: ${r.about}` : ', no stack yet: the first design picks one'})`, ...r.linked.map((l) => `repos/${l.name} (${l.kind}, linked from ${l.dir})`)].filter(Boolean);
      console.log(`created the ${r.title} team folder in ${r.target}
  repos: ${what.join('; ')}

next: open ${r.target} in Claude Code, then
  1. /ask here is my idea: <what you want built, for whom>
  2. /loop /lead       the team: make builds, play scores it; or headless: ./kit run --cycles 8
  3. /ask brief me     what is ready for you to try, and how the team is doing`);
    }
  } catch (e) {
    console.error(`shipkit: ${e.message}`);
    process.exitCode = 1;
  }
}
