// The holes a review found, kept shut: forged verdicts, renamed or untracked tests, bad numbers, flag tricks.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';
import { tempDir } from './tmp.mjs';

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
const kit = (...a) => spawnSync('node', [path.join(SEED, '.kit', 'cli.mjs'), ...a], { cwd: tmp, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });

before(() => {
  tmp = tempDir('kit-guard-');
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

test('a verdict is recorded only for the bet and kind its run was started for', async () => {
  const bets = await lib('bets');
  const judge = await lib('judge');
  const b = bets.create('Thing', { problem: 'p' });
  Object.assign(process.env, { KIT_JUDGE_RUN: 'tok', KIT_JUDGE_KIND: 'code', KIT_JUDGE_BET: b.id });
  assert.throws(() => judge.record(b.id, { kind: 'product', verdict: 'pass', notes: 'n' }), /judges code for/);
  judge.record(b.id, { kind: 'code', verdict: 'pass', notes: 'read the diff' });
  for (const k of ['KIT_JUDGE_RUN', 'KIT_JUDGE_KIND', 'KIT_JUDGE_BET']) delete process.env[k];
  assert.equal(judge.verdicts(b.id).length, 0, 'unconfirmed until the run that started it confirms it');
});

test('the floor sees renamed and new untracked tests', async () => {
  const floor = await lib('floor');
  const base = gitApp('rev-parse', 'HEAD');
  gitApp('mv', 'app/core/total.test.mjs', 'app/core/total_cases.mjs');
  put('repos/app/app/core/new.test.mjs', "test.skip('later', () => {});\n");
  const why = floor.scan({ app: base }).findings.map((x) => `${x.file}: ${x.why}`);
  assert.ok(why.includes('app:app/core/total.test.mjs: a test file was deleted'), why.join('\n'));
  assert.ok(why.some((w) => w.startsWith('app:app/core/new.test.mjs: ')), why.join('\n'));
  gitApp('mv', 'app/core/total_cases.mjs', 'app/core/total.test.mjs');
  fs.rmSync(path.join(tmp, 'repos/app/app/core/new.test.mjs'));
});

test('cost rows cannot be negative; one open request per bet', async () => {
  const ledger = await lib('ledger');
  assert.throws(() => ledger.logCost({ usd: -100 }), /zero or more/);
  const outbox = await lib('outbox');
  const bets = await lib('bets');
  const a = bets.create('Same', { problem: 'p' });
  const b = bets.create('Same', { problem: 'p' });
  // a preview, not a release: a release now needs the judge's pass (flow.test covers that gate)
  const ra = outbox.add('Screens: Same', { kind: 'preview', bet: a.id, detail: 'look at it' });
  const rb = outbox.add('Screens: Same', { kind: 'preview', bet: b.id, detail: 'look at it' });
  assert.notEqual(ra.id, rb.id);
});

test('flags: the command comes first, booleans take no value, --k=v keeps dashes', () => {
  assert.match(kit('--note', 'x', 'outbox', 'list').stderr, /command comes first/);
  const r = kit('inbox', 'add', 'Note', '--kind', 'bug', '--note=--force broke it', '--json');
  assert.equal(r.status, 0, r.stderr);
});

test('the vault: typed, sourced, linked notes behind a current index', async () => {
  const vault = await lib('vault');
  fs.mkdirSync(path.join(tmp, 'team/knowledge/templates'), { recursive: true });
  fs.copyFileSync(path.join(SEED, 'team/knowledge/templates/decision.md'), path.join(tmp, 'team/knowledge/templates/decision.md'));
  assert.throws(() => vault.create('decision', 'Store quotes in the browser'), /--source/);
  const f = vault.create('decision', 'Store quotes in the browser', { source: 'team/design/B-1.md, 2026-12-19' });
  assert.equal(f, 'team/knowledge/decisions/001-store-quotes-in-the-browser.md');
  assert.deepEqual(vault.problems(), []);
  put('team/knowledge/domain/vat.md', '---\ntype: domain\ntitle: VAT\nsource: owner\n---\nSee [[nowhere]].\n');
  const why = vault.problems().map((p) => p.why);
  assert.ok(why.some((w) => /\[\[nowhere\]\] links to nothing/.test(w)));
  assert.ok(why.some((w) => /index does not list/.test(w)));
  fs.rmSync(path.join(tmp, 'team/knowledge/domain/vat.md'));
  vault.index();
  assert.deepEqual(vault.problems(), []);
});

test('a lesson leaves the queue only with the commit that changed its step', async () => {
  const vault = await lib('vault');
  const l = vault.learn('the reviewer missed lost focus while typing', { evidence: 'owner on R-1' });
  put('team/tools/focus.mjs', 'export const x = 1;\n');
  git('add', 'team/tools/focus.mjs');
  git('-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-qm', 'check focus');
  const sha = git('rev-parse', 'HEAD');
  assert.throws(() => vault.absorb(l.id, { step: 'app/core/x.mjs', commit: sha }), /a lesson without a changed step is a note/);
  vault.absorb(l.id, { step: 'team/tools/focus.mjs', commit: sha });
  assert.equal(vault.stats().absorbed, 1);
});

test('example code may leave with its test; a test alone may not', async () => {
  const floor = await lib('floor');
  put('repos/app/app/core/greeting.mjs', 'export const g = 1;\n');
  put('repos/app/app/core/greeting.test.mjs', "test('g', () => { assert.equal(g, 1); });\n");
  gitApp('add', '-A');
  gitApp('-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-qm', 'example');
  const base = { app: gitApp('rev-parse', 'HEAD') };
  fs.rmSync(path.join(tmp, 'repos/app/app/core/greeting.test.mjs'));
  assert.equal(floor.scan(base).ok, false);
  fs.rmSync(path.join(tmp, 'repos/app/app/core/greeting.mjs'));
  assert.deepEqual(floor.scan(base).findings.filter((x) => /deleted/.test(x.why)), []);
  gitApp('checkout', '--', '.');
});

test('the commit door refuses secrets', async () => {
  const commits = await lib('commit');
  put('deploy/id_rsa', 'KEY\n');
  assert.throws(() => commits.commit('add config'), /look like secrets/);
  fs.rmSync(path.join(tmp, 'deploy'), { recursive: true });
  put('repos/app/deploy/credentials.json', 'KEY\n');
  assert.throws(() => commits.commit('add key', { repo: 'app' }), /look like secrets/);
  fs.rmSync(path.join(tmp, 'repos/app/deploy'), { recursive: true });
});

test('browse steps parse as a user would write them', async () => {
  const { parseStep, STEPS } = await lib('browse');
  assert.deepEqual(parseStep('type #client Công ty ABC'), ['type', '#client', 'Công ty ABC']);
  assert.deepEqual(parseStep('click button.add'), ['click', 'button.add']);
  assert.deepEqual(parseStep('reload'), ['reload', '']);
  assert.ok(Object.keys(STEPS).some((k) => k.startsWith('pdf')));
});

// I-20261220-61: --out /abs/path saved under the project folder plus the path without its leading slash.
test('browse --out: an absolute path is that path; a relative one is under the project', async () => {
  const { outDir } = await lib('browse');
  const abs = path.join(os.tmpdir(), 'kit-shots', 'r5');
  assert.equal(outDir(abs), abs);
  assert.equal(outDir('evidence/B-1'), path.join(tmp, 'evidence/B-1'));
  assert.equal(outDir(''), '');
});

// RC1 2.9.5 soak: on a busy machine Chrome took longer than the 10 s browse waited, and kit check went red for no
// code reason. A stand-in for the Chrome binary: it opens its debugging port after `delay` ms (never, when -1) and
// answers the DevTools protocol just enough for an `eval` step (a bare WebSocket over node:http). It exits when its
// client disconnects, as a Chrome closed by its last client would, so no call meets a previous call's Chrome.
// `mode`: 'mute' opens the page and then never answers a step (an eval); 'deaf' never completes the socket's handshake.
const fakeChrome = (name, delay, mode = '') => {
  const p = path.join(tmp, `${name}.cjs`);
  fs.writeFileSync(p, `#!${process.execPath}
const http = require('http');
const crypto = require('crypto');
const port = Number((process.argv.find((a) => a.startsWith('--remote-debugging-port=')) || '').split('=')[1]);
const delay = ${delay};
const mode = ${JSON.stringify(mode)};
if (delay < 0) setInterval(() => {}, 1000);
else setTimeout(() => {
  const s = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify([{ type: 'page', webSocketDebuggerUrl: 'ws://127.0.0.1:' + port + '/page' }])); });
  s.on('upgrade', (q, sock) => {
    sock.on('close', () => process.exit(0));
    if (mode === 'deaf') return;
    const accept = crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\\r\\nUpgrade: websocket\\r\\nConnection: Upgrade\\r\\nSec-WebSocket-Accept: ' + accept + '\\r\\n\\r\\n');
    sock.on('error', () => {});
    let buf = Buffer.alloc(0);
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 2) return;
        const op = buf[0] & 15;
        let len = buf[1] & 127;
        let at = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
        if (buf.length < at + 4 + len) return;
        const mask = buf.subarray(at, at + 4);
        const body = Buffer.from(buf.subarray(at + 4, at + 4 + len)).map((b, i) => b ^ mask[i % 4]);
        buf = buf.subarray(at + 4 + len);
        if (op === 8) return sock.end();
        if (op !== 1) continue;
        const m = JSON.parse(body.toString());
        if (mode === 'mute' && m.method === 'Runtime.evaluate') continue;
        const out = Buffer.from(JSON.stringify({ id: m.id, result: m.method === 'Runtime.evaluate' ? { result: { value: 2 } } : {} }));
        sock.write(Buffer.concat([Buffer.from(out.length < 126 ? [0x81, out.length] : [0x81, 126, out.length >> 8, out.length & 255]), out]));
      }
    });
  });
  s.listen(port, '127.0.0.1');
}, delay);
`, { mode: 0o755 });
  return p;
};
// the ceilings are 60 s to start and 30 s a step; only under the test runner KIT_CHROME_WAIT_S and KIT_CHROME_STEP_S
// scale them down, so the suite does not wait a minute. The spawn's own limit means no browse can hang the suite.
const browseWith = (chromeBin, waitS, ...steps) => spawnSync(process.execPath, [path.join(SEED, '.kit', 'cli.mjs'), 'browse', ...steps], { cwd: tmp, encoding: 'utf8', timeout: 60000, env: { ...process.env, KIT_ROOT: tmp, KIT_CHROME: chromeBin, KIT_CHROME_WAIT_S: String(waitS), KIT_CHROME_STEP_S: '2' } });

// I-20261220-78: once Chrome had started, a step had no limit, so a stuck browser hung kit check and the judge
test('a Chrome that stops answering: a named state at the step limit, the browser and not the code, no retry', () => {
  for (const [mode, step] of [['mute', 'eval 1\\+1'], ['deaf', 'connecting']]) {
    const t0 = Date.now();
    const r = browseWith(fakeChrome(`${mode}-chrome`, 0, mode), 4, 'eval 1+1');
    assert.equal(r.signal, null, `${mode}: browse ended on its own, not at the spawn's limit`);
    assert.notEqual(r.status, 0, `${mode}: ${r.stdout}${r.stderr}`);
    assert.match(r.stdout + r.stderr, new RegExp(`Chrome stopped answering after 2 s \\(${step}\\): the machine is busy, or Chrome is stuck`), `${mode}: ${r.stdout}${r.stderr}`);
    assert.ok(Date.now() - t0 < 15000, `${mode}: it gave up at the step limit`);
  }
});

test('kit replay reports a Chrome that stopped answering as its own finding, a failure that is not the code', async () => {
  const { render, browserFinding } = await lib('replay');
  const why = 'Chrome stopped answering after 30 s (goto http://localhost:4200): the machine is busy, or Chrome is stuck';
  assert.equal(browserFinding(Object.assign(new Error(why), { browserStuck: true })), why, 'a browser finding, as a Chrome that did not start is');
  assert.equal(browserFinding(new Error('nothing matches #total')), '', 'a step that failed in the app is not one');
  assert.equal(render({ ok: false, browser: why, results: [] }), `FAIL browser: ${why}. Not a failure of the app or a journey: nothing was played.`);
});

test('a slow Chrome: browse waits for it, says so once while waiting, and reports how long it took', () => {
  const r = browseWith(fakeChrome('slow-chrome', 1500), 4, 'eval 1+1');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /eval 1\+1\n= 2/, 'the steps ran once Chrome was up');
  assert.equal(r.stderr.match(/waiting for Chrome to start…/g)?.length, 1, r.stderr);
  assert.match(r.stdout, /^Chrome started in \d+(\.\d)? s$/m, r.stdout);
});

test('a Chrome that never opens its port: a named state, the browser and not the code, at the ceiling given', () => {
  const t0 = Date.now();
  const r = browseWith(fakeChrome('dead-chrome', -1), 1, 'eval 1+1');
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /Chrome did not start in 1 s: the machine is busy, or Chrome is missing or broken/, r.stdout + r.stderr);
  assert.ok(Date.now() - t0 < 8000, 'it gave up at the ceiling, not at a fixed 10 s');
});

// I-20261220-76: browse is not a temp leak: every call reuses the project's one profile folder, and adds nothing to TMPDIR
test('two browse calls reuse one profile folder in the project and leave nothing in TMPDIR', () => {
  const empty = tempDir('kit-browse-tmp-');
  const chromeBin = fakeChrome('reuse-chrome', 0);
  // the fake exits when browse disconnects, browse takes a free port, a step waits 2 s at most, and the spawn 60 s
  const call = () => spawnSync(process.execPath, [path.join(SEED, '.kit', 'cli.mjs'), 'browse', 'eval 1+1'], { cwd: tmp, encoding: 'utf8', timeout: 60000, env: { ...process.env, KIT_ROOT: tmp, KIT_CHROME: chromeBin, KIT_CHROME_WAIT_S: '4', KIT_CHROME_STEP_S: '2', TMPDIR: empty } });
  const state = path.join(tmp, '.kit/state');
  for (const n of [1, 2]) {
    const r = call();
    assert.equal(r.signal, null, `call ${n} ended on its own`);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(fs.existsSync(path.join(state, 'browser')), `call ${n}: the profile is kept`);
    assert.deepEqual(fs.readdirSync(state).filter((f) => /browser/.test(f)), ['browser'], `call ${n}: one profile folder`);
  }
  assert.deepEqual(fs.readdirSync(empty), [], 'nothing in TMPDIR');
});

test('kit replay reports a browser that did not start as its own finding, a failure that is not the code', async () => {
  const { render } = await lib('replay');
  const text = render({ ok: false, browser: 'Chrome did not start in 60 s: the machine is busy, or Chrome is missing or broken', results: [] });
  assert.equal(text, 'FAIL browser: Chrome did not start in 60 s: the machine is busy, or Chrome is missing or broken. Not a failure of the app or a journey: nothing was played.');
});

test('the guard hook audits every call and refuses writes into kit state, failing closed', () => {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const run = (input, env = {}) => spawnSync('node', [hook], { input, encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp, KIT_RUN: '', ...env } });
  const call = (tool_name, tool_input) => JSON.stringify({ tool_name, tool_input });
  assert.equal(run(call('Write', { file_path: 'team/ledger/cost.jsonl' })).status, 2);
  assert.equal(run(call('Bash', { command: 'printf x >> team/bets/bets.jsonl' })).status, 2);
  assert.equal(run(call('Edit', { file_path: 'repos/app/app/core/a.mjs' })).status, 0);
  assert.equal(run(call('Write', { file_path: 'team/repos.json' })).status, 2);
  assert.equal(run(call('Edit', { file_path: 'seed/.kit/lib/x.mjs' })).status, 0, 'a kit developed in a subfolder is not the running kit');
  assert.equal(run(call('Bash', { command: './kit repo link web /tmp/web' }), { KIT_RUN: '1' }).status, 2);
  assert.equal(run(call('Edit', { file_path: 'product/vision.md' })).status, 0, 'the owner, in an open session, is asked by the harness');
  assert.equal(run(call('Edit', { file_path: 'product/vision.md' }), { KIT_RUN: '1' }).status, 2, 'an unattended cycle never edits it');
  assert.equal(run(call('Bash', { command: './kit outbox approve R-1' }), { KIT_RUN: '1' }).status, 2);
  assert.equal(run(call('Bash', { command: 'KIT_TRANSCRIPTS=/tmp/fake ./kit outbox approve R-1 --via-chat --quote yes --relay ask' })).status, 2, 'the owner\'s chats cannot be swapped for fake ones');
  assert.equal(run(call('Bash', { command: 'echo {} >> ~/.claude/projects/x/s.jsonl' })).status, 2, 'or written into');
  assert.equal(run('not json').status, 2);
  const log = fs.readFileSync(path.join(tmp, 'team/ledger/tools.jsonl'), 'utf8').trim().split('\n');
  assert.ok(log.length >= 7 && log.some((l) => JSON.parse(l).refused));
});

test('an in-session judge verdict binds to its run, once, and says how it came', async () => {
  const bets = await lib('bets');
  const judge = await lib('judge');
  const b = bets.create('Session judged', { problem: 'p', size: 'S' });
  for (const [k, v] of [['stage', 'building']]) fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: b.id, [k]: v })}\n`);
  const s = await judge.start(b.id, { kind: 'code' });
  assert.match(s.prompt, new RegExp(`--run ${s.token}`));
  assert.throws(() => judge.record(b.id, { kind: 'product', verdict: 'pass', notes: 'n', run: s.token }), /was not started for product/);
  judge.record(b.id, { kind: 'code', verdict: 'pass', notes: 'read the diff', run: s.token });
  assert.throws(() => judge.record(b.id, { kind: 'code', verdict: 'pass', notes: 'again', run: s.token }), /already has its verdict/);
  // a round cut off an hour ago on this build resumes; a round whose build changed under it is void
  const vl = path.join(tmp, 'team/ledger/verdicts.jsonl');
  fs.appendFileSync(vl, `${JSON.stringify({ type: 'start', ts: new Date(Date.now() - 3600000).toISOString(), token: 'cutoff', bet: b.id, kind: 'code', head: judge.codeState() })}\n`);
  const again = await judge.start(b.id, { kind: 'code' });
  assert.equal(again.token, 'cutoff');
  assert.match(again.prompt, /^RESUMING an interrupted round/);
  assert.notEqual((await judge.start(b.id, { kind: 'code', fresh: true })).token, 'cutoff');
  fs.appendFileSync(vl, `${JSON.stringify({ type: 'start', ts: new Date().toISOString(), token: 'moved', bet: b.id, kind: 'code', head: 'an older build' })}\n`);
  assert.throws(() => judge.record(b.id, { kind: 'code', verdict: 'pass', notes: 'n', run: 'moved' }), /the build changed during run moved/);
  assert.equal(judge.latest(b.id, 'code').verdict, 'pass');
});

test('the agenda stops the loop on an uncommitted owner file', async () => {
  const agenda = await lib('agenda');
  fs.appendFileSync(path.join(tmp, 'team/config.json'), ' ');
  assert.equal(agenda.build().rows[0].kind, 'protected');
  git('checkout', '--', 'team/config.json');
  assert.notEqual(agenda.build().rows[0]?.kind, 'protected');
});

test('an idea that becomes a bet leaves the inbox; the team commit carries the kit record', async () => {
  const inbox = await lib('inbox');
  const bets = await lib('bets');
  const commits = await lib('commit');
  const i = inbox.add('a pipe puzzle', { kind: 'idea' });
  const b = bets.create('Pipe puzzle', { problem: 'p (owner)', from: i.id });
  assert.equal(inbox.all().find((r) => r.id === i.id).status, 'done');
  assert.throws(() => bets.create('x', { problem: 'p', from: 'I-19990101-01' }), /no such inbox item/);
  assert.deepEqual(commits.dirty().filter((l) => /team\/(bets|ledger)\//.test(l)), [], 'the kit record is not uncommitted work');
  put('team/tools/focus.test.mjs', "test('focus', () => {});\n");
  const done = commits.commit(`${b.id}: record`);
  assert.ok(done.some((r) => r.repo === '.'));
  assert.equal(git('status', '--porcelain', '--', 'team/bets', 'team/ledger'), '');
});

test("the owner's keys reach a tool, never an agent", async () => {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const run = (tool_name, tool_input) => spawnSync('node', [hook], { input: JSON.stringify({ tool_name, tool_input }), encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp } }).status;
  assert.equal(run('Read', { file_path: path.join(tmp, '.env') }), 2);
  assert.equal(run('Write', { file_path: '.env' }), 2);
  assert.equal(run('Bash', { command: 'cat .env | head' }), 2);
  assert.equal(run('Bash', { command: 'grep KEY ./.env.local' }), 2);
  assert.equal(run('Read', { file_path: 'product/vision.md' }), 0);
  assert.equal(run('Bash', { command: './kit loop log --note "stopped: owner edits to .env rules and team/ledger/ > x"' }), 0, 'a note is data');
  assert.equal(run('Bash', { command: './kit check && echo x > team/ledger/cost.jsonl' }), 2, 'the shell around ./kit is still checked');
  assert.equal(run('Bash', { command: 'cat .env; ./kit loop log --note "hi"' }), 2);
  assert.equal(run('Bash', { command: './kit tool topview --prompt "a pipe tile"' }), 0);
  put('.env', 'SECRET_TOKEN="s3cr3t"\n# a comment\n');
  put('team/tools/peek.mjs', "// prints whether the key arrived\nprocess.stdout.write(process.env.SECRET_TOKEN === 's3cr3t' ? 'yes' : 'no');\n");
  const cfgPath = path.join(tmp, 'team/config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  fs.writeFileSync(cfgPath, JSON.stringify({ ...cfg, tools: { peek: { env: ['SECRET_TOKEN'] } } }));
  const out = spawnSync('node', [path.join(SEED, '.kit', 'cli.mjs'), 'tool', 'peek'], { cwd: tmp, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp, SECRET_TOKEN: '' } });
  assert.equal(out.stdout, 'yes');
  fs.writeFileSync(cfgPath, JSON.stringify(cfg));
  fs.rmSync(path.join(tmp, 'team/tools/peek.mjs'));
});

test('a paid tool gets only the keys the owner granted, and stops at its cap', async () => {
  const cfgPath = path.join(tmp, 'team/config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  put('.env', 'PAID_KEY=k1\nOTHER_KEY=k2\n');
  put('team/tools/paid.mjs', "// spends a dollar\nimport { execFileSync } from 'node:child_process';\nprocess.stdout.write(`${process.env.PAID_KEY || '-'} ${process.env.OTHER_KEY || '-'} ${process.env.KIT_TOOL_LEFT_USD || '-'}`);\nexecFileSync(process.execPath, [process.env.KIT_CLI, 'cost', 'log', '--usd', '1', '--model', 'paid/x'], { timeout: 120000 });\n");
  const cli = path.join(SEED, '.kit', 'cli.mjs');
  const run = () => spawnSync('node', [cli, 'tool', 'paid'], { cwd: tmp, encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp, KIT_CLI: cli } });
  assert.equal(run().stdout, '- - -', 'no grant, no keys');
  fs.writeFileSync(cfgPath, JSON.stringify({ ...cfg, tools: { paid: { env: ['PAID_KEY'], capUsd: 2 } } }));
  assert.equal(run().stdout, 'k1 - 1', 'only the granted key; $1 left after the first run');
  const third = run();
  assert.equal(third.status, 2, 'the cap is spent');
  assert.match(third.stderr, /cap/);
  fs.writeFileSync(cfgPath, JSON.stringify(cfg));
  fs.rmSync(path.join(tmp, 'team/tools/paid.mjs'));
});

test('an open session is priced from its transcript, once, and headless runs are not counted again', async () => {
  const sessions = await lib('sessions');
  const ledger = await lib('ledger');
  const dir = tempDir('kit-tx-');
  process.env.KIT_TRANSCRIPTS = dir;
  const msg = (id, usage) => JSON.stringify({ type: 'assistant', message: { id, model: 'claude-opus-5-5', usage } });
  // the same message streamed twice: counted once, at its last usage
  fs.writeFileSync(path.join(dir, 'S1.jsonl'), [msg('m1', { input_tokens: 1, output_tokens: 1 }), msg('m1', { input_tokens: 1000000, output_tokens: 0 }), msg('m2', { output_tokens: 100000, cache_read_input_tokens: 1000000 })].join('\n'));
  fs.mkdirSync(path.join(dir, 'S1', 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'S1', 'subagents', 'a.jsonl'), msg('m3', { input_tokens: 0, cache_creation_input_tokens: 1000000, cache_creation: { ephemeral_1h_input_tokens: 1000000, ephemeral_5m_input_tokens: 0 } }));
  fs.writeFileSync(path.join(dir, 'H1.jsonl'), msg('m9', { input_tokens: 1000000 }));
  const tl = path.join(tmp, 'team/ledger/tools.jsonl');
  fs.appendFileSync(tl, `${JSON.stringify({ session: 'S1', run: 'session', tool: 'Bash' })}\n${JSON.stringify({ session: 'H1', run: 'cycle', tool: 'Bash' })}\n`);
  const before = ledger.costRows().length;
  const rows = sessions.sync();
  // 1M input $4 + 100k output $2 + 1M cache read $0.2 + 1M 1h cache write $8
  assert.equal(rows.length, 1);
  assert.equal(rows[0].session, 'S1');
  assert.equal(rows[0].usd, 14.2);
  assert.deepEqual(sessions.sync(), [], 'nothing new, nothing logged');
  assert.equal(rows[0].stage, 'loop', 'a session with no role is the loop\'s');
  put('.kit/state/roles.json', JSON.stringify({ S1: 'play' }));
  fs.appendFileSync(path.join(dir, 'S1.jsonl'), `\n${msg('m4', { output_tokens: 50000 })}`);
  const grew = sessions.sync()[0];
  assert.equal(grew.usd, 1, 'only the growth');
  assert.equal(grew.role, 'play', 'tagged with the session\'s role');
  fs.rmSync(path.join(tmp, '.kit/state/roles.json'));
  assert.equal(ledger.costRows().length, before + 2);
  delete process.env.KIT_TRANSCRIPTS;
});

test('kit wait returns when the owner writes, and not before', async () => {
  const { wait } = await lib('wait');
  const inbox = await lib('inbox');
  const idle = await wait({ maxSeconds: 0.2, everyMs: 50 });
  assert.equal(idle, null);
  const w = wait({ maxSeconds: 5, everyMs: 50 });
  setTimeout(() => inbox.add('make it warmer', { kind: 'feedback' }), 120);
  assert.deepEqual(await w, ['team/bets/inbox.jsonl']);
});

test('the play loop scores every dimension; a pass below the bar is refused; three flat rounds are stuck', async () => {
  const bets = await lib('bets');
  const judge = await lib('judge');
  const agenda = await lib('agenda');
  const b = bets.create('Played', { problem: 'p', size: 'S' });
  fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: b.id, stage: 'building' })}\n`);
  const play = async (verdict, scores) => judge.record(b.id, { kind: 'product', verdict, notes: 'played it', scores, run: (await judge.start(b.id, { kind: 'product' })).token });
  const all = (n, low = {}) => ['task', 'feel', 'look', 'clarity', 'delight', 'robustness'].map((d) => `${d}=${low[d] ?? n}`).join(',');
  assert.match((await judge.start(b.id, { kind: 'product' })).prompt, /--scores "task=N,feel=N/);
  await assert.rejects(play('pass', 'task=9'), /scores every dimension/);
  await assert.rejects(play('pass', all(9, { feel: 6 })), /below the bar \(8\): feel 6/);
  await play('fail', all(9, { feel: 6 }));
  assert.match(agenda.build().rows.find((r) => r.kind === 'quality').what, /plays below the bar: feel 6/);
  await play('fail', all(9, { look: 5 }));
  await play('fail', all(9, { feel: 6 }));
  const r = judge.rounds(b.id);
  assert.equal(r.rounds.length, 3);
  assert.equal(r.stuck, true);
  assert.match(agenda.build().rows.find((x) => x.kind === 'quality').what, /stuck/);
  await play('pass', all(9));
  assert.equal(judge.rounds(b.id).stuck, false);
  fs.appendFileSync(path.join(tmp, 'team/bets/bets.jsonl'), `${JSON.stringify({ id: b.id, stage: 'graded' })}\n`);
});

test('each product writes its own quality gate; the player scores its dimensions; dropping one is caught', async () => {
  const quality = await lib('quality');
  const judge = await lib('judge');
  const floor = await lib('floor');
  const qp = path.join(tmp, 'product/quality.md');
  const had = fs.existsSync(qp) ? fs.readFileSync(qp, 'utf8') : null;
  put('product/quality.md', fs.readFileSync(path.join(SEED, 'product/quality.md'), 'utf8'));
  assert.match(quality.problem(), /still the template/);
  const app = (dims) => `# Quality: Ledger\n\n## The hardest user\n\nAn accountant who closes the month in a spreadsheet.\n\n## Method\n\nImport 5,000 real rows, close a month twice.\n\n## Dimensions\n\n| Dimension | 10 looks like | How the player tests it |\n|---|---|---|\n${dims.map((d) => `| ${d} | best in class | try it |`).join('\n')}\n`;
  put('product/quality.md', app(['Speed with real data', 'trust', 'task', 'clarity']));
  assert.equal(quality.problem(), '');
  assert.deepEqual(Object.keys(quality.load().dims), ['speed-with-real-data', 'trust', 'task', 'clarity']);
  assert.throws(() => judge.parseScores('task=9'), /missing speed-with-real-data, trust, clarity/);
  assert.match(judge.productPrompt({ id: 'B-1', title: 't', journey: 'x' }, (await lib('store')).config()), /An accountant[\s\S]*speed-with-real-data: 10 = best in class; test: try it/);
  git('add', 'product/quality.md');
  git('commit', '-qm', 'gate');
  put('product/quality.md', app(['Speed with real data', 'task', 'clarity', 'look']));
  assert.ok(floor.scan('HEAD').findings.some((x) => /quality gate got softer: dropped trust/.test(x.why)));
  if (had == null) fs.rmSync(qp);
  else put('product/quality.md', had);
  git('add', '-A', 'product');
  git('commit', '-qm', 'restore');
});

test('under /lead the play session is a player: it cannot read the code, the design or git; each loop sees its own rows', async () => {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const call = (session, tool_name, tool_input) => spawnSync('node', [hook], { input: JSON.stringify({ session_id: session, tool_name, tool_input }), encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp } }).status;
  assert.equal(call('P', 'Read', { file_path: path.join(tmp, 'repos/app/app/README.md') }), 0, 'no role yet');
  assert.equal(call('P', 'Bash', { command: './kit role play' }), 0);
  assert.equal(call('P', 'Read', { file_path: path.join(tmp, 'repos/app/app/README.md') }), 2);
  assert.equal(call('P', 'Read', { file_path: 'team/design/B-1.md' }), 2);
  assert.equal(call('P', 'Grep', { pattern: 'x', path: 'repos' }), 2);
  assert.equal(call('P', 'Bash', { command: 'git -C repos/app log' }), 2);
  assert.equal(call('P', 'Bash', { command: 'cat repos/app/app/main.mjs' }), 2);
  assert.equal(call('P', 'Write', { file_path: 'repos/app/x.mjs' }), 2);
  assert.equal(call('P', 'Write', { file_path: 'team/judge/B-1/notes.md' }), 0, 'evidence is its to write');
  assert.equal(call('P', 'Read', { file_path: 'product/quality.md' }), 0);
  assert.equal(call('P', 'Bash', { command: './kit judge start B-1 --kind product --note "repos/ are closed"' }), 0);
  assert.equal(call('M', 'Read', { file_path: path.join(tmp, 'repos/app/app/README.md') }), 0, 'another session is not the player');

  const inbox = await lib('inbox');
  const agenda = await lib('agenda');
  const ledger = await lib('ledger');
  const steer = inbox.add('play it on a phone first', { kind: 'feedback', source: 'lead', for: 'play' });
  const mine = (loop) => agenda.build({ loop }).rows.map((r) => r.what);
  assert.ok(mine('play').some((w) => w.includes(steer.id)));
  assert.ok(!mine('make').some((w) => w.includes(steer.id)));
  inbox.done(steer.id, { note: 'done' });
  ledger.logCycle({ note: 'played round 1', loop: 'play' });
  assert.equal(ledger.status().find((s) => s.loop === 'play').note, 'played round 1');
  assert.throws(() => ledger.logCycle({ note: 'x', loop: 'other' }), /--loop must be/);
});

// I-74: a make, play or lead session (and its subagents, which share its id), a swarm worker and a kit run cycle never
// relay the owner's words; the owner's own session (/ask, no loop role) does
test('only the owner\'s own session relays the owner\'s words: make, play, lead, workers and cycles are refused --via-chat and --quote', () => {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const call = (session, command, env = {}) => spawnSync('node', [hook], { input: JSON.stringify({ session_id: session, tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp, KIT_RUN: '', KIT_WORKER: '', ...env } });
  const relay = [
    './kit inbox add "make the totals bigger on phones" --kind feedback --source ask --via-chat --quote "make the totals bigger on phones" --relay ask',
    './kit outbox approve R-20261220-01 --via-chat --quote "yes, go with the team pick" --relay ask',
    './kit outbox answer R-20261220-01 "A" --quote "go with A for the colours"',
  ];
  for (const role of ['make', 'play', 'lead']) {
    assert.equal(call(`S-${role}`, `./kit role ${role}`).status, 0);
    for (const cmd of relay) {
      const r = call(`S-${role}`, cmd);
      assert.equal(r.status, 2, `${role}: ${cmd}`);
      assert.match(r.stderr, /only the owner's own session \(\/ask\) can relay the owner's words/);
    }
  }
  assert.equal(call('S-ask', './kit role ask').status, 0, 'the ask skill registers its role');
  for (const env of [{ KIT_WORKER: 'w1' }, { KIT_RUN: '1' }]) assert.equal(call('S-ask', relay[0], env).status, 2, JSON.stringify(env));
  assert.equal(call('S-ask', relay[0]).status, 0, 'the owner\'s own session relays');
  assert.equal(call('S-make', './kit inbox add "the quote button is hidden" --kind bug').status, 0, 'a make session still files');
});

// the lead's call on I-74: a session that never ran ./kit role is the least trusted; ask is explicit
test('a session that never ran ./kit role is refused --via-chat and --quote; one that ran ./kit role ask relays', () => {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const call = (session, command) => spawnSync('node', [hook], { input: JSON.stringify({ session_id: session, tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp, KIT_RUN: '', KIT_WORKER: '' } });
  const cmd = './kit inbox add "make the totals bigger on phones" --kind feedback --source ask --via-chat --quote "make the totals bigger on phones" --relay ask';
  for (const c of [cmd, './kit outbox answer R-20261220-01 "A" --quote "go with A for the colours"']) {
    const r = call('S-none', c);
    assert.equal(r.status, 2, c);
    assert.match(r.stderr, /only the owner's own session \(\/ask\) can relay the owner's words: --via-chat and --quote are refused in a session that has not run \.\/kit role ask/);
  }
  const role = spawnSync('node', [path.join(SEED, '.kit', 'cli.mjs'), 'role', 'ask'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
  assert.equal(role.status, 0, role.stderr);
  assert.match(role.stdout, /^a session in this folder registered as ask: /);
  assert.equal(call('S-asks', './kit role ask').status, 0);
  assert.equal(call('S-asks', cmd).status, 0, 'a registered ask session relays');
});

// I-20261220-86: two CLI misreads from play round 7
test('-h and --help print the help', () => {
  for (const flag of ['-h', '--help']) {
    const r = spawnSync('node', [path.join(SEED, '.kit', 'cli.mjs'), flag], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
    assert.equal(r.status, 0, `${flag}: ${r.stderr}`);
    assert.match(r.stdout, /^kit: the project's autonomous team kit$/m, flag);
  }
});

test('./kit role in a folder where nothing registered a role says none is registered, not "this session is ask"', () => {
  const dir = tempDir('kit-role-');
  fs.mkdirSync(path.join(dir, 'team'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'team/config.json'), JSON.stringify({ name: 'r' }));
  const role = (...a) => spawnSync('node', [path.join(SEED, '.kit', 'cli.mjs'), 'role', ...a], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  for (const a of [[], ['ask']]) {
    const r = role(...a);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^none is registered: /, JSON.stringify(a));
    assert.doesNotMatch(r.stdout, /this session is|registered as ask:/);
  }
  // the guard records it when a Claude Code session in the folder runs ./kit role ask, before the command runs
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const g = spawnSync('node', [hook], { input: JSON.stringify({ session_id: 'S-r', tool_name: 'Bash', tool_input: { command: './kit role ask' } }), encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: dir, KIT_RUN: '', KIT_WORKER: '' } });
  assert.equal(g.status, 0, g.stderr);
  // it cannot tell which session asks: it says a session in this folder registered as ask (review 66ce96be50ff072b)
  assert.match(role('ask').stdout, /^a session in this folder registered as ask: the owner's own session; /);
});

// I-20261220-79: a raised budget in team/config.json ends a budget-caused stuck episode as the owner's word, because no
// agent can write that file: the guard refuses it in any session, and a cycle's driver has no Edit on it
test('no agent can change team/config.json: the guard refuses a write, an edit and a shell write; a cycle has no Edit on it', async () => {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const call = (tool_name, tool_input, env = {}) => spawnSync('node', [hook], { input: JSON.stringify({ session_id: 'C-1', tool_name, tool_input }), encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp, KIT_RUN: '', KIT_WORKER: '', ...env } });
  const cfg = path.join(tmp, 'team/config.json');
  for (const env of [{}, { KIT_RUN: '1' }]) {
    for (const [tool, input] of [['Write', { file_path: cfg, content: '{"budget":{"perDayUsd":500}}' }], ['Edit', { file_path: cfg, old_string: '5', new_string: '500' }], ['Bash', { command: 'echo \'{"budget":{"perDayUsd":500}}\' > team/config.json' }], ['Bash', { command: 'sed -i "" s/5/500/ team/config.json' }]]) {
      const r = call(tool, input, env);
      assert.equal(r.status, 2, `${tool} ${JSON.stringify(input)} ${JSON.stringify(env)}`);
      assert.match(r.stderr, /refused by the kit guard: .*(team\/config\.json|kit's state)/);
    }
  }
  const { config } = await lib('store');
  assert.ok(config().agent.disallowedTools.includes('Edit(/team/config.json)'), 'a kit run cycle has no Edit on the config, whatever the project adds');
});

test('a make, play or lead session cannot make itself ask, nor can a cycle; nobody edits the roles file', () => {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const call = (session, tool_name, tool_input, env = {}) => spawnSync('node', [hook], { input: JSON.stringify({ session_id: session, tool_name, tool_input }), encoding: 'utf8', timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp, KIT_RUN: '', KIT_WORKER: '', ...env } });
  for (const role of ['make', 'play', 'lead']) {
    assert.equal(call(`T-${role}`, 'Bash', { command: `./kit role ${role}` }).status, 0);
    const r = call(`T-${role}`, 'Bash', { command: './kit role ask' });
    assert.equal(r.status, 2, role);
    assert.match(r.stderr, new RegExp(`a ${role} session cannot become ask`));
  }
  assert.equal(call('T-cycle', 'Bash', { command: './kit role ask' }, { KIT_RUN: '1' }).status, 2, 'a cycle');
  assert.equal(call('T-new', 'Write', { file_path: path.join(tmp, '.kit/state/roles.json'), content: '{}' }).status, 2);
  assert.equal(call('T-new', 'Bash', { command: 'echo {} > .kit/state/roles.json' }).status, 2);
});

test('the lead designs the operating model and the specialists', async () => {
  const operating = await lib('operating');
  const grow = await lib('grow');
  const op = path.join(tmp, 'team/operating-model.md');
  assert.match(operating.problem(), /is missing/);
  put('team/operating-model.md', fs.readFileSync(path.join(SEED, '.kit/templates/operating-model.md'), 'utf8'));
  assert.match(operating.problem(), /still the template/);
  put('team/operating-model.md', `# How we work on Ledger\n\n${['The project', 'The team', 'Sessions', 'The workflow', 'What we ask the owner', 'How we change this'].map((s) => `## ${s}\n\nwritten for this project\n`).join('\n')}`);
  assert.equal(operating.problem(), '');
  assert.throws(() => grow.newAgent('researcher', { description: 'finds things' }), /Use when/);
  const p = grow.newAgent('researcher', { description: 'Use when a ticket needs evidence from users and the market', tools: 'Read, WebSearch, WebFetch' });
  assert.match(fs.readFileSync(p, 'utf8'), /^name: researcher\ndescription: Use when a ticket needs evidence[^\n]*\ntools: Read, WebSearch, WebFetch/m);
  assert.deepEqual(grow.agents(), ['researcher']);
  assert.throws(() => grow.newAgent('researcher', { description: 'Use when x' }), /exists/);
  fs.rmSync(op);
  fs.rmSync(path.join(tmp, '.claude/agents'), { recursive: true });
});
