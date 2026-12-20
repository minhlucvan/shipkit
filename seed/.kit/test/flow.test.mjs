// A bet from idea to graded, through every gate, with a fake judge agent.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';
import { chats, said } from './said.mjs';
import { tempDir } from './tmp.mjs';

const SEED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let tmp;
const put = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
  fs.writeFileSync(path.join(tmp, p), s);
};
const lib = (m) => import(`../lib/${m}.mjs`);

before(() => {
  tmp = tempDir('kit-flow-');
  // A fake reviewer and judge: records the verdict named in FAKE_VERDICT through the real kit API.
  put(
    'fake-judge.mjs',
    `import * as judge from '${path.join(SEED, '.kit/lib/judge.mjs')}';
const prompt = process.argv.at(-1);
const bet = prompt.match(/bet (B-\\d{8}-\\d{2})/)[1];
const kind = prompt.includes('code reviewer') ? 'code' : 'product';
const fs = await import('node:fs');
if (kind === 'product') { fs.mkdirSync('team/judge/' + bet, { recursive: true }); fs.writeFileSync('team/judge/' + bet + '/notes.md', 'played every scenario'); }
const v = process.env.FAKE_VERDICT || 'pass';
const n = process.env.FAKE_SCORE || (v === 'pass' ? '9' : '5');
judge.record(bet, { kind, verdict: v, notes: kind + ' checked', evidence: kind === 'product' ? 'team/judge/' + bet : '', scores: kind === 'product' ? 'task=N,feel=N,look=N,clarity=N,delight=N,robustness=N'.replaceAll('N', n) : '' });
console.log('done');`,
  );
  const fake = { name: 'command', cmd: 'node', args: [path.join(tmp, 'fake-judge.mjs')], perRunUsd: 1 };
  put('team/config.json', JSON.stringify({ name: 'flow', askAboveUsd: 30, budget: { perCycleUsd: 2, perDayUsd: 50 }, judge: fake, reviewer: fake }));
  put('team/rules/app.json', fs.readFileSync(path.join(SEED, '.kit/repos/code/rules.json'), 'utf8'));
  put('team/repos.json', '{"app":{"kind":"code","path":"repos/app"}}');
  put('repos/app/app/README.md', '# app\n');
  put('CLAUDE.md', '# t\n');
  put('product/quality.md', '# Quality\n\n## The hardest user\n\nA power user on an old phone.\n\n## Method\n\nSign up cold, twice.\n\n## Dimensions\n\n| Dimension | 10 looks like | How the player tests it |\n|---|---|---|\n| task | done in a minute | cold, timed |\n| feel | instant | fast taps |\n| look | finished | compare |\n| clarity | obvious | hesitations |\n| delight | comes back | tomorrow? |\n| robustness | unbreakable | abuse |\n');
  put('product/journeys/signup.md', '# Signup\nGiven a visitor\nWhen they sign up\nThen they see their dashboard\n');
  process.env.KIT_ROOT = tmp;
  chats(tmp);
});

test('a bet moves only when its gate passes, and the owner sees only the delivery', async () => {
  const bets = await lib('bets');
  const judge = await lib('judge');
  const outbox = await lib('outbox');
  const check = await lib('check');
  const green = () => check.render(check.runStatic(), check.runCommands()).ok !== false;

  const b = bets.create('New users finish signup', { problem: 'users quit at step 3 (owner note)', journey: 'signup' });
  assert.throws(() => bets.advance(b.id), /not scored[\s\S]*research\/.*not written/);
  assert.throws(() => bets.score(b.id, { reach: 400, impact: 2, confidence: 0.5, costUsd: 4 }), /--sources/);
  bets.score(b.id, { reach: 400, impact: 2, confidence: 0.5, costUsd: 4, reviewMin: 10, sources: 'owner note; analytics', evidence: 'proven' });
  assert.equal(bets.scoreOf(bets.get(b.id)), +(400 * 2 * 0.5 / (4 + 10)).toFixed(2));
  put(`team/research/${b.id}.md`, '# research\n');
  bets.advance(b.id);

  bets.set(b.id, { metric: 'completion 40% to 55%', kill: 'no lift in 2 weeks', checkDate: '2000-01-01', ui: 'change', doneWhen: 'true' });
  put(`team/design/${b.id}.md`, '# design\n## Architecture\nNothing yet.\n');
  assert.throws(() => bets.advance(b.id), /names no app\/contracts[\s\S]*places nothing[\s\S]*no "## UI"/);
  put(`team/design/${b.id}.md`, '# design\n## Journey changes\n### ADDED\n- Given a visitor on a phone\n## Architecture\napp/contracts/signup.ts, rules in app/core/signup.ts, form in app/surfaces/signup.ts\n## UI\nOne screen. Empty: the form. Loading: a spinner. Error: the field and why. Success: the dashboard.\n');
  bets.advance(b.id);
  assert.equal(bets.get(b.id).stage, 'designed');

  bets.advance(b.id, { base: 'abc' });
  assert.equal(bets.get(b.id).base, 'abc');

  // The scenario the design adds must be in the journey before review.
  assert.throws(() => bets.advance(b.id, { checkGreen: true, floor: { ok: true }, verdict: () => ({ verdict: 'pass' }) }), /does not have the scenario this bet adds yet: "Given a visitor on a phone"/);
  fs.appendFileSync(path.join(tmp, 'product/journeys/signup.md'), 'Given a visitor on a phone\nWhen they sign up\nThen the button is visible\n');
  assert.throws(() => bets.advance(b.id, { checkGreen: true, floor: { ok: false, findings: [{ file: 'a.test.mjs', why: 'a test is skipped' }] }, verdict: () => ({ verdict: 'pass' }) }), /floor was lowered: a\.test\.mjs: a test is skipped/);
  // Code quality gate: a verdict counts only from a run kit started.
  assert.throws(() => judge.record(b.id, { kind: 'code', verdict: 'pass', notes: 'trust me' }), /builder cannot judge its own work/);
  assert.throws(() => bets.advance(b.id, { checkGreen: green(), verdict: (k) => judge.latest(b.id, k) }), /no code review/);
  process.env.FAKE_VERDICT = 'fail';
  await judge.run(b.id, { kind: 'code' });
  assert.throws(() => bets.advance(b.id, { checkGreen: green(), verdict: (k) => judge.latest(b.id, k) }), /reviewer failed it/);
  process.env.FAKE_VERDICT = 'pass';
  await judge.run(b.id, { kind: 'code' });
  bets.advance(b.id, { checkGreen: green(), verdict: (k) => judge.latest(b.id, k) });
  assert.equal(bets.get(b.id).stage, 'reviewed');

  // Output quality gate.
  await judge.run(b.id, { kind: 'product' });
  bets.advance(b.id, { verdict: (k) => judge.latest(b.id, k) });
  assert.equal(bets.get(b.id).stage, 'judged');

  // Delivery: the owner rejects, their words send it back, the next delivery is accepted.
  assert.throws(() => bets.advance(b.id), /deliver it/);
  // A release reaches the owner only through deliver's gate, unchanged: never for a missing bet or one not judged.
  const gate = await lib('release-gate');
  assert.throws(() => outbox.add('Delivered: Ghost', { kind: 'release', bet: 'B-20990101-99', detail: 'try it' }), /no bet B-20990101-99[\s\S]*\.\/kit deliver/);
  assert.throws(() => judge.deliver('B-20990101-99'), /no bet B-20990101-99/, 'kit deliver asks the same question');
  const raw = bets.create('Unjudged', { problem: 'p' });
  assert.throws(() => outbox.add('Delivered: Unjudged', { kind: 'release', bet: raw.id, detail: 'try it' }), /is idea: only a judged bet is delivered/);
  assert.throws(() => judge.deliver(raw.id), /is idea: only a judged bet is delivered/);
  fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: raw.id, stage: 'judged' })}\n`);
  assert.deepEqual(gate.undeliverable(raw.id), [], 'deliver is not tightened: a judged bet goes, product run or not (a small no-UI bet has none)');
  assert.equal(gate.productPass(raw.id), false);
  fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: raw.id, stage: 'dropped' })}\n`);
  assert.equal(gate.productPass(b.id), true, 'the judge passed the bet being delivered');
  const d1 = judge.deliver(b.id);
  assert.equal(outbox.openItems().length, 1);
  said(`${d1.id} no: the button is hidden on mobile`);
  await outbox.decide(d1.id, 'denied', { viaChat: true, quote: `${d1.id} no: the button is hidden on mobile`, relay: 'ask', note: 'button hidden on mobile' });
  assert.equal(outbox.tasks()[0].kind, 'feedback');
  assert.match(outbox.tasks()[0].cmd, /rework/);
  bets.rework(b.id, { note: 'the button is hidden on mobile' });
  outbox.done(d1.id);
  assert.equal(judge.latest(b.id, 'code'), null, 'old verdicts do not count after a rework');
  await judge.run(b.id, { kind: 'code' });
  bets.advance(b.id, { checkGreen: true, verdict: (k) => judge.latest(b.id, k) });
  await judge.run(b.id, { kind: 'product' });
  bets.advance(b.id, { verdict: (k) => judge.latest(b.id, k) });
  const d2 = judge.deliver(b.id);
  said(`${d2.id} good, ship it`);
  await outbox.decide(d2.id, 'approved', { viaChat: true, quote: `${d2.id} good, ship it`, relay: 'ask' });
  bets.advance(b.id);
  outbox.done(d2.id);
  assert.equal(bets.get(b.id).stage, 'delivered');

  // Grading at the check date.
  assert.equal(bets.due().length, 1);
  bets.grade(b.id, { hit: 'yes', actual: 'completion 57% (analytics, 2 weeks)' });
  assert.equal(bets.get(b.id).stage, 'graded');

  const brief = await lib('brief');
  const s = brief.scorecard();
  assert.equal(s.delivered, 2);
  assert.equal(s.accepted, 1);
  assert.equal(s.acceptedFirstTry, 0);
  assert.equal(s.reworks, 1);
  assert.equal(s.hitRate, 1);
});

test('new screens need the owner preview; a large bet needs their spend decision', async () => {
  const bets = await lib('bets');
  const outbox = await lib('outbox');
  const b = bets.create('Onboarding tour', { problem: 'new users do not find projects', journey: 'signup' });
  bets.score(b.id, { reach: 100, impact: 1, confidence: 0.5, costUsd: 40, sources: 'guess from vision', evidence: 'proven' });
  put(`team/research/${b.id}.md`, 'x');
  bets.advance(b.id);
  bets.set(b.id, { metric: 'm', kill: 'k', checkDate: '2099-01-01', ui: 'new', doneWhen: 'true' });
  put(`team/design/${b.id}.md`, '## Journey changes\nnone\n## Architecture\napp/contracts/tour, app/surfaces/tour\n## UI\nempty, loading, error states\n');
  assert.throws(() => bets.advance(b.id), /design\/system\.md/);
  put('team/design/system.md', '# system\n');
  // new screens: the owner picks a direction from a review pack before the design is settled
  assert.throws(() => bets.advance(b.id), /Which direction\?: write team\/packs\//);
  assert.throws(() => outbox.add('Which direction?', { kind: 'concepts', bet: b.id, pack: 'team/packs/c.md', options: ['a', 'b'], recommend: 'a' }), /does not exist/);
  put('team/packs/c.md', '## The ask\nWhich direction?\n## Problem\np\n## Evidence\n- [reviews](https://example.com)\n## Options\n### A\n![a](a.png)\n### B\nb\n## Recommendation\nA\n## Cost\n$4\n');
  const con = outbox.add('Which direction?', { kind: 'concepts', bet: b.id, pack: 'team/packs/c.md', options: ['A', 'B'], recommend: 'A' });
  assert.throws(() => bets.advance(b.id), /concepts is with the owner/);
  said(`${con.id}: go with B`);
  await outbox.decide(con.id, 'answered', { viaChat: true, quote: `${con.id}: go with B`, answer: 'B', relay: 'ask' });
  bets.advance(b.id);
  const packs = await lib('packs');
  const html = fs.readFileSync(packs.portal(), 'utf8');
  assert.match(html, /Tickets/);
  assert.match(fs.readFileSync(path.join(tmp, '.kit/state/portal', `${con.id}.html`), 'utf8'), /missing image a\.png[\s\S]*<h3>B<\/h3>/);
  assert.throws(() => bets.advance(b.id), /above askAboveUsd/);
  assert.doesNotThrow(() => { try { bets.advance(b.id); } catch (e) { if (/new screens: show them/.test(e.message)) throw e; } }, 'the concepts pick stands in for the preview');
  const s = outbox.add(`Spend: ${b.title}`, { kind: 'spend', bet: b.id, detail: 'a guided tour' });
  assert.throws(() => bets.advance(b.id), /the spend is with the owner/);
  said(`${s.id} go, spend it`);
  await outbox.decide(s.id, 'approved', { viaChat: true, quote: `${s.id} go, spend it`, relay: 'ask' });
  bets.advance(b.id);
  assert.equal(bets.get(b.id).stage, 'building');
});

test('work in progress is limited; agenda finishes the bet in progress first', async () => {
  const bets = await lib('bets');
  const agenda = await lib('agenda');
  const b = bets.create('Third bet', { problem: 'p', journey: 'signup' });
  bets.score(b.id, { reach: 9999, impact: 3, confidence: 1, costUsd: 1, sources: 's', evidence: 'proven' });
  put(`team/research/${b.id}.md`, 'x');
  bets.advance(b.id);
  bets.set(b.id, { metric: 'm', kill: 'k', checkDate: '2099-01-01', ui: 'none', doneWhen: 'true' });
  put(`team/design/${b.id}.md`, '## Journey changes\nnone\n## Architecture\napp/contracts/x, app/core/x\n');
  bets.advance(b.id);
  assert.throws(() => bets.advance(b.id), /work in progress is at its limit/);
  const rows = agenda.build().rows.filter((r) => r.kind === 'bet');
  assert.match(rows[0].what, /building: Onboarding tour/);
  assert.match(rows[1].what, /Third bet/);
});

test('a small bet skips the paperwork, not the checks; three reworks stop it', async () => {
  const bets = await lib('bets');
  const agenda = await lib('agenda');
  const all = bets.all().filter((x) => bets.IN_PROGRESS.includes(x.stage));
  for (const x of all) fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: x.id, stage: 'dropped' })}\n`);
  const b = bets.create('Fix the rounding label', { problem: 'owner: label says 100 not 1,000', journey: 'signup', size: 'S' });
  bets.score(b.id, { reach: 50, impact: 0.5, confidence: 0.9, costUsd: 0.3, sources: 'owner feedback', evidence: 'proven' });
  bets.advance(b.id);
  assert.throws(() => bets.advance(b.id), /no --ui[\s\S]*no --done-when/);
  bets.set(b.id, { ui: 'none', doneWhen: 'node --test app' });
  bets.advance(b.id);
  bets.advance(b.id, { base: 'abc' });
  assert.throws(() => bets.advance(b.id, { checkGreen: true, floor: { ok: true }, doneWhen: { ok: false, out: '1 failing' }, verdict: () => ({ verdict: 'pass' }) }), /done-when command does not pass yet: node --test app/);
  bets.advance(b.id, { checkGreen: true, floor: { ok: true }, doneWhen: { ok: true }, verdict: () => ({ verdict: 'pass' }) });
  bets.advance(b.id, { verdict: () => null });
  assert.equal(bets.get(b.id).stage, 'judged', 'a small change with no UI needs no product judge');
  for (let i = 0; i < 3; i++) bets.rework(b.id, { note: `try ${i}` });
  assert.equal(agenda.build().rows.find((r) => r.kind === 'stuck')?.p, 1);
});

test('an unattended cycle gets its product verdict from kit judge run, its own process; judge start refuses under kit run (I-53)', async () => {
  const { spawnSync } = await import('node:child_process');
  const bets = await lib('bets');
  const judge = await lib('judge');
  const agenda = await lib('agenda');
  const store = await lib('store');
  const runner = await lib('run');
  for (const x of bets.all().filter((y) => bets.IN_PROGRESS.includes(y.stage))) fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: x.id, stage: 'dropped' })}\n`);
  const b = bets.create('Headless verdict', { problem: 'p', journey: 'signup', size: 'S' });
  bets.score(b.id, { reach: 50, impact: 0.5, confidence: 0.9, costUsd: 0.3, sources: 'bench', evidence: 'proven' });
  bets.advance(b.id);
  bets.set(b.id, { ui: 'change', doneWhen: 'true' });
  bets.advance(b.id);
  bets.advance(b.id, { base: 'abc' });
  bets.advance(b.id, { checkGreen: true, floor: { ok: true }, doneWhen: { ok: true }, verdict: () => ({ verdict: 'pass' }) });
  assert.equal(bets.get(b.id).stage, 'reviewed');
  // the judge is a separate command agent that records through the CLI, as a headless judge does
  const cli = path.join(SEED, '.kit/cli.mjs');
  put('fake-cli-judge.mjs', `import { spawnSync } from 'node:child_process';
const prompt = process.argv.at(-1);
const bet = prompt.match(/bet (B-\\d{8}-\\d{2})/)[1];
if (!prompt.includes('./kit judge record ' + bet + ' --kind product')) { console.error('the prompt does not say how to record'); process.exit(3); }
const fs = await import('node:fs');
fs.mkdirSync('team/judge/' + bet, { recursive: true });
fs.writeFileSync('team/judge/' + bet + '/notes.md', 'played it headless');
const r = spawnSync('node', [${JSON.stringify(cli)}, 'judge', 'record', bet, '--kind', 'product', '--verdict', 'pass', '--scores', 'task=9,feel=9,look=9,clarity=9,delight=9,robustness=9', '--evidence', 'team/judge/' + bet + '/', '--notes', 'played every example headless'], { encoding: 'utf8', timeout: 120000 });
process.stdout.write(r.stdout + r.stderr);
process.exit(r.status);`);
  const cfgFile = path.join(tmp, 'team', 'config.json');
  const cfg = fs.readFileSync(cfgFile, 'utf8');
  fs.writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(cfg), judge: { name: 'command', cmd: 'node', args: [path.join(tmp, 'fake-cli-judge.mjs')], perRunUsd: 1 } }));
  const kit = (...a) => spawnSync('node', [cli, ...a], { cwd: tmp, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp, KIT_RUN: '1' } });
  try {
    // under kit run: the open-session way is refused, with the way that works
    const s = kit('judge', 'start', b.id, '--kind', 'product');
    assert.notEqual(s.status, 0, s.stdout);
    assert.match(s.stderr, new RegExp(`\\./kit judge run ${b.id} --kind product`));
    // the cycle itself can never record a verdict: that is the separation of builder and judge
    const c = store.config();
    assert.ok(c.agent.disallowedTools.includes('Bash(./kit judge record *)'));
    const args = runner.command(c.agent, 'p', 1).args;
    assert.ok(args[args.indexOf('--disallowedTools') + 1].split(',').includes('Bash(./kit judge record *)'));
    // the agenda tells an unattended cycle the way that works, and an open session its own
    process.env.KIT_RUN = '1';
    let row;
    try {
      row = agenda.build().rows.find((r) => r.kind === 'bet' && r.what.startsWith(b.id));
    } finally {
      delete process.env.KIT_RUN;
    }
    // B-20261220-18: kit run judges it itself between cycles, so inside a cycle the row is a wait (stuck skips it)
    assert.equal(row.cmd, 'log the cycle as quiet: kit run judges it before the next cycle');
    assert.equal(row.judge, b.id);
    const open = agenda.build().rows.find((r) => r.kind === 'bet' && r.what.startsWith(b.id));
    assert.match(open.cmd, new RegExp(`\\./kit judge start ${b.id} --kind product[\\s\\S]*fresh subagent`));
    // headless, end to end: kit judge run starts the judge's own process, which records, and the parent confirms it
    const r = kit('judge', 'run', b.id, '--kind', 'product');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /product: pass/);
    const v = judge.latest(b.id, 'product');
    assert.equal(v?.verdict, 'pass');
    assert.equal(v.scores.task, 9);
    bets.advance(b.id, { verdict: (k) => judge.latest(b.id, k) });
    assert.equal(bets.get(b.id).stage, 'judged');
  } finally {
    fs.writeFileSync(cfgFile, cfg);
  }
});
