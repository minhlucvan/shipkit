// B-20261220-18: kit run judges a reviewed bet itself, between cycles. A cycle may not record a verdict (it runs with
// `Bash(./kit judge record *)` disallowed), and a judge started inside a cycle's Bash call dies at the tool's timeout,
// so kit run starts the product judge in its own process when make's top row needs a round: one round per kit run.
// Every project here gets its state through ./kit (bet new, score, set, advance, commit, judge run): only the
// config, the fakes and the product files are written by hand.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tempDir } from './tmp.mjs';

const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const SCORES = 'task=9,feel=9,look=9,clarity=9,delight=9,robustness=9';
const LOW = 'task=6,feel=5,look=6,clarity=6,delight=5,robustness=6'; // the 2.9.9 bench's first round (I-20261220-80)

// the reviewer and the judge: a command agent that records through the CLI, as a headless judge does.
// FAKE_JUDGE=fail-exit ends without a verdict and exits 1; FAKE_JUDGE=fail-low records a product fail below the bar;
// FAKE_REVIEW=fail records a code fail; FAKE_SLEEP_MS plays a long round first.
const FAKE = `import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const prompt = process.argv.at(-1);
const bet = prompt.match(/bet (B-\\d{8}-\\d{2})/)[1];
const kind = prompt.includes('code reviewer') ? 'code' : 'product';
if (kind === 'product') { fs.mkdirSync('.kit/state', { recursive: true }); fs.appendFileSync('.kit/state/fake-rounds', 'x'); }
if (kind === 'product' && process.env.FAKE_SLEEP_MS) await new Promise((r) => setTimeout(r, Number(process.env.FAKE_SLEEP_MS)));
if (kind === 'product' && process.env.FAKE_JUDGE === 'fail-exit') { console.log('Chrome would not start; no verdict'); process.exit(1); }
const low = (kind === 'product' && process.env.FAKE_JUDGE === 'fail-low') || (kind === 'code' && process.env.FAKE_REVIEW === 'fail');
const extra = kind === 'product' ? ['--scores', low ? '${LOW}' : '${SCORES}', '--evidence', 'team/judge/' + bet + '/'] : [];
if (kind === 'product') { fs.mkdirSync('team/judge/' + bet, { recursive: true }); fs.writeFileSync('team/judge/' + bet + '/notes.md', 'played every example'); }
const r = spawnSync(process.execPath, [${JSON.stringify(CLI)}, 'judge', 'record', bet, '--kind', kind, '--verdict', low ? 'fail' : 'pass', '--notes', kind + ': checked every example', ...extra], { encoding: 'utf8', timeout: 120000 });
process.stdout.write(r.stdout + r.stderr);
process.exit(r.status);
`;

const QUALITY = '# Quality\n\n## The hardest user\n\nA diner on an old phone.\n\n## Method\n\nSplit a bill cold, twice.\n\n## Dimensions\n\n| Dimension | 10 looks like | How the player tests it |\n|---|---|---|\n| task | done in a minute | cold, timed |\n| feel | instant | fast taps |\n| look | finished | compare |\n| clarity | obvious | hesitations |\n| delight | comes back | tomorrow? |\n| robustness | unbreakable | abuse |\n';

/** A project with one bet at `reviewed` (a code pass, no product verdict yet), reached through ./kit. */
function reviewedProject() {
  const dir = tempDir('kit-hjudge-');
  const put = (p, s) => {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), s);
  };
  const fake = { name: 'command', cmd: process.execPath, args: [path.join(dir, 'fake-judge.mjs')], perRunUsd: 1 };
  put('team/config.json', JSON.stringify({ name: 'h', budget: { perCycleUsd: 2, perDayUsd: 1000 }, agent: { name: 'command', cmd: process.execPath, args: [path.join(dir, 'cycle.cjs')] }, judge: fake, reviewer: fake }));
  put('cycle.cjs', `require('fs').writeFileSync(${JSON.stringify(path.join(dir, 'ran'))}, 'yes');\n`);
  put('fake-judge.mjs', FAKE);
  put('CLAUDE.md', 'ok\n');
  put('.gitignore', 'ran\n');
  put('product/vision.md', '# Split\n\nFriends split an uneven dinner bill on their phone.\n');
  put('product/quality.md', QUALITY);
  put('product/journeys/split.md', '# Split\nGiven four friends and a bill of $83.10\nWhen they split it\nThen each sees an exact share in cents\n');
  const kit = (...a) => execFileSync(process.execPath, [CLI, ...a], { cwd: dir, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  execFileSync('git', ['init', '-q'], { cwd: dir });
  kit('commit', '-m', 'the project');
  const id = kit('bet', 'new', 'Split a bill', '--problem', 'uneven dinners are hard to split', '--size', 'S', '--journey', 'split').match(/B-\d{8}-\d{2}/)[0];
  kit('bet', 'score', id, '--reach', '50', '--impact', '0.5', '--confidence', '0.9', '--cost-usd', '0.3', '--sources', 'bench', '--evidence', 'proven');
  kit('bet', 'advance', id);
  kit('bet', 'set', id, '--ui', 'change', '--done-when', 'true');
  kit('bet', 'advance', id);
  kit('bet', 'advance', id);
  kit('judge', 'run', id, '--kind', 'code');
  kit('bet', 'advance', id);
  assert.match(kit('bet', 'show', id), /reviewed/);
  return { dir, kit, id };
}

const kitRun = (dir, args = [], env = {}) => spawnSync(process.execPath, [CLI, 'run', ...args], { cwd: dir, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir, ...env } });
const verdicts = (dir, kind) => (fs.existsSync(path.join(dir, 'team/ledger/verdicts.jsonl')) ? fs.readFileSync(path.join(dir, 'team/ledger/verdicts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((v) => v.type === 'verdict' && v.kind === kind) : []);

test('(i) kit run judges a reviewed bet itself: the product verdict is recorded and no cycle starts; the next kit run starts a cycle', () => {
  const { dir, kit, id } = reviewedProject();
  const agenda = JSON.parse(kit('agenda', '--loop', 'make', '--json'));
  assert.equal(agenda.rows[0].judge, id, 'the reviewed row is tagged for a product round');
  const r = kitRun(dir);
  const out = r.stdout + r.stderr;
  assert.equal(r.status, 0, out);
  assert.match(out, new RegExp(`^judged ${id} in its own process \\(product: pass\\)\\. No cycle this run: the next kit run starts one\\.$`, 'm'));
  assert.equal(verdicts(dir, 'product').at(-1)?.verdict, 'pass');
  assert.ok(!fs.existsSync(path.join(dir, 'ran')), 'no cycle started in the run that judged');
  assert.equal(JSON.parse(kit('agenda', '--loop', 'make', '--json')).rows[0].judge, undefined, 'judged on this build: no tag');
  const next = kitRun(dir);
  assert.equal(next.status, 0, next.stdout + next.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'ran')), 'the next kit run starts a cycle');
  assert.equal(verdicts(dir, 'product').length, 1, 'one round per kit run, and none once judged');
});

test('(ii) a long round: a judge that sleeps past a short simulated tool timeout still records, because kit run waits for it', () => {
  const { dir, id } = reviewedProject();
  const toolTimeoutMs = 500; // the Bash tool's limit, scaled down: a judge started in a cycle's Bash call dies there
  const t0 = Date.now();
  const r = kitRun(dir, [], { FAKE_SLEEP_MS: String(toolTimeoutMs * 3) });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(Date.now() - t0 >= toolTimeoutMs * 3, 'kit run waited for the whole round');
  assert.equal(verdicts(dir, 'product').at(-1)?.bet, id);
});

test('(iii) a judge that fails is told as a failed run: headless runs stop, the owner is told, exit non-zero, no cycle', () => {
  const { dir, kit, id } = reviewedProject();
  const r = kitRun(dir, [], { FAKE_JUDGE: 'fail-exit' });
  const out = r.stdout + r.stderr;
  assert.notEqual(r.status, 0, out);
  assert.match(out, new RegExp(`^stopped: the product judge failed on ${id}: Chrome would not start; no verdict$`, 'm'));
  // review 952934b5b2f9221c: the stop names the judge, not the cycle's driver
  assert.match(out, new RegExp(`^told the owner \\(desktop\\): Headless runs stopped: the product judge failed on ${id}: Chrome would not start; no verdict\\. Look at the last run's output: the team tries again on its own at \\d\\d:\\d\\d\\.`, 'm'));
  assert.doesNotMatch(out, /cycle\.cjs failed/);
  assert.equal(verdicts(dir, 'product').length, 0);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
  const brief = kit('brief');
  assert.match(brief, new RegExp(`^Loop is stopped: the product judge failed on ${id}: Chrome would not start; no verdict\\.`, 'm'));
  assert.doesNotMatch(brief, /cycle\.cjs failed/);
});

test('a judge round that succeeds after a failed one clears the stop: brief and banner no longer say headless runs stopped', () => {
  const { dir, kit, id } = reviewedProject();
  assert.notEqual(kitRun(dir, [], { FAKE_JUDGE: 'fail-exit' }).status, 0);
  assert.match(kit('brief'), /^Loop is stopped: /m);
  const ok = kitRun(dir, ['--retry']); // the judge's own failure holds plain kit run (review a26f14986d06fab3)
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, new RegExp(`^judged ${id} in its own process \\(product: pass\\)`, 'm'));
  const brief = kit('brief');
  assert.doesNotMatch(brief, /stopped/, brief);
  kit('portal');
  assert.doesNotMatch(fs.readFileSync(path.join(dir, '.kit/state/portal/index.html'), 'utf8'), /id="banner"/);
});

test('(iv) kit run --dry-run says it would judge, and judges nothing', () => {
  const { dir, id } = reviewedProject();
  const r = kitRun(dir, ['--dry-run']);
  const out = r.stdout + r.stderr;
  assert.equal(r.status, 0, out);
  assert.match(out, new RegExp(`^dry run: would judge ${id} first \\(kit judge run ${id} --kind product, in its own process\\), and start no cycle$`, 'm'));
  assert.equal(verdicts(dir, 'product').length, 0, 'nothing judged');
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
});

test('(v) a cycle still runs with Bash(./kit judge record *) disallowed, and its agenda row is a wait while kit run judges', () => {
  const { dir, id } = reviewedProject();
  const row = JSON.parse(execFileSync(process.execPath, [CLI, 'agenda', '--loop', 'make', '--json'], { cwd: dir, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir, KIT_RUN: '1' } })).rows[0];
  assert.equal(row.cmd, 'log the cycle as quiet: kit run judges it before the next cycle', 'inside a cycle: a wait, which stuck skips');
  assert.equal(row.judge, id);
  // a project on the default (claude) driver: the cycle's command, as dry-run prints it without starting it
  const plain = tempDir('kit-hjudge-plain-');
  fs.mkdirSync(path.join(plain, 'team'), { recursive: true });
  fs.writeFileSync(path.join(plain, 'team/config.json'), JSON.stringify({ name: 'p', budget: { perCycleUsd: 2, perDayUsd: 1000 } }));
  const r = kitRun(plain, ['--dry-run']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const denied = r.stdout.match(/"--disallowedTools" "([^"]*)"/)?.[1] || '';
  assert.ok(denied.split(',').includes('Bash(./kit judge record *)'), r.stdout);
});

// I-20261220-80: a 2.9.9 bench failed B-01's first round (task 6, feel 5 … bar 8); four cycles fixed the findings and
// committed, but the untagged "plays below the bar" row stayed on top of make, so kit run never judged the rework,
// and the cycles drifted to an opportunities pack and a new bet.
/** A reviewed bet, its product in repos/app, whose first product round kit run judged as a fail below the bar.
 * `rework(n)` commits a change in repos/app (what the judge plays); `review(verdict)` runs the code reviewer. */
function failedOnce() {
  const p = reviewedProject();
  p.kit('repo', 'new', 'app', '--kind', 'doc');
  p.kit('commit', '-m', 'the app repo');
  const r = kitRun(p.dir, [], { FAKE_JUDGE: 'fail-low' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`^judged ${p.id} in its own process \\(product: fail\\)`, 'm'));
  assert.ok(!fs.existsSync(path.join(p.dir, 'ran')));
  const rework = (n) => {
    fs.writeFileSync(path.join(p.dir, 'repos/app/split.md'), `# Split\n\nThe player's findings, fixed (${n}).\n`);
    p.kit('commit', '-m', `rework ${n}: the player's findings`);
  };
  const review = (verdict = 'pass') => {
    const v = spawnSync(process.execPath, [CLI, 'judge', 'run', p.id, '--kind', 'code'], { cwd: p.dir, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: p.dir, FAKE_REVIEW: verdict } });
    assert.match(v.stdout, new RegExp(`^code: ${verdict}$`, 'm'), v.stdout + v.stderr);
  };
  const top = () => JSON.parse(p.kit('agenda', '--loop', 'make', '--json')).rows[0];
  return { ...p, rework, review, top };
}

// review 6be3d5d33d966c99: the judge plays only what is in repos/, so only a change there is a rework
test('after a failed round, a cycle that commits only a team note (a vault note) does not trigger a re-judge', () => {
  const { dir, kit, top } = failedOnce();
  kit('kb', 'new', 'decision', 'Split rounds down to the cent', '--source', 'team/judge/');
  kit('commit', '-m', 'a note on rounding');
  assert.equal(top().kind, 'quality');
  assert.equal(top().judge, undefined, JSON.stringify(top()));
  assert.doesNotMatch(top().what, /reworked/);
  const r = kitRun(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'ran')), 'a cycle started');
  assert.equal(verdicts(dir, 'product').length, 1, 'one product verdict');
});

test('a code fail on the rework: make\'s row is the fix, not another review; after a fix commit in the repo, the review returns', () => {
  const { id, rework, review, top } = failedOnce();
  rework(1);
  review('fail');
  assert.equal(top().judge, undefined);
  assert.equal(top().cmd, `/build ${id}: fix what the reviewer listed (./kit judge list ${id}), commit, then ./kit judge run ${id} --kind code`);
  rework(2);
  assert.equal(top().cmd, `./kit judge run ${id} --kind code (the reviewer reads the rework; then kit run plays it)`);
  review('pass');
  assert.equal(top().judge, id);
});

// review 4f4b493662d9c3cc: the team folder's head is in the code state, and `kit commit` stages the loop log, so every
// cycle ending in a commit looked like a rework and kit run paid for a product round on an unchanged product
test('after a failed round, a commit of only the loop log is no rework: the row stays untagged and kit run starts a cycle', () => {
  const { dir, kit, top } = failedOnce();
  kit('loop', 'log', '--note', 'read the player\'s findings', '--done', 'quiet');
  kit('commit', '-m', 'the loop log');
  assert.equal(top().kind, 'quality');
  assert.equal(top().judge, undefined, `no rework, no round: ${JSON.stringify(top())}`);
  // the cycle does work (a team-folder commit, not in repos/): after the quiet tick above, a cycle that changed
  // nothing would make the team stuck, and that run now stops non-zero (I-20261220-90)
  fs.appendFileSync(path.join(dir, 'cycle.cjs'), `const { execFileSync } = require('child_process');\nrequire('fs').writeFileSync('notes.md', 'read the findings\\n');\nexecFileSync('git', ['add', 'notes.md'], { timeout: 30000 });\nexecFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'notes'], { timeout: 30000 });\n`);
  const r = kitRun(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'ran')), 'a cycle started');
  assert.equal(verdicts(dir, 'product').length, 1, 'no second product round');
});

test('a rework commit with no code pass on it: make\'s row is the code review, not a product round', () => {
  const { dir, id, rework, top } = failedOnce();
  rework(1);
  const row = top();
  assert.equal(row.judge, undefined, JSON.stringify(row));
  assert.match(row.what, new RegExp(`^${id} plays below the bar: .*\\(bar 8\\); reworked since that round: the code review first$`));
  assert.equal(row.cmd, `./kit judge run ${id} --kind code (the reviewer reads the rework; then kit run plays it)`);
  const r = kitRun(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'ran')), 'a cycle started, to run the code review');
  assert.equal(verdicts(dir, 'product').length, 1);
});

test('a failed round, a rework commit and a code pass on it: kit run judges round 2 on the reworked build and records it, no cycle', () => {
  const { dir, kit, id, rework, top } = failedOnce();
  rework(1);
  kit('judge', 'run', id, '--kind', 'code');
  assert.equal(top().judge, id, `the reworked, reviewed build is judged next: ${JSON.stringify(top())}`);
  assert.match(top().what, /; reworked since that round: play it again$/);
  const r = kitRun(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`^judged ${id} in its own process \\(product: pass\\)`, 'm'));
  assert.deepEqual(verdicts(dir, 'product').map((v) => v.verdict), ['fail', 'pass'], 'round 2 recorded');
  assert.ok(!fs.existsSync(path.join(dir, 'ran')), 'the run that judged started no cycle');
});

test('a failed round on an unchanged build: kit run starts a cycle to rework it, not a judge round', () => {
  const { dir, id, top } = failedOnce();
  assert.equal(top().kind, 'quality');
  assert.equal(top().judge, undefined, 'the same build is not played again');
  assert.match(top().what, new RegExp(`^${id} plays below the bar: task 6, feel 5, look 6, clarity 6, delight 5, robustness 6 \\(bar 8\\)`));
  const r = kitRun(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'ran')), 'a cycle started');
  assert.equal(verdicts(dir, 'product').length, 1, 'no second round');
});

test('below the bar with the rework done: no new bet, opportunities pack or weekly pass on the agenda until it is judged', () => {
  const { kit, id, rework, top } = failedOnce();
  const other = kit('bet', 'new', 'Tip calculator', '--problem', 'tipping is guesswork', '--size', 'S').match(/B-\d{8}-\d{2}/)[0];
  kit('loop', 'log', '--note', 'fixed the first two findings', '--done', 'build');
  const rows = () => JSON.parse(kit('agenda', '--loop', 'make', '--json')).rows;
  const starts = (r) => ['propose', 'weekly'].includes(r.kind) || r.what.startsWith(`${other} `);
  // on the failed build the rework is make's work, and the rest of the agenda shows as before
  assert.equal(top().judge, undefined);
  assert.deepEqual(rows().filter(starts).map((r) => r.kind).sort(), ['bet', 'propose', 'weekly']);
  rework(1);
  assert.match(top().what, new RegExp(`^${id} plays below the bar: .*reworked since that round`));
  assert.deepEqual(rows().filter(starts), [], 'finish one before starting the next');
  kit('judge', 'run', id, '--kind', 'code');
  assert.equal(top().judge, id);
  assert.deepEqual(rows().filter(starts), [], 'nor while its round waits');
});

// review a26f14986d06fab3: the failed-run stop is checked before the judge branch, so a judge that keeps failing is
// not paid for on every plain kit run; --retry is the owner's one more round
test('a failing product judge: three plain kit run calls book exactly one round; --retry then judges once more', () => {
  const { dir, id } = reviewedProject();
  const rounds = () => (fs.existsSync(path.join(dir, '.kit/state/fake-rounds')) ? fs.readFileSync(path.join(dir, '.kit/state/fake-rounds'), 'utf8').length : 0);
  for (const n of [1, 2, 3]) {
    const r = kitRun(dir, [], { FAKE_JUDGE: 'fail-exit' });
    assert.notEqual(r.status, 0, `call ${n}`);
    if (n > 1) assert.match(r.stdout, new RegExp(`^stopped: headless runs are stopped: the product judge failed on ${id}: Chrome would not start; no verdict\\. Look at the last run's output: the team tries again on its own at \\d\\d:\\d\\d\\. To try now: \\./kit run --retry \\(or log a cycle in an open session, or name another driver in team/config\\.json\\)\\.$`, 'm'), `call ${n}: ${r.stdout}`);
  }
  assert.equal(rounds(), 1, 'one round booked');
  assert.ok(!fs.existsSync(path.join(dir, 'ran')), 'and no cycle');
  const retry = kitRun(dir, ['--retry']);
  assert.equal(retry.status, 0, retry.stdout + retry.stderr);
  assert.match(retry.stdout, new RegExp(`^judged ${id} in its own process \\(product: pass\\)`, 'm'));
  assert.equal(rounds(), 2, '--retry judged once more');
});

// I-20261220-89: the judge path follows the same backoff as a cycle: plain kit run judges again on its own 1h after
// the failure, then 2h later, with no --retry and no second ring. KIT_NOW is the clock (only under the test runner)
test('a failing product judge: plain kit run judges again on its own after 1h, then 2h later; a judge that works then records', () => {
  const { dir, id } = reviewedProject();
  const T0 = Date.parse('2001-02-03T09:00:00Z');
  const at = (min) => ({ KIT_NOW: new Date(T0 + min * 60000).toISOString() });
  const hhmm = (min) => new Date(T0 + min * 60000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const rounds = () => (fs.existsSync(path.join(dir, '.kit/state/fake-rounds')) ? fs.readFileSync(path.join(dir, '.kit/state/fake-rounds'), 'utf8').length : 0);
  const fail = { FAKE_JUDGE: 'fail-exit' };
  assert.notEqual(kitRun(dir, [], { ...fail, ...at(0) }).status, 0);
  const wait = kitRun(dir, [], { ...fail, ...at(50) });
  assert.match(wait.stdout, new RegExp(`the team tries again on its own at ${hhmm(60)}\\. To try now`), wait.stdout);
  assert.equal(rounds(), 1, 'inside the wait no round');
  const probe = kitRun(dir, [], { ...fail, ...at(60) });
  assert.equal(rounds(), 2, 'the team judged again on its own');
  assert.match(probe.stdout, new RegExp(`^the retry failed: headless runs stay stopped, and the owner was told before; the team tries again on its own at ${hhmm(180)}$`, 'm'), probe.stdout);
  assert.doesNotMatch(probe.stdout, /^told the owner/m, 'no second ring');
  kitRun(dir, [], { ...fail, ...at(170) });
  assert.equal(rounds(), 2, 'the next wait is 2h');
  const back = kitRun(dir, [], at(180));
  assert.equal(back.status, 0, back.stdout + back.stderr);
  assert.equal(rounds(), 3);
  assert.match(back.stdout, new RegExp(`^judged ${id} in its own process \\(product: pass\\)`, 'm'));
});
