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
