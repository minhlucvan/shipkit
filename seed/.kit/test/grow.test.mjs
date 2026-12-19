// Project-owned skills and tools.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, test } from 'node:test';

let tmp;
const put = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
  fs.writeFileSync(path.join(tmp, p), s);
};

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-grow-'));
  put('team/config.json', JSON.stringify({ name: 'g', caps: { constitutionLines: 150, skills: 2, skillLines: 200 } }));
  put('team/rules.json', JSON.stringify({ roots: ['app', 'tools'], layers: [], maxLines: { default: 400 } }));
  put('.claude/skills/ask/SKILL.md', '---\nname: ask\n---\n');
  process.env.KIT_ROOT = tmp;
});

test('a project skill comes from the template and respects the cap', async () => {
  const grow = await import('../lib/grow.mjs');
  assert.throws(() => grow.newSkill('migrations', { description: 'database migrations' }), /Use when/);
  const p = grow.newSkill('migrations', { description: 'Use when a bet changes the schema' });
  const s = fs.readFileSync(p, 'utf8');
  assert.match(s, /name: migrations/);
  assert.match(s, /Excuses that do not count/);
  assert.match(s, /Done when/);
  assert.throws(() => grow.newSkill('another', { description: 'Use when x' }), /is the cap: merge or delete one/);
});

test('a tool runs by name, and a tool without a test fails kit check', async () => {
  const grow = await import('../lib/grow.mjs');
  const check = await import('../lib/check.mjs');
  put('team/tools/seed.mjs', `// seed demo data\nimport fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(path.join(tmp, 'seeded'))}, process.argv.slice(2).join(' '));\n`);
  assert.deepEqual(grow.tools().map((t) => [t.name, t.about]), [['seed', 'seed demo data']]);
  assert.equal(grow.runTool('seed', ['3', 'users']), 0);
  assert.equal(fs.readFileSync(path.join(tmp, 'seeded'), 'utf8'), '3 users');
  assert.deepEqual(check.runStatic().failing.map((x) => `${x.rule} ${x.file}`), ['tool team/tools/seed.mjs']);
  put('team/tools/seed.test.mjs', "import { test } from 'node:test';\ntest('seeds', () => {});\n");
  assert.equal(check.runStatic().failing.length, 0);
});
