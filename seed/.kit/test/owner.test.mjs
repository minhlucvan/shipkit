// The holes a review found, kept shut: forged verdicts, renamed or untracked tests, bad numbers, flag tricks.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';

const SEED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let tmp;
const put = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
  fs.writeFileSync(path.join(tmp, p), s);
};
const git = (...a) => execFileSync('git', a, { cwd: tmp, encoding: 'utf8' }).trim();
// the code repo "app" has its own git, in repos/app
const gitApp = (...a) => execFileSync('git', a, { cwd: path.join(tmp, 'repos/app'), encoding: 'utf8' }).trim();
const lib = (n) => import(path.join(SEED, '.kit', 'lib', `${n}.mjs`));
const kit = (...a) => spawnSync('node', [path.join(SEED, '.kit', 'cli.mjs'), ...a], { cwd: tmp, encoding: 'utf8', env: { ...process.env, KIT_ROOT: tmp } });

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-guard-'));
  put('team/config.json', '{"name":"g"}');
  put('team/rules/app.json', fs.readFileSync(path.join(SEED, '.kit/repos/code/rules.json'), 'utf8'));
  put('team/repos.json', '{"app":{"kind":"code","path":"repos/app"}}');
  put('.gitignore', 'repos/\n');
  put('repos/app/app/core/total.test.mjs', "test('adds', () => {\n  assert.equal(1 + 2, 3);\n});\n");
  for (const g of [gitApp, git]) {
    g('init', '-q');
    g('add', '-A');
    g('-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-qm', 'base');
  }
  process.env.KIT_ROOT = tmp;
});

test('evidence caps confidence; a large bet asks the owner if it is worth exploring; a miss asks keep, change or drop', async () => {
  const bets = await lib('bets');
  const outbox = await lib('outbox');
  const agenda = await lib('agenda');
  const b = bets.create('Multiplayer', { problem: 'players want to race friends (owner)', journey: 'signup', size: 'L' });
  assert.throws(() => bets.score(b.id, { reach: 10, impact: 2, confidence: 0.8, costUsd: 30, sources: 'owner', evidence: 'opinion' }), /more than opinion evidence supports/);
  bets.score(b.id, { reach: 10, impact: 2, confidence: 0.3, costUsd: 30, sources: 'owner', evidence: 'opinion' });
  assert.match(bets.card(bets.get(b.id)), /\| Evidence \| opinion \|/);
  put(`team/research/${b.id}.md`, 'x');
  bets.advance(b.id);
  assert.throws(() => bets.advance(b.id), /Worth exploring\?/);
  put('team/packs/d.md', '## The ask\nWorth exploring?\n## Problem\np\n## Evidence\n- `team/research/x.md`\n## Options\n### Yes\ny\n### No\nn\n## Recommendation\nno\n## Cost\n$30\n');
  const d = outbox.add('Worth exploring?', { kind: 'discovery', bet: b.id, pack: 'team/packs/d.md', options: ['yes', 'no'], recommend: 'no' });
  await outbox.decide(d.id, 'denied', { viaChat: true, quote: `${d.id} no`, relay: 'ask', note: 'not now' });
  assert.match(agenda.build().rows.find((r) => r.what.startsWith(d.id)).cmd, /bet drop/);
  bets.drop(b.id, { reason: 'owner: not now' });
  outbox.done(d.id);
  // a delivered bet that missed: the owner gets keep / change / drop
  put('team/ledger/outcomes.jsonl', `${JSON.stringify({ bet: b.id, hit: false, actual: 'nobody raced' })}\n`);
  assert.match(agenda.build().rows.find((r) => r.kind === 'missed').cmd, /--option keep --option change --option drop/);
  fs.rmSync(path.join(tmp, 'team/ledger/outcomes.jsonl'));
});

test('the team installs its own skills and specialists through the kit', async () => {
  const grow = await lib('grow');
  put('scratch/lead.md', '---\nname: lead\ndescription: merged\n---\n# lead\n');
  assert.throws(() => grow.adopt('skill', 'cycle', 'scratch/lead.md'), /name: cycle/);
  assert.equal(grow.adopt('skill', 'lead', 'scratch/lead.md'), '.claude/skills/lead/SKILL.md');
  assert.match(fs.readFileSync(path.join(tmp, '.claude/skills/lead/SKILL.md'), 'utf8'), /merged/);
  fs.rmSync(path.join(tmp, '.claude/skills/lead'), { recursive: true });
  fs.rmSync(path.join(tmp, 'scratch'), { recursive: true });
});

test('the loops wind down before the budget, and the owner is told once about what waits for them', async () => {
  const agenda = await lib('agenda');
  const ledger = await lib('ledger');
  const outbox = await lib('outbox');
  const packs = await lib('packs');
  const cfg = JSON.parse(fs.readFileSync(path.join(tmp, 'team/config.json'), 'utf8'));
  const spent = ledger.spentToday();
  const day = Math.max(1, Math.ceil(spent / 0.85));
  put('team/config.json', JSON.stringify({ ...cfg, budget: { ...(cfg.budget || {}), perDayUsd: day } }));
  ledger.logCost({ usd: +(0.85 * day - spent).toFixed(4), stage: 'loop' });
  const rows = agenda.build({ loop: 'play' }).rows;
  assert.ok(rows.some((r) => r.kind === 'winddown') && !rows.some((r) => r.kind === 'budget'), 'past 80%: wind down, not stop, in every loop');
  put('team/config.json', JSON.stringify(cfg));
  const r = outbox.add('Try the new levels', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  const told = packs.notify();
  assert.ok(told.some((l) => l.includes(r.id) && /the team recommends a/.test(l)));
  assert.ok(!packs.notify().some((l) => l.includes(r.id)), 'told once');
  assert.ok(fs.existsSync(packs.portal()));
  outbox.withdraw(r.id);
});
