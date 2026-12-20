// The holes a review found, kept shut: forged verdicts, renamed or untracked tests, bad numbers, flag tricks.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';
import { chats, said } from './said.mjs';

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
  chats(tmp);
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
  said(`${d.id} no`);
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
  assert.equal(told[0], 'Your call: Try the new levels. The team recommends: a.', 'the doorbell names the title, never the id');
  assert.ok(told[1].endsWith(`(lands on #${r.id})`));
  assert.deepEqual(packs.notify(), [], 'told once');
  assert.ok(fs.existsSync(packs.portal()));
  outbox.withdraw(r.id);
});

test('a project starts with a kickoff: the interview, research, directions, architecture, the team, one sign-off', async () => {
  const kickoff = await lib('kickoff');
  const bets = await lib('bets');
  const outbox = await lib('outbox');
  const agenda = await lib('agenda');
  assert.equal(kickoff.signedOff([]), true, 'a project from before the kickoff is not held up');
  put('product/brief.md', fs.readFileSync(path.join(SEED, 'product/brief.md'), 'utf8'));
  const rows = () => agenda.build().rows.filter((r) => r.kind === 'kickoff');
  assert.match(rows().find((r) => r.loop === 'lead').cmd, /\/ask kickoff/);
  assert.match(rows().find((r) => r.loop === 'make').cmd, /quiet/, 'make waits for the interview');
  const doc = (secs, extra = '') => secs.map((s) => `## ${s}\n\nwritten from the owner's words and the evidence${extra}\n`).join('\n');
  put('product/brief.md', `# Brief\n\n${doc(kickoff.PHASES[0].sections)}`);
  put('product/vision.md', '# Vision\n\nsplit a bill fairly\n');
  assert.match(rows().find((r) => r.loop === 'make').what, /research/);
  assert.match(rows().find((r) => r.loop === 'lead').what, /team/);
  const b = bets.create('Split a bill', { size: 'S', problem: 'friends split bills by hand (the brief)' });
  put('team/research/kickoff.md', doc(kickoff.PHASES[1].sections));
  assert.match(kickoff.status().phases[1].problem, /the vault does not know the product yet: 2 more user/);
  const vault = await lib('vault');
  for (const [t, n] of Object.entries(kickoff.KNOW)) for (let i = 0; i < n; i++) vault.create(t, `${t} ${i}`, { source: 'https://example.com/r' });
  assert.equal(kickoff.status().phases[1].problem, '');
  put('team/design/directions.md', doc(['Directions', 'Our pick']));
  assert.match(kickoff.status().phases[2].problem, /fewer than two/);
  put('team/design/directions.md', '## Directions\n\n### A: a calculator\n\nfast, for one payer\n\n### B: a shared tab\n\nfor groups\n\n## Our pick\n\nA, because the brief says one payer at a table\n');
  put('team/design/architecture.md', doc(kickoff.PHASES[3].sections));
  put('team/operating-model.md', doc(['The project', 'The team', 'Sessions', 'The workflow', 'What we ask the owner', 'How we change this']));
  assert.match(rows()[0].cmd, /--kind kickoff --pack team\/packs\/kickoff.md/, 'everything is ready: file the proposal');
  put('team/packs/kickoff.md', '## The ask\n\nSign off.\n\n## Problem\n\nbills are split by hand\n\n## Evidence\n\n[research](../research/kickoff.md)\n\n## Options\n\n### A\n\ncalculator\n\n### B\n\nshared tab\n\n## Recommendation\n\nA, on a node web app\n\n## Cost\n\n$12 for milestone 1\n\n## Milestone 1\n\na calculator you can try on your phone, in two days\n');
  const r = outbox.add('Kickoff: our proposal', { kind: 'kickoff', pack: 'team/packs/kickoff.md', options: ['go with A', 'go with B'], recommend: 'go with A' });
  assert.deepEqual(rows(), [], 'filed: the team waits for the sign-off, prototyping meanwhile');
  assert.match(bets.blockers({ ...b, stage: 'designed' }).join(' '), /kickoff is not signed off/);
  said(`${r.id} go with A`);
  await outbox.decide(r.id, 'approved', { viaChat: true, quote: `${r.id} go with A`, relay: 'ask' });
  assert.equal(kickoff.signedOff(bets.all()), true);
  assert.doesNotMatch(bets.blockers({ ...b, stage: 'designed' }).join(' '), /kickoff/);
  fs.rmSync(path.join(tmp, 'team/knowledge'), { recursive: true, force: true });
  for (const f of ['product/brief.md', 'team/research/kickoff.md', 'team/design/directions.md', 'team/design/architecture.md', 'team/operating-model.md', 'team/packs/kickoff.md']) fs.rmSync(path.join(tmp, f));
});
