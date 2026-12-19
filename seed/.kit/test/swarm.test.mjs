// The team lead in a real git repository, with fake workers that write and commit their own part.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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
// the team folder and the code repo "app" (repos/app) each have their own git; parts are built in the repo
const git = (...a) => execFileSync('git', a, { cwd: path.join(tmp, 'repos/app'), encoding: 'utf8' }).trim();
const gitTeam = (...a) => execFileSync('git', a, { cwd: tmp, encoding: 'utf8' }).trim();
const lib = (m) => import(`../lib/${m}.mjs`);

before(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kit-swarm-')));
  // A fake worker: in the checkout its prompt names, writes one file in the first path it owns (or outside, when
  // told), records its env, commits there.
  put(
    '.fake/worker.mjs',
    `import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const prompt = process.argv.at(-1);
const at = prompt.match(/Your checkout of \\S+ is (\\S+):/)[1];
const own = prompt.match(/may change nothing else: (.*)\\./)[1].split(', ')[0].split('/').slice(2).join('/');
const name = process.env.KIT_WORKER;
const target = process.env.FAKE_STRAY === name ? 'app/core/stray.mjs' : own + '/' + name + '.mjs';
fs.mkdirSync(at + '/' + target.slice(0, target.lastIndexOf('/')), { recursive: true });
fs.writeFileSync(at + '/' + target, 'export const port = ' + process.env.PORT + '; // ' + process.env.KIT_DB + '\\n');
execFileSync('git', ['add', '-A', 'app'], { cwd: at });
execFileSync('git', ['-c', 'user.email=w@x', '-c', 'user.name=w', 'commit', '-qm', name], { cwd: at });
console.log('DONE');`,
  );
  put('team/config.json', JSON.stringify({ name: 'team', wip: 1, budget: { perCycleUsd: 2, perDayUsd: 50 }, agent: { name: 'command', cmd: 'node', args: [path.join(tmp, '.fake/worker.mjs')] }, swarm: { maxWorkers: 2, portBase: 5000, portsPerWorker: 10, linkDeps: [], setup: '' } }));
  put('team/rules/app.json', fs.readFileSync(path.join(SEED, '.kit/repos/code/rules.json'), 'utf8'));
  put('team/repos.json', '{"app":{"kind":"code","path":"repos/app"}}');
  put('CLAUDE.md', '# t\n');
  put('.gitignore', '.kit/state/\n.fake/\nrepos/\n');
  put('repos/app/app/contracts/order.mjs', 'export const shape = 1;\n');
  for (const g of [git, gitTeam]) {
    g('init', '-q');
    g('add', '-A');
    g('-c', 'user.email=w@x', '-c', 'user.name=w', 'commit', '-qm', 'contracts');
  }
  process.env.KIT_ROOT = tmp;
});

async function building(title) {
  const bets = await lib('bets');
  const b = bets.create(title, { problem: 'p', journey: 'j' });
  bets.score(b.id, { reach: 10, impact: 1, confidence: 0.5, costUsd: 6, sources: 's', evidence: 'proven' });
  // Jump to designed for this test: the stage gates are covered in flow.test.mjs.
  fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: b.id, stage: 'designed' })}\n`);
  return b;
}

test('the lead plans waves, places, ports, databases and cost before anyone starts', async () => {
  const swarm = await lib('swarm');
  const b = await building('Orders');
  assert.throws(() => swarm.plan(b.id, ['api:repos/app/app/core/orders;usd=2', 'ui:repos/app/app/core/orders/view;usd=2']), /both own/);
  assert.throws(() => swarm.plan(b.id, ['api:repos/app/app/contracts/x;usd=2', 'ui:repos/app/app/surfaces/x;usd=2']), /contracts/);
  assert.throws(() => swarm.plan(b.id, ['a:repos/app/app/core/a;after=b;usd=1', 'b:repos/app/app/core/b;after=a;usd=1']), /circle/);
  assert.throws(() => swarm.plan(b.id, ['a:repos/app/app/core/a;usd=9', 'b:repos/app/app/core/b;usd=9']), /over the bet's \$6 estimate/);
  assert.throws(() => swarm.plan(b.id, ['a:app/core/a;usd=2', 'b:repos/app/app/core/b;usd=2']), /under repos\/<repo>\//);
  assert.throws(() => swarm.plan(b.id, ['a:repos/nope/x;usd=2', 'b:repos/app/app/core/b;usd=2']), /no repo "nope"/);
  swarm.plan(b.id, ['rules:repos/app/app/core/orders;usd=2', 'store:repos/app/app/adapters/orders;usd=2', 'screen:repos/app/app/surfaces/orders;after=rules+store;usd=2']);
  const l = swarm.lead(b.id);
  assert.deepEqual(l.waves.map((w) => [w.place, w.parts.map((p) => p.name)]), [['worktree', ['rules', 'store']], ['folder', ['screen']]]);
  assert.deepEqual(l.waves[0].parts.map((p) => p.env.PORT), ['5000', '5010']);
  assert.equal(l.waves[0].parts[0].env.KIT_DB, `team_${b.id.toLowerCase().replaceAll('-', '_')}_rules`);
  assert.equal(l.usd, 6);
  assert.equal(l.trust.ok, false, 'no deliveries yet: parallel work is not earned');
  assert.equal(l.waves[0].parallel, 1);
  assert.equal(l.fits, true);
});

test('parts build in parallel worktrees, then in the folder, and merge as one', async () => {
  const swarm = await lib('swarm');
  const bets = await lib('bets');
  const ledger = await lib('ledger');
  const [b] = bets.all();
  bets.advance(b.id, { base: { '.': gitTeam('rev-parse', 'HEAD'), app: git('rev-parse', 'HEAD') } });
  const r = await swarm.run(b.id);
  assert.equal(r.merged, true, r.why);
  assert.deepEqual(r.reports.map((x) => [x.part, x.place, x.ok]).sort(), [['rules', 'worktree', true], ['screen', 'folder', true], ['store', 'worktree', true]]);
  for (const f of ['app/core/orders/rules.mjs', 'app/adapters/orders/store.mjs', 'app/surfaces/orders/screen.mjs']) assert.ok(fs.existsSync(path.join(tmp, 'repos/app', f)), f);
  assert.match(fs.readFileSync(path.join(tmp, 'repos/app/app/adapters/orders/store.mjs'), 'utf8'), /port = 50[01]0/);
  assert.equal(git('worktree', 'list').split('\n').length, 1, 'worktrees are removed after the merge');
  assert.equal(ledger.summary({ by: 'bet' }).rows.find((x) => x.key === b.id).runs, 3, 'every worker is billed to the bet');
});

test('a worker that changes a path it does not own stops the team before any merge', async () => {
  const swarm = await lib('swarm');
  const bets = await lib('bets');
  const [first] = bets.all();
  fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: first.id, stage: 'delivered' })}\n`);
  const b = await building('Refunds');
  swarm.plan(b.id, ['calc:repos/app/app/core/refunds;usd=2', 'api:repos/app/app/surfaces/refunds;usd=2']);
  bets.advance(b.id, { base: { app: git('rev-parse', 'HEAD') } });
  const head = git('rev-parse', 'HEAD');
  process.env.FAKE_STRAY = 'api';
  const r = await swarm.run(b.id);
  delete process.env.FAKE_STRAY;
  assert.equal(r.merged, false);
  assert.match(r.reports.find((x) => x.part === 'api').why, /does not own: repos\/app\/app\/core\/stray\.mjs/);
  assert.equal(git('rev-parse', 'HEAD'), head, 'nothing was merged');
});

test('a shared test resource is held by one worker at a time', async () => {
  const swarm = await lib('swarm');
  const status = swarm.lock('browser', ['node', '-e', `require('fs').writeFileSync(${JSON.stringify(path.join(tmp, '.kit/state/held'))}, String(require('fs').existsSync(${JSON.stringify(path.join(tmp, '.kit/state/locks/browser'))})))`]);
  assert.equal(status, 0);
  assert.equal(fs.readFileSync(path.join(tmp, '.kit/state/held'), 'utf8'), 'true');
  assert.equal(fs.existsSync(path.join(tmp, '.kit/state/locks/browser')), false, 'released after the command');
});
