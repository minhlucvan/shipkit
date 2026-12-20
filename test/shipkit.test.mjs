// The kit as a user gets it: a new project per pack, an adopted repo, and an update, each checked green.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { tempDir } from '../seed/.kit/test/tmp.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shipkit = (...a) => execFileSync('node', [path.join(REPO, 'shipkit.mjs'), ...a], { encoding: 'utf8', timeout: 300000 });
const kit = (dir, ...a) => spawnSync(path.join(dir, 'kit'), a, { cwd: dir, encoding: 'utf8', timeout: 300000, env: { ...process.env, KIT_ROOT: '' } });
const tmp = () => tempDir('shipkit-');
/** The rules file of a project's app (the repo whose rules have an app url), and that url. */
function app(dir) {
  const rules = fs.readdirSync(path.join(dir, 'team/rules')).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, 'team/rules', f));
  const file = rules.find((f) => JSON.parse(fs.readFileSync(f, 'utf8')).app?.url);
  return { file, url: JSON.parse(fs.readFileSync(file, 'utf8')).app.url };
}
/** A port nothing listens on now: the OS picks it, we let it go. */
const freePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer().once('error', reject);
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
/** A new project, ready for `kit check` (which plays its app in `kit replay`). Its app's port is hashed from the
 * folder's path, and this machine may already run something there (another team's app, a bench): so its rules get
 * a free port, committed like any rules change. Returns the url shipkit gave the app. */
async function project(dir, ...args) {
  shipkit(dir, ...args);
  const { file, url } = app(dir);
  const rules = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, `${JSON.stringify({ ...rules, app: { ...rules.app, url: url.replace(/:\d+$/, `:${await freePort()}`) } }, null, 2)}\n`);
  execFileSync('git', ['add', path.relative(dir, file)], { cwd: dir });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'test: the app on a free port'], { cwd: dir });
  return url;
}

for (const pack of ['node', 'python']) {
  test(`a new ${pack} team folder starts green: its code repo committed apart, the guard and the vault in place`, async () => {
    const dir = path.join(tmp(), 'app');
    const url = await project(dir, '--name', 'app', '--pack', pack);
    const r = kit(dir, 'check');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(execFileSync('git', ['log', '--oneline'], { cwd: dir, encoding: 'utf8' }), /the team folder, from shipkit/);
    assert.match(execFileSync('git', ['log', '--oneline'], { cwd: path.join(dir, 'repos/app'), encoding: 'utf8' }), /start from shipkit/);
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }), '', 'repos/ is not the team folder\'s to track');
    const tracked = execFileSync('git', ['ls-files'], { cwd: dir, encoding: 'utf8' });
    for (const f of ['.claude/skills/build/SKILL.md', '.kit/repos/code/rules.json']) assert.ok(tracked.includes(f), `${f} is committed, whatever a global gitignore says`);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'team/repos.json'), 'utf8')), { app: { kind: 'code', path: 'repos/app' } });
    assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'team/rules/app.json'), 'utf8')).commands.length);
    const s = JSON.parse(fs.readFileSync(path.join(dir, '.claude/settings.json'), 'utf8'));
    assert.ok(JSON.stringify(s.hooks).includes('.kit/hooks/guard.mjs'));
    assert.ok(s.permissions.deny.every((x) => /^\w+\(\//.test(x)), 'every deny rule is anchored to the team folder');
    assert.match(url, /^http:\/\/localhost:(5[1-8]\d\d)$/, 'the app has this project\'s own port, not a shared default');
    assert.ok(fs.existsSync(path.join(dir, 'team/knowledge/00 Index.md')));
    assert.ok(!fs.readFileSync(path.join(dir, '.kit/lib/vault.mjs'), 'utf8').includes("'App'"), 'kit code is copied verbatim');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'team/config.json'), 'utf8')).kitVersion, shipkit('--version').trim());
  });
}

test('the team makes repos of every kind, each its own git, and checks each', () => {
  const dir = path.join(tmp(), 'kinds');
  shipkit(dir, '--name', 'kinds', '--pack', 'node');
  for (const k of ['prototype', 'design', 'doc']) assert.equal(kit(dir, 'repo', 'new', k, '--kind', k).status, 0);
  assert.match(kit(dir, 'repo').stdout, /prototype\s+prototype/);
  assert.ok(fs.existsSync(path.join(dir, 'repos/prototype/.git')));
  fs.writeFileSync(path.join(dir, 'repos/doc/guide.md'), 'See [setup](setup.md).\n');
  const r = kit(dir, 'check', '--static');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL reference doc:guide\.md:1/);
  const c = kit(dir, 'commit', '-m', 'a guide');
  assert.notEqual(c.status, 0, 'a red repo is not committed');
  fs.writeFileSync(path.join(dir, 'repos/doc/guide.md'), '# Guide\n');
  assert.match(kit(dir, 'commit', '-m', 'a guide').stdout, /committed 1 file\(s\) in doc/);
});

test('repo new commits its own registration, so a cycle cut off after it never stops the loop', () => {
  const dir = path.join(tmp(), 'reg');
  shipkit(dir, '--name', 'reg', '--pack', 'node');
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  fs.mkdirSync(path.join(dir, 'team/research'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'team/research/kickoff.md'), '# the cycle\'s own work, not committed yet\n');
  assert.equal(kit(dir, 'repo', 'new', 'concepts', '--kind', 'prototype').status, 0);
  assert.equal(git('status', '--porcelain', '--', 'team/repos.json', 'team/rules/concepts.json'), '', 'the registration is committed');
  assert.match(git('log', '-1', '--format=%s'), /^kit: repo concepts \(prototype\)/);
  assert.match(git('status', '--porcelain'), /team\/research\//, 'the cycle\'s own work stays for its own commit');
  assert.doesNotMatch(kit(dir, 'agenda').stdout, /protected/, 'nothing stops the next cycle');
  // a hand edit of the owner's would be laundered into the kit's commit: refuse instead
  const reg = JSON.parse(fs.readFileSync(path.join(dir, 'team/repos.json'), 'utf8'));
  fs.writeFileSync(path.join(dir, 'team/repos.json'), `${JSON.stringify({ ...reg, mine: { kind: 'doc', path: 'repos/mine' } }, null, 2)}\n`);
  const head = git('rev-parse', 'HEAD');
  const r = kit(dir, 'repo', 'new', 'sketches', '--kind', 'prototype');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /^kit: team\/repos\.json has an uncommitted edit: commit it \(\.\/kit commit\)/);
  assert.equal(git('rev-parse', 'HEAD'), head, 'nothing committed');
  assert.ok(!fs.existsSync(path.join(dir, 'repos/sketches')), 'nothing made');
  git('checkout', '--', 'team/repos.json');
  // rules written ahead for the new repo are input, not someone's stray edit: they go in with the registration
  fs.writeFileSync(path.join(dir, 'team/rules/sketches.json'), '{ "commands": [] }\n');
  assert.equal(kit(dir, 'repo', 'new', 'sketches', '--kind', 'prototype').status, 0);
  assert.equal(git('status', '--porcelain', '--', 'team/repos.json', 'team/rules/sketches.json'), '');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'team/rules/sketches.json'), 'utf8')).commands.length, 0, 'kept as written');
});

test('adopt makes a team folder beside a repo and links it without changing it', () => {
  const dir = tmp();
  const repo = path.join(dir, 'legacy');
  fs.mkdirSync(path.join(repo, 'src'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ name: 'legacy', scripts: { test: 'node --test' } }));
  fs.writeFileSync(path.join(repo, 'src/index.js'), 'export const x = 1;\n');
  fs.writeFileSync(path.join(repo, 'CLAUDE.md'), '# Legacy\n');
  execFileSync('git', ['init', '-q'], { cwd: repo });
  execFileSync('git', ['add', '-A'], { cwd: repo });
  execFileSync('git', ['-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-qm', 'legacy'], { cwd: repo });
  const before = execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: repo, encoding: 'utf8' });
  shipkit('--adopt', repo);
  const team = `${repo}-team`;
  assert.equal(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: repo, encoding: 'utf8' }), before, 'nothing in the repo changed');
  assert.equal(fs.readFileSync(path.join(repo, 'CLAUDE.md'), 'utf8'), '# Legacy\n');
  assert.equal(fs.realpathSync(path.join(team, 'repos/legacy')), fs.realpathSync(repo));
  const reg = JSON.parse(fs.readFileSync(path.join(team, 'team/repos.json'), 'utf8'));
  assert.equal(reg.legacy.kind, 'code');
  assert.ok(reg.legacy.linked);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(team, 'team/rules/legacy.json'), 'utf8')).roots, ['src']);
  const s = JSON.parse(fs.readFileSync(path.join(team, '.claude/settings.json'), 'utf8'));
  assert.ok(s.permissions.additionalDirectories.includes(repo));
  assert.ok(s.permissions.allow.includes('Bash(npm *)'));
  assert.match(kit(team, 'agenda').stdout, /learn legacy/);
});

test('update replaces the kit, anchors old deny rules, removes retired files, and reports the versions', async () => {
  const dir = path.join(tmp(), 'up');
  await project(dir, '--name', 'up', '--pack', 'node');
  fs.writeFileSync(path.join(dir, '.kit/lib/retired.mjs'), '');
  const cfg = path.join(dir, 'team/config.json');
  fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')), kitVersion: '0.0.1' }));
  const sp = path.join(dir, '.claude/settings.json');
  const s = JSON.parse(fs.readFileSync(sp, 'utf8'));
  s.permissions.deny.push('Edit(.kit/**)', 'Edit(team/ledger/**)', 'Bash(rm -rf *)');
  fs.writeFileSync(sp, JSON.stringify(s));
  // an old kit's skill the team never touched, and a skill the team edited
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  const skill = (n) => path.join(dir, '.claude/skills', n, 'SKILL.md');
  const seedSkill = (n) => fs.readFileSync(path.join(REPO, 'seed/.claude/skills', n, 'SKILL.md'), 'utf8');
  fs.writeFileSync(skill('design'), 'old kit text\n');
  g('add', '-A');
  g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'kit 0.0.0 → 0.0.1');
  fs.writeFileSync(skill('ask'), `${seedSkill('ask')}\nthe team's own rule\n`);
  g('add', '-A');
  g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'L-1: a lesson in /ask');
  const out = shipkit('--update', dir);
  assert.match(out, /kit 0\.0\.1 → \d+\.\d+\.\d+/);
  assert.equal(fs.readFileSync(skill('design'), 'utf8'), seedSkill('design'), 'the kit replaces its own untouched copy');
  assert.equal(fs.readFileSync(skill('ask'), 'utf8'), seedSkill('ask'), "the kit's skills are the kit's: an edited one is replaced too");
  assert.match(fs.readFileSync(path.join(dir, 'team/skills/ask.before-kit.md'), 'utf8'), /the team's own rule/, "and the team's version is kept to distill");
  assert.match(fs.readFileSync(path.join(dir, 'team/bets/inbox.jsonl'), 'utf8'), /took back the skills ask[\s\S]*team\/skills\/<name>\.md/);
  assert.match(seedSkill('ask'), /team\/skills\/ask\.md/, 'each kit skill reads the team\'s own rules first');
  assert.ok(!fs.existsSync(path.join(dir, '.kit/lib/retired.mjs')));
  const deny = JSON.parse(fs.readFileSync(sp, 'utf8')).permissions.deny;
  assert.ok(!deny.includes('Edit(.kit/**)') && !deny.includes('Edit(team/ledger/**)'), 'the unanchored rules that blocked a kit in a subfolder are gone');
  assert.ok(deny.includes('Edit(/.kit/**)') && deny.includes('Bash(rm -rf *)'), 'the anchored ones and the project\'s own stay');
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }), '', 'the update commits itself');
  assert.equal(kit(dir, 'check').status, 0);
});

test('no file of the kit is ignored by git, in this repo or by a global gitignore', () => {
  const root = REPO;
  const files = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--', 'seed', 'packs'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f && !/node_modules|\.DS_Store|__pycache__/.test(f));
  assert.deepEqual(files, [], 'these kit files would never reach GitHub');
});

test('kit check in a test project is green while something else holds the port its app hashes to (I-20)', async () => {
  const dir = path.join(tmp(), 'held');
  shipkit(dir, '--name', 'held', '--pack', 'node');
  // a server this machine already runs (another team's app, a bench) on the very port this project hashes to
  // when this machine already holds that port, the condition is met as it is: hold it only when it is free
  const held = await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('listening', () => resolve(srv));
    srv.once('error', (e) => (e.code === 'EADDRINUSE' ? resolve(null) : reject(e)));
    srv.listen(Number(new URL(app(dir).url).port));
  });
  try {
    fs.rmSync(dir, { recursive: true, force: true });
    await project(dir, '--name', 'held', '--pack', 'node');
    const r = spawnSync(path.join(dir, 'kit'), ['check'], { cwd: dir, encoding: 'utf8', timeout: 300000, env: { ...process.env, KIT_ROOT: '' } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally {
    held?.close();
  }
});
