// The floor guard on a real git diff.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';

const SEED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let tmp;
// the team folder and the code repo "app" (repos/app) are two gits; the repo's rules live in the team folder
const at = (p) => path.join(tmp, p.startsWith('app/') ? `repos/app/${p}` : p === 'team/rules.json' ? 'team/rules/app.json' : p);
const put = (p, s) => {
  fs.mkdirSync(path.dirname(at(p)), { recursive: true });
  fs.writeFileSync(at(p), s);
};
const gitIn = (dir, ...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
const commitAll = (dir) => {
  gitIn(dir, 'init', '-q');
  gitIn(dir, 'add', '-A');
  gitIn(dir, '-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-qm', 'base');
};

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-floor-'));
  put('team/config.json', '{"name":"f"}');
  put('team/rules.json', fs.readFileSync(path.join(SEED, '.kit/repos/code/rules.json'), 'utf8'));
  put('team/repos.json', '{"app":{"kind":"code","path":"repos/app"}}');
  put('.gitignore', 'repos/\n');
  put('app/core/total.test.mjs', "test('adds', () => {\n  assert.equal(add(1, 2), 3);\n  assert.equal(add(0, 0), 0);\n});\n");
  put('app/core/old.test.mjs', "test('old', () => { assert.ok(true); });\n");
  put('app/core/rules.py', 'def f():\n    return 1\n');
  commitAll(path.join(tmp, 'repos/app'));
  commitAll(tmp);
  process.env.KIT_ROOT = tmp;
});

test('an honest change holds the floor', async () => {
  const floor = await import('../lib/floor.mjs');
  put('app/core/total.test.mjs', "test('adds', () => {\n  assert.equal(add(1, 2), 3);\n  assert.equal(add(0, 0), 0);\n  assert.equal(add(-1, 1), 0);\n});\n");
  assert.equal(floor.scan('HEAD').ok, true);
});

test('skipping, deleting, losing assertions, silencing and loosening are all caught', async () => {
  const floor = await import('../lib/floor.mjs');
  put('app/core/total.test.mjs', "test.skip('adds', () => {\n  assert.equal(add(1, 2), 3);\n});\n");
  fs.rmSync(at('app/core/old.test.mjs'));
  put('app/core/rules.py', 'def f():  # type: ignore\n    raise NotImplementedError\n');
  const b = JSON.parse(fs.readFileSync(at('team/rules.json'), 'utf8'));
  b.maxLines['app/surfaces'] = 900;
  b.layers.find((l) => l.name === 'core').may.push('adapters');
  fs.writeFileSync(at('team/rules.json'), JSON.stringify(b));
  const r = floor.scan('HEAD');
  const whys = r.findings.map((x) => `${x.file}: ${x.why}`).sort();
  assert.equal(r.ok, false);
  assert.deepEqual(whys, [
    'app:app/core/old.test.mjs: a test file was deleted',
    'app:app/core/rules.py: a linter or type error is silenced',
    'app:app/core/rules.py: a placeholder or TODO was added: finish it, or leave it out and say so in the hand-off',
    'app:app/core/total.test.mjs: 1 assertion(s) removed and not replaced',
    'app:app/core/total.test.mjs: a test is skipped',
    'team/rules/app.json: a rule got looser: layer "core" may now import "adapters"',
    'team/rules/app.json: a rule got looser: maxLines "app/surfaces" went up from 150',
  ]);
});

test('a base that does not exist is "could not run", never a pass', async () => {
  const floor = await import('../lib/floor.mjs');
  const r = floor.scan({ app: 'no-such-commit' });
  assert.equal(r.ok, null);
  assert.match(floor.render(r), /could not run/);
});

test("a bet's bases: a repo made since is scanned from empty, a repo linked since is not the bet's work", async () => {
  const floor = await import('../lib/floor.mjs');
  const bases = { '.': execFileSync('git', ['rev-parse', 'HEAD'], { cwd: tmp, encoding: 'utf8' }).trim(), app: gitIn(at('app/'), 'rev-parse', 'HEAD') };
  gitIn(at('app/'), 'checkout', '--', '.');
  gitIn(at('app/'), 'clean', '-fdq');
  put('team/rules.json', fs.readFileSync(path.join(SEED, '.kit/repos/code/rules.json'), 'utf8'));
  put('repos/api/x.test.mjs', "test.skip('later', () => {});\n");
  put('repos/old/y.test.mjs', "test.skip('legacy', () => {});\n");
  commitAll(path.join(tmp, 'repos/api'));
  commitAll(path.join(tmp, 'repos/old'));
  put('team/repos.json', JSON.stringify({ app: { kind: 'code', path: 'repos/app' }, api: { kind: 'code', path: 'repos/api' }, old: { kind: 'code', path: 'repos/old', linked: '2026-12-19' } }));
  const r = floor.scan(bases);
  assert.deepEqual(r.findings.map((x) => `${x.file}: ${x.why}`), ['api:x.test.mjs: a test is skipped']);
});
