// node --test .kit/test/*.test.mjs   (from the project root)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';

const SEED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let tmp;
// the code lives in repo "app" (repos/app), its rules in team/rules/app.json
const at = (p) => path.join(tmp, p.startsWith('app/') ? `repos/app/${p}` : p === 'team/rules.json' ? 'team/rules/app.json' : p);
const put = (p, s) => {
  fs.mkdirSync(path.dirname(at(p)), { recursive: true });
  fs.writeFileSync(at(p), s);
};
const check = () => import('../lib/check.mjs');
const rules = (s) => s.failing.map((x) => `${x.rule} ${x.file}`).sort();

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-check-'));
  put('team/rules.json', fs.readFileSync(path.join(SEED, '.kit/repos/code/rules.json'), 'utf8'));
  put('team/repos.json', '{"app":{"kind":"code","path":"repos/app"}}');
  put('team/config.json', '{"name":"t"}');
  put('CLAUDE.md', 'See [app](repos/app/app/README.md).\n');
  put('app/README.md', '# app\n');
  process.env.KIT_ROOT = tmp;
});

test('a clean tree is green', async () => {
  const c = await check();
  put('app/contracts/order.ts', 'export type Order = { id: string; total: number };\n');
  put('app/core/pricing.ts', "import type { Order } from '../contracts/order';\nexport const vat = (o: Order) => o.total * 0.1;\n");
  put('app/adapters/db.ts', "import fs from 'node:fs';\nimport { vat } from '@app/core/pricing';\nexport const save = () => fs.writeFileSync('x', String(vat));\n");
  put('app/surfaces/api.ts', "import { save } from '../adapters/db';\nexport const post = () => save();\n");
  assert.deepEqual(rules(c.runStatic()), []);
});

test('upward and sideways imports fail, dynamic import and require included', async () => {
  const c = await check();
  put('app/core/bad.ts', "import { save } from '../adapters/db';\nconst api = await import('../surfaces/api');\nconst x = require('@app/adapters/db');\n");
  const s = c.runStatic();
  assert.equal(s.failing.filter((x) => x.rule === 'boundary' && x.file === 'app/core/bad.ts').length, 3);
  assert.match(s.failing[0].fix, /contracts|pass the dependency/);
  fs.rmSync(at('app/core/bad.ts'));
});

test('core stays pure; a rule written in a comment does not trip the check', async () => {
  const c = await check();
  put('app/core/env.ts', "// never use process.env here\n/* fetch( is banned too */\nexport const k = process.env.KEY;\n");
  const s = c.runStatic();
  assert.deepEqual(rules(s), ['purity app/core/env.ts']);
  assert.equal(s.failing[0].line, 3);
  fs.rmSync(at('app/core/env.ts'));
});

test('python: dotted and relative imports resolve to layers', async () => {
  const c = await check();
  put('app/core/rules.py', 'import os\nfrom ..adapters.db import save\nfrom app.contracts.order import Order\n');
  const s = c.runStatic();
  assert.deepEqual(rules(s), ['boundary app/core/rules.py', 'purity app/core/rules.py']);
  fs.rmSync(at('app/core/rules.py'));
});

test('surfaces are thin; a broken doc link fails; languages it cannot parse are named', async () => {
  const c = await check();
  put('app/surfaces/big.ts', 'export const a = 1;\n'.repeat(160));
  put('app/README.md', '# app\nSee [the old layout](layout.md).\n');
  put('app/core/rules.go', 'package core\n');
  const s = c.runStatic();
  assert.deepEqual(rules(s), ['reference app/README.md', 'size app/surfaces/big.ts']);
  assert.match(s.notes[0], /1 source files in languages/);
  put('app/README.md', '# app\n');
  fs.rmSync(at('app/core/rules.go'));
});

test('debt may fall, never rise; exceptions are by exact path', async () => {
  const c = await check();
  assert.throws(() => c.ratchet({ adopt: true }), /only for code that existed before/);
  put('team/repos.json', '{"app":{"kind":"code","path":"repos/app","linked":"2026-12-19"}}');
  c.ratchet({ adopt: true });
  assert.equal(c.runStatic().failing.length, 0);
  assert.throws(() => c.ratchet({ adopt: true }), /only go down/);
  put('app/surfaces/big2.ts', 'export const b = 1;\n'.repeat(160));
  assert.deepEqual(rules(c.runStatic()), ['size app/surfaces/big2.ts']);
  const b = JSON.parse(fs.readFileSync(at('team/rules.json'), 'utf8'));
  b.exceptions = [{ path: 'app/surfaces/big2.ts', rule: 'size', reason: 'generated table', wrongWhen: 'someone edits it by hand' }];
  fs.writeFileSync(at('team/rules.json'), JSON.stringify(b));
  assert.equal(c.runStatic().failing.length, 0);
  fs.rmSync(at('app/surfaces/big.ts'));
  c.ratchet();
  assert.deepEqual(c.readDebt(), {});
});

test('no stack commands is said out loud, not passed silently', async () => {
  const c = await check();
  const [r] = c.runCommands();
  assert.equal(r.ok, null);
  assert.match(r.note, /were not run/);
});

test('kit test --repo R runs exactly the test command its rules declare, and nothing else (I-54)', async () => {
  const { spawnSync } = await import('node:child_process');
  const kit = (...a) => spawnSync('node', [path.join(SEED, '.kit/cli.mjs'), 'test', ...a], { cwd: tmp, encoding: 'utf8', env: { ...process.env, KIT_ROOT: tmp } });
  const rulesFile = at('team/rules.json');
  const saved = fs.readFileSync(rulesFile, 'utf8');
  const withCommands = (commands) => fs.writeFileSync(rulesFile, JSON.stringify({ ...JSON.parse(saved), commands }));
  put('app/lint.mjs', "import fs from 'node:fs';\nfs.writeFileSync('linted', 'yes');\n");
  put('app/run.test.mjs', "import fs from 'node:fs';\nif (fs.existsSync('red')) { console.log('1 failing: adds'); process.exit(1); }\nconsole.log('ok 1 adds');\n");
  const smuggled = ['pwned', 'pwned2', 'pwned3'].map((f) => path.join(tmp, f));
  try {
    // no test command declared: refused, and the other commands are not run in its place
    withCommands(['node app/lint.mjs']);
    let r = kit('--repo', 'app');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /no test command[\s\S]*team\/rules\/app\.json/);
    assert.equal(fs.existsSync(path.join(tmp, 'repos/app/linted')), false, 'lint was not run');
    withCommands(['node app/lint.mjs', 'node app/run.test.mjs']);
    // green and red exit codes pass through, with the output; only the test command runs, in the repo's folder
    r = kit('--repo', 'app');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok 1 adds/);
    assert.equal(fs.existsSync(path.join(tmp, 'repos/app/linted')), false, 'only the test command runs');
    fs.writeFileSync(path.join(tmp, 'repos/app/red'), '');
    r = kit('--repo', 'app');
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /1 failing: adds/);
    fs.rmSync(path.join(tmp, 'repos/app/red'));
    // refused: an unknown repo, no repo, and anything extra (arguments, flags, a command smuggled in)
    assert.match(kit('--repo', 'nope').stderr, /no repo "nope"/);
    assert.match(kit().stderr, /--repo/);
    for (const extra of [
      ['--repo', 'app', 'app/run.test.mjs'],
      ['--repo', 'app', '--grep', 'adds'],
      ['--repo', 'app', '--', 'touch', smuggled[0]],
      ['--repo', `app; touch ${smuggled[1]}`],
      ['--repo', 'app', `; touch ${smuggled[2]}`],
      ['--repo', 'app', '--repo', 'app'],
    ]) {
      r = kit(...extra);
      assert.notEqual(r.status, 0, `${extra.join(' ')} was run: ${r.stdout}`);
      assert.match(r.stderr, /kit test|no repo/, extra.join(' '));
      assert.doesNotMatch(r.stdout, /ok 1 adds/, `${extra.join(' ')} ran the tests anyway`);
    }
    for (const f of smuggled) assert.equal(fs.existsSync(f), false, `${f}: a smuggled command ran`);
  } finally {
    fs.writeFileSync(rulesFile, saved);
  }
});
