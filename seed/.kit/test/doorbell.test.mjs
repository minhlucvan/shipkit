// The doorbell (B-20261220-05): one desktop notification per new thing that waits for the owner.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tempDir } from './tmp.mjs';

const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url));

let tmp;
const put = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
  fs.writeFileSync(path.join(tmp, p), s);
};
const item = (id, kind, title, extra = {}) => ({ id, kind, title, status: 'open', ...extra });
const log = (p, rec) => {
  fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
  fs.appendFileSync(path.join(tmp, p), `${JSON.stringify(rec)}\n`);
};
/** A judged bet, with the judge's confirmed product pass or without one. */
const judged = (bet, { pass }) => {
  log('team/bets/bets.jsonl', { id: bet, title: bet, stage: 'judged' });
  if (!pass) return;
  log('team/ledger/verdicts.jsonl', { type: 'verdict', bet, kind: 'product', verdict: 'pass', notes: 'played it', token: `t-${bet}` });
  log('team/ledger/verdicts.jsonl', { type: 'confirm', token: `t-${bet}`, bet, kind: 'product' });
};

/** The day every test here books to, and every kit subprocess sees (it inherits the env): the budget tests add up
 * spend across tests, and a real midnight between two of them emptied "today" and started a real cycle. */
const DAY = '2001-02-03';

before(() => {
  tmp = tempDir('kit-bell-');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 5 } }));
  process.env.KIT_ROOT = tmp;
  process.env.KIT_TODAY = DAY;
});

test('one new release item: "Ready to try: <title>. The judge played it first." and its click opens that tile', async () => {
  const bell = await import('../lib/doorbell.mjs');
  judged('B-19991231-01', { pass: true });
  const r = item('R-19991231-01', 'release', 'Split a bill', { bet: 'B-19991231-01' });
  const got = bell.ring({ items: [{ ...r, played: true }], rung: [] });
  assert.equal(got.say, 'Ready to try: Split a bill. The judge played it first.');
  assert.equal(got.land, '#R-19991231-01');
  assert.deepEqual(got.keys, ['R-19991231-01']);
  const lines = bell.bell({ items: [r], dir: '.kit/state/portal' });
  assert.equal(lines[0], got.say);
  const door = path.join(tmp, '.kit/state/portal/bell-R-19991231-01.html');
  assert.equal(lines[1], `open ${door}  (lands on #R-19991231-01)`);
  assert.match(fs.readFileSync(door, 'utf8'), /url=index\.html#R-19991231-01"/);
  assert.deepEqual(bell.bell({ items: [r], dir: '.kit/state/portal' }), [], 'never twice for the same thing');
});

test('the release gate is a leaf that outbox and judge share: no new import cycle; cli.mjs stays at its debt baseline', async () => {
  const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.deepEqual([...src('lib/release-gate.mjs').matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1]), ['store.mjs']);
  assert.doesNotMatch(src('lib/outbox.mjs'), /from '\.\/judge\.mjs'/);
  assert.match(src('lib/outbox.mjs'), /from '\.\/release-gate\.mjs'/);
  assert.match(src('lib/judge.mjs'), /from '\.\/release-gate\.mjs'/);
  assert.ok(src('cli.mjs').split('\n').length - 1 <= 525, 'cli.mjs over its 525-line baseline (team/ledger/debt.json)');
});

test('"The judge played it first" only when a product pass is recorded; otherwise "Reviewed and checked"', async () => {
  const bell = await import('../lib/doorbell.mjs');
  judged('B-19991231-02', { pass: false });
  const lines = bell.bell({ items: [item('R-19991231-02', 'release', 'Fix a typo', { bet: 'B-19991231-02' })], dir: '.kit/state/portal' });
  assert.equal(lines[0], 'Ready to try: Fix a typo. Reviewed and checked.');
  assert.equal(bell.ring({ items: [item('R-X', 'release', 'Fix a typo', { played: false })] }).say, 'Ready to try: Fix a typo. Reviewed and checked.');
});

test('each ring has its own door: ringing A then B, A still lands on A', async () => {
  const bell = await import('../lib/doorbell.mjs');
  bell.bell({ items: [item('R-A', 'release', 'A')], dir: '.kit/state/portal' });
  bell.bell({ items: [item('R-B', 'release', 'B')], dir: '.kit/state/portal' });
  const door = (a) => fs.readFileSync(path.join(tmp, `.kit/state/portal/bell-${a}.html`), 'utf8');
  assert.match(door('R-A'), /url=index\.html#R-A"/);
  assert.match(door('R-B'), /url=index\.html#R-B"/);
});

test('a deep project path is never cut: only the spoken text is', async () => {
  const { script } = await import('../lib/doorbell.mjs');
  const door = `/Users/someone/${'deep/'.repeat(60)}.kit/state/portal/bell-R-1.html`;
  const s = script({ say: 'x'.repeat(500), title: 'p', door });
  assert.ok(s.includes(`subtitle "open ${door}"`), 'the whole door path is in the notification');
  assert.ok(!s.includes('x'.repeat(221)), 'the spoken text is cut');
  assert.match(script({ say: 'say "hi"', title: 't', door: '/a' }), /display notification "say \\"hi\\"" with title "t"/);
});

test('two new items and one the owner was already told about: "2 things wait for you: ..." and the old one is not named', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const old = item('R-1', 'release', 'The old delivery');
  const fresh = [item('R-2', 'preview', 'The showroom'), item('R-3', 'spend', 'A bigger build', { recommend: 'go' })];
  const got = bell.ring({ items: [old, ...fresh], rung: ['R-1'] });
  assert.equal(got.say, '2 things wait for you: 1 to look at (The showroom), 1 to decide (A bigger build).');
  assert.ok(!got.say.includes('The old delivery'));
  assert.equal(got.land, '#turn');
  assert.deepEqual(got.keys, ['R-2', 'R-3']);
  const long = bell.ring({ items: [item('R-11', 'spend', 'A title much longer than anyone reads on a phone lock screen'), item('R-12', 'spend', 'Short')], rung: [] });
  assert.equal(long.say, '2 things wait for you: 2 to decide (A title much longer than anyone reads…, Short).', 'titles trimmed to 40');
});

test('every outbox kind has its line from the design table; only true decisions say "Your call"', async () => {
  const { ring } = await import('../lib/doorbell.mjs');
  const { KINDS } = await import('../lib/outbox.mjs');
  const one = (kind, title, recommend = '') => ring({ items: [item('R-4', kind, title, { recommend })], rung: [] }).say;
  const lines = {
    release: [['Split a bill'], 'Ready to try: Split a bill. Reviewed and checked.'],
    preview: [['The showroom'], 'Screens to look at before they are built: The showroom. Yes, or what to change.'],
    direction: [['Connect a phone channel to the doorbell?', 'not yet'], 'Your call: Connect a phone channel to the doorbell? The team recommends: not yet.'],
    spend: [['A $40 build', 'go'], 'Your call: A $40 build. The team recommends: go.'],
    external: [['Publish to npm'], 'Your call: Publish to npm.'],
    kickoff: [['Milestone 1', 'option B'], "The team's proposal to look at: Milestone 1. Go with it, or what to change. The team recommends: option B."],
    discovery: [['Offline mode', 'yes'], 'Research to look at: Offline mode. Explore it, or not. The team recommends: yes.'],
    concepts: [['Three showrooms', 'B'], 'Directions to look at side by side: Three showrooms. Pick one, or a mix. The team recommends: B.'],
    opportunities: [['Ideas for March', 'the first'], 'Ideas the team found, to look at: Ideas for March. Pick which to explore. The team recommends: the first.'],
  };
  assert.deepEqual(Object.keys(lines).sort(), [...KINDS].sort(), 'a line for every outbox kind');
  for (const [k, [args, said]] of Object.entries(lines)) assert.equal(one(k, ...args), said, k);
  assert.equal(one('legacy', 'An old request'), 'Waiting for you: An old request.', 'an unknown kind never claims a decision');
  const several = ring({ items: [item('R-8', 'concepts', 'c', { recommend: 'a' }), item('R-9', 'kickoff', 'k'), item('R-10', 'spend', 's')], rung: [] });
  assert.equal(several.say, '3 things wait for you: 2 to look at (c, k), 1 to decide (s).');
});

test('a bet held back by the judge, and nothing new in the outbox: no notification', async () => {
  const bell = await import('../lib/doorbell.mjs');
  assert.equal(bell.ring({ items: [], rung: [] }), null);
  assert.equal(bell.ring({ items: [item('R-1', 'release', 'Told already')], rung: ['R-1'] }), null);
  assert.equal(bell.ring({ items: [{ ...item('R-7', 'release', 'Decided'), status: 'approved' }], rung: [] }), null, 'only open requests need the owner');
  assert.deepEqual(bell.bell({ items: [], dir: '.kit/state/portal' }), []);
});

test('two filings, then a loop log: one ring naming 2; the filings alone ring nothing', async () => {
  const packs = await import('../lib/packs.mjs');
  const outbox = await import('../lib/outbox.mjs');
  const ledger = await import('../lib/ledger.mjs');
  const a = outbox.add('Name of the app', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  assert.deepEqual(packs.refresh(), [], 'a filing waits for the cycle to end');
  const b = outbox.add('Pay for a domain', { kind: 'external', detail: 'd' });
  assert.deepEqual(packs.refresh(), []);
  ledger.logCycle({ note: 'filed two' });
  const told = packs.refresh();
  assert.equal(told[0], '2 things wait for you: 2 to decide (Name of the app, Pay for a domain).');
  assert.match(told[1], /bell-turn\.html  \(lands on #turn\)$/);
  assert.match(fs.readFileSync(path.join(tmp, '.kit/state/portal/bell-turn.html'), 'utf8'), /Open the portal/);
  const state = JSON.parse(fs.readFileSync(path.join(tmp, '.kit/state/notified.json'), 'utf8'));
  assert.deepEqual(state.rung.slice(-2), [a.id, b.id]);
  assert.match(state.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/, 'the time of the last ring');
  const html = fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8');
  for (const r of [a, b]) assert.match(html, new RegExp(`<div class="card ask new" id="${r.id}"><span class="pill new">new</span> `), 'what the bell named is marked at #turn');
  assert.deepEqual(packs.refresh(), [], 'one cycle end rings once');
  const c = outbox.add('Pick a colour', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  ledger.logCycle({ note: 'filed one' });
  packs.refresh();
  const after = fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8');
  assert.match(after, new RegExp(`<div class="card ask new" id="${c.id}">`));
  assert.match(after, new RegExp(`<div class="card ask" id="${a.id}">`), 'the older ones are no longer new');
  for (const r of [a, b, c]) outbox.withdraw(r.id);
});

test('a loop log with nothing filed rings nothing', async () => {
  const packs = await import('../lib/packs.mjs');
  const ledger = await import('../lib/ledger.mjs');
  ledger.logCycle({ note: 'a quiet cycle' });
  assert.deepEqual(packs.refresh(), []);
});

test('no timer and no background process: the bell rings in its caller, or not at all', async () => {
  for (const f of ['doorbell.mjs', 'packs.mjs']) {
    assert.doesNotMatch(fs.readFileSync(new URL(`../lib/${f}`, import.meta.url), 'utf8'), /\bspawn\b|setTimeout|detached|batchSeconds/, f);
  }
  const bell = await import('../lib/doorbell.mjs');
  for (const gone of ['arm', 'waiter', 'later']) assert.equal(bell[gone], undefined, gone);
  assert.doesNotMatch(fs.readFileSync(new URL('../lib/run.mjs', import.meta.url), 'utf8'), /console\./, 'run.mjs returns the lines; the command prints them');
});

test('an old notified.json, a plain list of ids, still reads', async () => {
  const bell = await import('../lib/doorbell.mjs');
  put('.kit/state/notified.json', JSON.stringify(['R-OLD']));
  assert.deepEqual(bell.bell({ items: [item('R-OLD', 'release', 'Told before the doorbell')], dir: '.kit/state/portal' }), []);
  assert.equal(bell.bell({ items: [item('R-OLD', 'release', 'Told before'), item('R-NEW', 'release', 'Split a bill', { bet: 'B-19991231-01' })], dir: '.kit/state/portal' })[0], 'Ready to try: Split a bill. The judge played it first.');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, '.kit/state/notified.json'), 'utf8')).rung, ['R-OLD', 'R-NEW']);
});

test('a protected-file stop rings at once, once per file, and the portal draws its banner', async () => {
  const packs = await import('../lib/packs.mjs');
  const { execFileSync } = await import('node:child_process');
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: tmp, stdio: 'ignore' });
  put('product/vision.md', '# Vision\n');
  git('init', '-q');
  git('add', 'team/config.json', 'product/vision.md');
  git('commit', '-q', '-m', 'owner');
  try {
    put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 5 }, edited: true }));
    const lines = packs.notify();
    assert.equal(lines[0], 'The team stopped: team/config.json has an uncommitted edit. It starts again when you commit or revert it.');
    assert.match(lines[1], /bell-banner\.html  \(lands on #banner\)$/);
    assert.match(fs.readFileSync(packs.portal(), 'utf8'), /<div class="card stop" id="banner"><b>The team has stopped:<\/b> team\/config\.json has an uncommitted edit\. It starts again when you commit or revert it\.<\/div>/);
    assert.deepEqual(packs.notify(), [], 'once');
    put('product/vision.md', '# Vision, edited\n');
    assert.equal(packs.notify()[0], 'The team stopped: product/vision.md has an uncommitted edit. It starts again when you commit or revert it.', 'a second file the same day rings');
  } finally {
    fs.rmSync(path.join(tmp, '.git'), { recursive: true, force: true });
  }
  assert.doesNotMatch(fs.readFileSync(packs.portal(), 'utf8'), /id="banner"/, 'no stop, no banner');
});

// Notifications on: lift the test switches for one call.
const loud = (fn) => {
  const saved = { NODE_TEST_CONTEXT: process.env.NODE_TEST_CONTEXT, KIT_NO_NOTIFY: process.env.KIT_NO_NOTIFY };
  delete process.env.NODE_TEST_CONTEXT;
  delete process.env.KIT_NO_NOTIFY;
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) if (v !== undefined) process.env[k] = v;
  }
};

test('with notifications on, the ring goes to the desktop notifier: the spoken line and the door in full', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const shown = [];
  const lines = loud(() => bell.bell({ items: [item('R-ON', 'preview', 'The portal')], dir: '.kit/state/portal', show: (s) => shown.push(s) }));
  assert.equal(lines[0], 'Screens to look at before they are built: The portal. Yes, or what to change.');
  assert.deepEqual(shown, [bell.script({ say: lines[0], title: path.basename(tmp), door: path.join(tmp, '.kit/state/portal/bell-R-ON.html') })]);
});

test('on Linux no desktop notification shows: the lines still come back for the caller to print', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { value: 'linux' });
  try {
    assert.equal(bell.desktopShow('display notification "x"'), false, 'no osascript off macOS');
    const lines = loud(() => bell.bell({ items: [item('R-LX', 'release', 'Split a bill', { bet: 'B-19991231-01' })], dir: '.kit/state/portal' }));
    assert.equal(lines[0], 'Ready to try: Split a bill. The judge played it first.');
    assert.match(lines[1], /bell-R-LX\.html  \(lands on #R-LX\)$/);
  } finally {
    Object.defineProperty(process, 'platform', platform);
  }
});

test('kit loop log prints "told the owner" after a ring, the line the lead passes to the phone', async () => {
  const outbox = await import('../lib/outbox.mjs');
  const { execFileSync } = await import('node:child_process');
  const r = outbox.add('Pick a font', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  const out = execFileSync(process.execPath, [CLI, 'loop', 'log', '--note', 'filed one'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
  assert.ok(out.includes(`told the owner (desktop): Your call: Pick a font. The team recommends: a. | open ${path.join(tmp, `.kit/state/portal/bell-${r.id}.html`)}  (lands on #${r.id})`), out);
  outbox.withdraw(r.id);
});

test('the portal has every anchor a door links to, and says "portal", not "showroom"', async () => {
  const packs = await import('../lib/packs.mjs');
  const outbox = await import('../lib/outbox.mjs');
  const r = outbox.add('Pick a colour', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  const html = fs.readFileSync(packs.portal(), 'utf8');
  assert.match(html, /<h2 id="turn">Waiting for you \(1\)<\/h2>/);
  assert.match(html, new RegExp(`<div class="card ask" id="${r.id}">`));
  assert.doesNotMatch(html, /id="banner"/, 'no banner while the team runs');
  for (const f of fs.readdirSync(path.join(tmp, '.kit/state/portal')).filter((x) => x.startsWith('bell-'))) {
    assert.doesNotMatch(fs.readFileSync(path.join(tmp, '.kit/state/portal', f), 'utf8'), /showroom/i, f);
  }
  outbox.withdraw(r.id);
});

test('the loop stopped on the daily budget: "The team stopped: daily budget spent ..." and its click lands on the banner', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const ledger = await import('../lib/ledger.mjs');
  ledger.logCost({ usd: 5, stage: 'loop' });
  const stopped = bell.stopState();
  assert.equal(stopped.why, 'daily budget spent: $5.00 of $5.00');
  const got = bell.ring({ items: [], stopped, rung: [] });
  assert.equal(got.say, 'The team stopped: daily budget spent: $5.00 of $5.00. It starts again tomorrow, or raise today\'s cap.');
  assert.equal(got.land, '#banner');
  const lines = bell.bell({ items: [], dir: '.kit/state/portal' });
  assert.match(lines[0], /^The team stopped: daily budget spent/);
  assert.match(fs.readFileSync(path.join(tmp, '.kit/state/portal/bell-banner.html'), 'utf8'), /url=index\.html#banner"/);
  assert.deepEqual(bell.bell({ items: [], dir: '.kit/state/portal' }), [], 'one ring per stop');
});

test('the owner raises the cap and the team stops again the same day: it rings again', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const ledger = await import('../lib/ledger.mjs');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 10 } }));
  assert.deepEqual(bell.bell({ items: [], dir: '.kit/state/portal' }), [], 'running again under the raised cap');
  ledger.logCost({ usd: 5, stage: 'loop' });
  const lines = bell.bell({ items: [], dir: '.kit/state/portal' });
  assert.match(lines[0], /^The team stopped: daily budget spent: \$10\.00 of \$10\.00\./);
  assert.match(lines[1], /bell-banner\.html  \(lands on #banner\)$/);
  assert.deepEqual(bell.bell({ items: [], dir: '.kit/state/portal' }), [], 'one ring per stop');
});

test('a budget stop in kit run rings by itself, once, and the portal shows the banner', async () => {
  const run = await import('../lib/run.mjs');
  const ledger = await import('../lib/ledger.mjs');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 15 } }));
  ledger.logCost({ usd: 5, stage: 'loop' });
  const r = await run.run();
  assert.equal(r.ran, false);
  assert.match(r.told[0], /^The team stopped: daily budget spent: \$15\.00 of \$15\.00\./);
  const html = fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8');
  assert.match(html, /<div class="card stop" id="banner"><b>The team has stopped:<\/b> daily budget spent: \$15\.00 of \$15\.00\. It starts again tomorrow, or raise today's cap \(now \$15\.00\) and the team goes on today\.<\/div>/);
  assert.doesNotMatch(html, /config\.json/, 'never send the owner to edit a file');
  assert.doesNotMatch(html, /the team is working/, 'a stopped team is not working');
  assert.match(html, /<p class="mute">Nothing waits for you\.<\/p>/);
  assert.match(html, /\.stop\{[^}]*background:light-dark\(#fdecea,#2a1214\)[^}]*color:light-dark\(#5c1010,#ffd9d6\)/, 'dark text on pale pink, pale text on dark red: readable in both schemes');
  assert.deepEqual((await run.run()).told, [], 'once');
});

test('kit run --dry-run never rings', async () => {
  const run = await import('../lib/run.mjs');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 3 } }));
  const before = fs.readFileSync(path.join(tmp, '.kit/state/notified.json'), 'utf8');
  const r = await run.run({ dryRun: true });
  assert.match(r.reason, /daily budget spent/);
  assert.equal(r.told, undefined);
  assert.equal(fs.readFileSync(path.join(tmp, '.kit/state/notified.json'), 'utf8'), before, 'nothing rung, nothing remembered');
  assert.match((await run.run()).told[0], /^The team stopped: daily budget spent: \$\d+\.\d\d of \$3\.00\./, 'the same stop rings on a real run');
});

test('a run that fails stops the loop: it rings once, shows at #banner with what to do, and the brief says stopped', async () => {
  const run = await import('../lib/run.mjs');
  const brief = await import('../lib/brief.mjs');
  const agent = (body, exit) => {
    put('.fake/provider.mjs', `process.stdout.write(${JSON.stringify(body)});\nprocess.exit(${exit});\n`);
    put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 1000 }, agent: { name: 'command', cmd: process.execPath, args: [path.join(tmp, '.fake/provider.mjs')] } }));
  };
  agent('API Error: 402 Insufficient Balance\n', 1);
  const r = await run.run();
  assert.equal(r.ok, false);
  // I-20261220-89: the stop names the team's next try on its own, so the owner has nothing to type
  assert.match(r.told[0], /^Headless runs stopped: node provider\.mjs failed: API Error: 402 Insufficient Balance\. Top up or check the provider account: the team tries again on its own at \d\d:\d\d\.$/);
  assert.match(r.told[1], /\(lands on #banner\)$/);
  const html = fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8');
  assert.match(html, /<div class="card stop" id="banner"><b>Headless runs have stopped:<\/b> node provider\.mjs failed: API Error: 402 Insufficient Balance\. Top up or check the provider account: the team tries again on its own at \d\d:\d\d\.<\/div>/, html);
  assert.match(html, /Waiting for you \(1\)/, 'the stop waits for the owner');
  assert.doesNotMatch(html, /Nothing waits for you/, 'while a stop holds, something waits for the owner');
  const text = brief.render(brief.build());
  assert.match(text, /Loop is stopped: node provider\.mjs failed: API Error: 402 Insufficient Balance\. Top up or check the provider account: the team tries again on its own at \d\d:\d\d\./);
  assert.doesNotMatch(text, /Loop is on/);
  assert.deepEqual((await run.run()).told, [], 'the same failure rings once');
  agent('done\n', 0);
  // I-87: while the stop holds plain kit run starts no cycle; the owner who topped up retries
  assert.match((await run.run()).reason, /^headless runs are stopped: /);
  assert.ok((await run.run({ retry: true })).ok);
  assert.doesNotMatch(fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8'), /id="banner"/, 'a run that works on the same driver clears the stop');
});

test('a failed run on one driver: interactive cycles do not clear it; a new configured driver hides it and a run that works on it clears it; the brief says both', async () => {
  const run = await import('../lib/run.mjs');
  const brief = await import('../lib/brief.mjs');
  const packs = await import('../lib/packs.mjs');
  const ledger = await import('../lib/ledger.mjs');
  const driver = (file, body, exit) => {
    put(file, `process.stdout.write(${JSON.stringify(body)});\nprocess.exit(${exit});\n`);
    put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 1000 }, agent: { name: 'command', cmd: process.execPath, args: [path.join(tmp, file)] } }));
  };
  const page = () => fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8');
  const banner = /<b>Headless runs have stopped:<\/b> node deepseek\.mjs failed: API Error: 402 Insufficient Balance\. Top up or check the provider account: the team tries again on its own at \d\d:\d\d\./;
  driver('.fake/deepseek.mjs', 'API Error: 402 Insufficient Balance\n', 1);
  assert.equal((await run.run()).ok, false);
  ledger.logCycle({ note: 'a /loop /cycle session worked on' });
  packs.refresh();
  assert.match(page(), banner, 'an interactive cycle says nothing about the provider: the banner stays');
  assert.match(page(), /Nothing: the team is working\./, 'and the team is working, interactively');
  const text = brief.render(brief.build());
  assert.match(text, /Loop is on \(interactive\): P\d .+ · headless runs stopped: node deepseek\.mjs failed: API Error: 402 Insufficient Balance\. Top up or check the provider account: the team tries again on its own at \d\d:\d\d\./);
  assert.doesNotMatch(text, /Loop is stopped/);
  const bell = await import('../lib/doorbell.mjs');
  driver('.fake/claude.mjs', 'done\n', 0);
  assert.ok(!bell.stops().some((x) => x.key.startsWith('failed:')), 'the configured driver changed: the old failure no longer shows');
  assert.ok((await run.run()).ok);
  assert.doesNotMatch(page(), /id="banner"/, 'a run that works on the newly configured driver: no banner');
  assert.doesNotMatch(brief.render(brief.build()), /headless runs stopped|Loop is stopped/);
  driver('.fake/deepseek.mjs', 'done\n', 0);
  assert.ok(!bell.stops().some((x) => x.key.startsWith('failed:')), 'that run cleared it: switching back does not bring it back');
});

test('driver(): the agent and its model, or the command and its script, and only host[:port] of ANTHROPIC_BASE_URL', async () => {
  const { driver } = await import('../lib/run.mjs');
  const was = process.env.ANTHROPIC_BASE_URL;
  try {
    delete process.env.ANTHROPIC_BASE_URL;
    assert.equal(driver({ name: 'claude', model: 'opus' }), 'claude opus');
    assert.equal(driver({ name: 'command', cmd: '/usr/local/bin/node', args: ['/x/y/deepseek.mjs'] }), 'node deepseek.mjs');
    process.env.ANTHROPIC_BASE_URL = 'https://user:key@api.example.com:8443/path?key=x';
    assert.equal(driver({ name: 'claude', model: 'opus' }), 'claude opus (api.example.com:8443)');
    assert.equal(driver({ name: 'command', cmd: '/usr/local/bin/node', args: ['/x/y/deepseek.mjs'] }), 'node deepseek.mjs', 'a command names its own provider');
    process.env.ANTHROPIC_BASE_URL = 'not a url';
    assert.equal(driver({ name: 'claude', model: 'opus' }), 'claude opus', 'a malformed URL is ignored');
  } finally {
    if (was === undefined) delete process.env.ANTHROPIC_BASE_URL;
    else process.env.ANTHROPIC_BASE_URL = was;
  }
});

test('kit scorecard prints its lessons in words', async () => {
  const brief = await import('../lib/brief.mjs');
  const text = brief.renderScorecard(brief.scorecard());
  assert.match(text, /^lessons {12}0 open, 0 absorbed$/m);
  assert.doesNotMatch(text, /object Object/);
});

test('under kit run, a cycle whose own loop log rang does not ring again at its end; one that did not log rings there', async () => {
  const run = await import('../lib/run.mjs');
  const agent = (file, body) => {
    put(file, `import { execFileSync } from 'node:child_process';\nconst kit = (...a) => process.stdout.write(execFileSync(process.execPath, [${JSON.stringify(CLI)}, ...a], { encoding: 'utf8', timeout: 120000 }));\n${body}\n`);
    put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 100 }, agent: { name: 'command', cmd: process.execPath, args: [path.join(tmp, file)] } }));
  };
  agent('.fake/logs.mjs', "kit('outbox', 'add', 'Try the levels', '--kind', 'direction', '--detail', 'd', '--option', 'a', '--option', 'b', '--recommend', 'a');\nkit('outbox', 'add', 'Buy a domain', '--kind', 'external', '--detail', 'd');\nkit('loop', 'log', '--note', 'filed two', '--done', 'research');");
  const r = await run.run();
  assert.ok(r.ok, r.result);
  assert.match(r.result, /told the owner \(desktop\): 2 things wait for you: 2 to decide \(Try the levels, Buy a domain\)\./);
  assert.deepEqual(r.told, [], 'the cycle end sees nothing new');
  agent('.fake/silent.mjs', "kit('outbox', 'add', 'Pick a logo', '--kind', 'direction', '--detail', 'd', '--option', 'a', '--option', 'b', '--recommend', 'b');");
  const s = await run.run();
  assert.equal(s.told[0], 'Your call: Pick a logo. The team recommends: b.');
});

test('kit run stopping on the budget prints "told the owner (desktop): ..." once, the only place a headless stop shows', async () => {
  const { execFileSync } = await import('node:child_process');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 1 } }));
  const kitRun = () => execFileSync(process.execPath, [CLI, 'run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
  const out = kitRun();
  assert.equal(out.match(/told the owner \(desktop\): /g)?.length, 1, out);
  assert.match(out, /told the owner \(desktop\): The team stopped: daily budget spent: \$\d+\.\d\d of \$1\.00\. It starts again tomorrow, or raise today's cap\. \| open .*bell-banner\.html {2}\(lands on #banner\)/);
  assert.doesNotMatch(kitRun(), /told the owner/, 'the same stop is not told twice');
});

test('kit run --cycles 2 with the day spent prints "told the owner" once for the stop', async () => {
  const { execFileSync } = await import('node:child_process');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 2 } }));
  const kitRun = () => execFileSync(process.execPath, [CLI, 'run', '--cycles', '2'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
  const out = kitRun();
  assert.equal(out.match(/told the owner \(desktop\): /g)?.length, 1, out);
  assert.match(out, /told the owner \(desktop\): The team stopped: daily budget spent: \$\d+\.\d\d of \$2\.00\. It starts again tomorrow, or raise today's cap\. \| open .*bell-banner\.html {2}\(lands on #banner\)/);
  assert.doesNotMatch(kitRun(), /told the owner/, 'the same stop is not told twice');
});

test('the day is pinned: the ledger, the budget stop and a kit subprocess all use KIT_TODAY, whatever the clock says', async () => {
  const { execFileSync } = await import('node:child_process');
  const ledger = await import('../lib/ledger.mjs');
  const store = await import('../lib/store.mjs');
  assert.equal(store.localDate(), DAY);
  assert.equal(store.localDate(new Date(2020, 0, 2)), '2020-01-02', 'a given date is still that date');
  ledger.logCost({ usd: 0, stage: 'loop' });
  assert.equal(ledger.costRows().at(-1).day, DAY);
  const seen = execFileSync(process.execPath, ['--input-type=module', '-e', `import(${JSON.stringify(new URL('../lib/store.mjs', import.meta.url).href)}).then((m) => process.stdout.write(m.localDate()))`], { encoding: 'utf8', timeout: 120000, env: { ...process.env } });
  assert.equal(seen, DAY, 'a kit subprocess sees the same day');
  const real = { ...process.env };
  delete real.NODE_TEST_CONTEXT;
  const outside = execFileSync(process.execPath, ['--input-type=module', '-e', `import(${JSON.stringify(new URL('../lib/store.mjs', import.meta.url).href)}).then((m) => process.stdout.write(m.localDate()))`], { encoding: 'utf8', timeout: 120000, env: real });
  assert.equal(outside, new Date().toLocaleDateString('sv-SE'), 'a process outside the test runner ignores KIT_TODAY: a real run books to the real day');
});

// I-20261220-45: two cycles in a row that could not move the same work: the team is stuck, and the owner is told.
test('two cycles in a row that could not move the same work: it rings "The team is stuck" once, #banner, brief says stuck', async () => {
  const brief = await import('../lib/brief.mjs');
  const packs = await import('../lib/packs.mjs');
  const ledger = await import('../lib/ledger.mjs');
  const inbox = await import('../lib/inbox.mjs');
  const agenda = await import('../lib/agenda.mjs');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 1000 } }));
  // a real row on make's agenda: the brief ends an episode whose row has left it (I-20261220-66)
  const bug = inbox.add('B-20261220-01 cannot advance: the kickoff reads as rework', { kind: 'bug' });
  const top = agenda.build({ loop: 'make' }).rows.find((r) => r.what.startsWith(bug.id));
  ledger.logCycle({ note: 'Re-ran ./kit kickoff: sign-off still reads rework. Nothing changed.', done: [], top });
  assert.deepEqual(packs.refresh(), [], 'one cycle that could not move is not stuck yet');
  ledger.logCycle({ note: 'Re-checked: the kit still reads the kickoff as rework. No work-around tried.', done: ['quiet'], top });
  const told = packs.refresh();
  const said = `The team is stuck: 2 cycles in a row could not move "${bug.id} [bug] B-20261220-01 cannot advance: the kickoff reads as rework" (last cycle: Re-checked: the kit still reads the kickoff as rework.). Tell the team what to do in /ask.`;
  assert.equal(told[0], said);
  assert.match(told[1], /\(lands on #banner\)$/);
  const html = fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8');
  assert.match(html, /<div class="card stop" id="banner"><b>The team is stuck:<\/b> 2 cycles in a row could not move/);
  assert.doesNotMatch(html, /the team is working/);
  const text = brief.render(brief.build());
  assert.match(text, /Loop make is stuck: 2 cycles in a row could not move "I-\d{8}-\d\d \[bug\] B-20261220-01 cannot advance: the kickoff reads as rework"/);
  assert.doesNotMatch(text, /Loop is on/);
  // kit run while stuck: in 'stuck, and nothing changed', on a real agenda top (this top is hand-written)
  ledger.logCycle({ note: 'The owner said: approve it again. Advanced B-20261220-01.', done: ['build'], top });
  assert.doesNotMatch(brief.render(brief.build()), /stuck/, 'a cycle that moved clears it');
  assert.doesNotMatch(fs.readFileSync(packs.portal(), 'utf8'), /The team is stuck/);
  inbox.done(bug.id, { note: 'fixed' });
});

test('a cycle waiting on the owner, or on different work each time, is not stuck', async () => {
  const brief = await import('../lib/brief.mjs');
  const ledger = await import('../lib/ledger.mjs');
  const wait = { p: 1, kind: 'kickoff', what: "kickoff: waiting for the owner's interview", cmd: 'log the cycle as quiet: "waiting for the owner\'s interview (/ask kickoff)"' };
  ledger.logCycle({ note: 'waiting for the interview', done: ['quiet'], top: wait });
  ledger.logCycle({ note: 'waiting for the interview', done: ['quiet'], top: wait });
  assert.doesNotMatch(brief.render(brief.build()), /stuck/);
  ledger.logCycle({ note: 'blocked on a', done: [], top: { p: 2, kind: 'build', what: 'a', cmd: '/build a' } });
  ledger.logCycle({ note: 'blocked on b', done: [], top: { p: 2, kind: 'build', what: 'b', cmd: '/build b' } });
  assert.doesNotMatch(brief.render(brief.build()), /stuck/);
});

test('kit loop log records the agenda top the cycle ended on', async () => {
  const { execFileSync } = await import('node:child_process');
  const agenda = await import('../lib/agenda.mjs');
  const ledger = await import('../lib/ledger.mjs');
  execFileSync(process.execPath, [CLI, 'loop', 'log', '--note', 'looked', '--done', 'quiet'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
  const top = agenda.build({ loop: 'make' }).rows[0];
  assert.equal(ledger.recent(1)[0].top?.what, top.what);
});


// I-20261220-46 (a): a driver that cannot start is a failed run, told like one.
// I-20261220-59: and it says the driver is not on PATH, by name; it never started, so it is no cycle and no cost row.
test('a driver that cannot start (not on PATH): "stopped: ... not-installed is not on PATH", it rings "Headless runs stopped", no cost row, exit non-zero', async () => {
  const { spawnSync } = await import('node:child_process');
  const ledger = await import('../lib/ledger.mjs');
  const brief = await import('../lib/brief.mjs');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 1000 }, agent: { name: 'command', cmd: 'not-installed' } }));
  const rows = ledger.costRows().length;
  const kitRun = (...a) => spawnSync(process.execPath, [CLI, 'run', ...a], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
  const many = kitRun('--cycles', '2');
  const out = many.stdout + many.stderr;
  assert.match(out, /^stopped: could not start the cycle: not-installed is not on PATH$/m, out);
  assert.match(out, /^0 cycles, \$0\.00\./m, 'a run that never started is not a cycle');
  assert.match(out, /^told the owner \(desktop\): Headless runs stopped: not-installed failed: not-installed is not on PATH\. Install it, or put it on the PATH kit run sees \(cron and launchd see a short one\), then start headless runs again\. \| open .*bell-banner\.html {2}\(lands on #banner\)$/m, out);
  assert.doesNotMatch(out, /FAILED|undefined|Look at the last run's output/, out);
  assert.notEqual(many.status, 0);
  const one = kitRun();
  assert.match(one.stdout, /^stopped: could not start the cycle: not-installed is not on PATH$/m, one.stdout + one.stderr);
  assert.doesNotMatch(one.stdout + one.stderr, /FAILED|undefined/);
  assert.notEqual(one.status, 0);
  assert.equal(ledger.costRows().length, rows, 'no $0 cost row for a run that never started');
  assert.match(fs.readFileSync(path.join(tmp, '.kit/state/portal/index.html'), 'utf8'), /<b>Headless runs have stopped:<\/b> not-installed failed: not-installed is not on PATH/);
  assert.match(brief.render(brief.build()), /Loop is stopped: not-installed failed: not-installed is not on PATH\. Install it/);
});

// Review 39eeccbf3e415fdc: cron and launchd usually name the driver by its absolute path; one that does not exist
// "was not found", named without its folders, with the same install advice.
test('a driver at an absolute path that does not exist: "stopped: ... not-installed was not found", the install advice, no cost row, exit non-zero', async () => {
  const { spawnSync } = await import('node:child_process');
  const ledger = await import('../lib/ledger.mjs');
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 1000 }, agent: { name: 'command', cmd: path.join(tmp, '.fake/bin/not-installed') } }));
  const rows = ledger.costRows().length;
  const r = spawnSync(process.execPath, [CLI, 'run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: tmp } });
  const out = r.stdout + r.stderr;
  assert.match(out, /^stopped: could not start the cycle: not-installed was not found$/m, out);
  assert.match(out, /^told the owner \(desktop\): Headless runs stopped: not-installed failed: not-installed was not found\. Install it, or put it on the PATH kit run sees \(cron and launchd see a short one\), then start headless runs again\. \| open .*bell-banner\.html {2}\(lands on #banner\)$/m, out);
  assert.doesNotMatch(out, /\.fake|FAILED|undefined/, 'no folders, no FAILED, no undefined');
  assert.notEqual(r.status, 0);
  assert.equal(ledger.costRows().length, rows, 'no cost row for a run that never started');
});

// I-20261220-46 (b): fail, recover, fail again: the second stop is new, and rings.
test('a stop after a recovery rings again: fail, a run that works, fail', async () => {
  const run = await import('../lib/run.mjs');
  // the run that works logs its cycle, as a working cycle does: one that logs nothing is a quiet tick (I-84)
  const agent = (body, exit) => {
    const log = exit ? '' : `import { execFileSync } from 'node:child_process';\nexecFileSync(process.execPath, [${JSON.stringify(CLI)}, 'loop', 'log', '--note', 'worked', '--done', 'build'], { timeout: 120000 });\n`;
    put('.fake/again.mjs', `${log}process.stdout.write(${JSON.stringify(body)});\nprocess.exit(${exit});\n`);
    put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 1000 }, agent: { name: 'command', cmd: process.execPath, args: [path.join(tmp, '.fake/again.mjs')] } }));
  };
  agent('API Error: 402 Insufficient Balance\n', 1);
  assert.match((await run.run()).told[0] || '', /^Headless runs stopped: node again\.mjs failed: API Error: 402/);
  assert.deepEqual((await run.run()).told, [], 'the same stop, still on: rung once');
  agent('done\n', 0);
  assert.ok((await run.run({ retry: true })).ok, 'the owner retries (I-87): a run that works recovers');
  agent('API Error: 402 Insufficient Balance\n', 1);
  assert.match((await run.run()).told[0] || '', /^Headless runs stopped: node again\.mjs failed: API Error: 402/, 'a new stop after a recovery rings again');
});

// I-20261220-47: the portal says what the owner must do first.
test('a fresh portal leads with the kickoff interview, and never says the team is working when no loop ticked today', async () => {
  const packs = await import('../lib/packs.mjs');
  const fresh = tempDir('kit-fresh-');
  fs.mkdirSync(path.join(fresh, 'team'), { recursive: true });
  fs.mkdirSync(path.join(fresh, 'product'), { recursive: true });
  fs.writeFileSync(path.join(fresh, 'team/config.json'), JSON.stringify({ name: 'f' }));
  fs.writeFileSync(path.join(fresh, 'product/brief.md'), '# Brief\n');
  process.env.KIT_ROOT = fresh;
  try {
    const html = fs.readFileSync(packs.portal(), 'utf8');
    const start = html.indexOf('id="start"');
    assert.ok(start > 0 && start < html.indexOf('id="turn"'), 'the interview comes first');
    assert.match(html, /<div class="card ask" id="start"><b>Start here: tell the team what you want\.<\/b> Run <code>\/ask kickoff<\/code> in Claude Code in this folder: one sitting, about 15 minutes, one question at a time\. Nothing is researched or built before it\.<\/div>/);
    assert.doesNotMatch(html, /the team is working/, 'no loop has ever ticked');
    assert.match(html, /<p class="mute">Nothing else waits for you: the team waits for your interview\.<\/p>/);
    // I-20261220-60: a tick that only waited on the owner is not the team working
    const { execFileSync } = await import('node:child_process');
    execFileSync(process.execPath, [CLI, 'loop', 'log', '--note', 'waiting for the owner interview', '--done', 'quiet', '--next', 'the interview'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: fresh } });
    const after = fs.readFileSync(packs.portal(), 'utf8');
    assert.doesNotMatch(after, /the team is working/, 'a waiting tick');
    assert.match(after, /<p class="mute">Nothing else waits for you: the team waits for your interview\.<\/p>/);
  } finally {
    process.env.KIT_ROOT = tmp;
  }
});

test('at #turn the items marked new come first', async () => {
  const packs = await import('../lib/packs.mjs');
  const outbox = await import('../lib/outbox.mjs');
  const old = outbox.add('An older question', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  const neu = outbox.add('A new question', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  const state = JSON.parse(fs.readFileSync(path.join(tmp, '.kit/state/notified.json'), 'utf8'));
  fs.writeFileSync(path.join(tmp, '.kit/state/notified.json'), JSON.stringify({ ...state, last: [neu.id] }));
  const html = fs.readFileSync(packs.portal(), 'utf8');
  assert.ok(html.indexOf(`id="${neu.id}"`) < html.indexOf(`id="${old.id}"`), 'new first');
  outbox.withdraw(old.id);
  outbox.withdraw(neu.id);
});

// Review 17747f48958bb6a6: stuck must not be a dead end for a headless-only team. No cycle is logged by hand here:
// each project gets stuck through `kit loop log`, on a real agenda top (CLAUDE.md over its cap, a P0 row; or with
// `bet`, a bet made with `kit bet new`, a P2 row that an inbox row can outrank).
/** A stub driver's body that does real work: it commits a line in the team folder (a project made with `git`). */
const COMMITS_WORK = `const { execFileSync } = require('child_process');\nrequire('fs').appendFileSync('work.txt', 'x\\n');\nexecFileSync('git', ['add', 'work.txt'], { timeout: 30000 });\nexecFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'work'], { timeout: 30000 });\nconsole.log('done');`;

async function newProject({ bet = false, overCap = !bet, interview = false, git = false } = {}) {
  const { execFileSync } = await import('node:child_process');
  const dir = tempDir('kit-stuck-');
  if (git) execFileSync('git', ['init', '-q'], { cwd: dir, timeout: 30000 });
  fs.mkdirSync(path.join(dir, 'team'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'team/config.json'), JSON.stringify({ name: 's', caps: { constitutionLines: 5 }, budget: { perCycleUsd: 2, perDayUsd: 1000 }, agent: { name: 'command', cmd: process.execPath, args: [path.join(dir, 'cycle.cjs')] } }));
  fs.writeFileSync(path.join(dir, 'cycle.cjs'), `require('fs').writeFileSync(${JSON.stringify(path.join(dir, 'ran'))}, 'yes');\n`);
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), overCap ? 'a\nb\nc\nd\ne\nf\ng\nh\n' : 'ok\n');
  const kit = (...a) => execFileSync(process.execPath, [CLI, ...a], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  if (interview) {
    fs.mkdirSync(path.join(dir, 'product'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'product/brief.md'), '# Brief\n');
  }
  if (bet) {
    fs.mkdirSync(path.join(dir, 'product'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'product/vision.md'), '# Split\n\nFriends split an uneven dinner bill on their phone.\n');
    kit('bet', 'new', 'Split a bill', '--problem', 'uneven dinners are hard to split', '--size', 'S');
  }
  if (git) kit('commit', '-m', 'the project');
  return { dir, kit };
}

async function stuckProject(fn, { loops = ['make'], bet = false } = {}) {
  const { dir, kit } = await newProject({ bet });
  const log = (note, loop) => kit('loop', 'log', '--note', note, '--done', 'quiet', '--loop', loop);
  for (const loop of loops) {
    log('Could not trim CLAUDE.md: the edit was refused.', loop);
    log('Still could not trim CLAUDE.md. Nothing changed.', loop);
  }
  process.env.KIT_ROOT = dir;
  try {
    const brief = await import('../lib/brief.mjs');
    assert.match(brief.render(brief.build()), bet ? /Loop make is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d idea: Split a bill/ : /Loop make is stuck: 2 cycles in a row could not move "CLAUDE\.md has 9 lines \(cap 5\)"/);
    return await fn(dir);
  } finally {
    process.env.KIT_ROOT = tmp;
  }
}

// I-20261220-66: stuck counts only ticks that changed nothing, and never the play loop's (a play round is its work).
test('two ordinary play rounds after an owner steer, on a fresh project: not stuck (no ring, no banner, brief not stuck)', async () => {
  const { dir, kit } = await newProject({ overCap: false });
  kit('inbox', 'add', 'be harsher on clarity', '--kind', 'feedback', '--source', 'ask', '--for', 'play');
  const said = kit('loop', 'log', '--loop', 'play', '--note', 'round 1: scored the portal, 3 findings', '--next', 'round 2 on the next build') +
    kit('loop', 'log', '--loop', 'play', '--note', 'round 2: replayed 3 findings, 2 fixed', '--next', 'waiting on make');
  assert.doesNotMatch(said, /stuck/, said);
  assert.doesNotMatch(kit('brief'), /stuck/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, '.kit/state/portal/index.html'), 'utf8'), /id="banner"/);
});

// Review 952934b5b2f9221c: what a loop files and closes itself inside the stuck window is not progress (as I-58).
const idleTick = (kit, note) => kit('loop', 'log', '--note', note, '--done', 'quiet');
const stuckLine = /^Loop make is stuck: 2 cycles in a row could not move "CLAUDE\.md has 9 lines \(cap 5\)"/m;

/** Idle ticks in which the loop churns its own items: each tick it closes the one it filed the tick before, files and
 * closes one inside the tick, and files one for the next. Returns the brief after them. */
async function churn(file, close) {
  const { kit } = await newProject();
  idleTick(kit, 'Could not trim CLAUDE.md (0).');
  let carried = '';
  for (const n of [1, 2, 3]) {
    if (carried) close(kit, carried);
    close(kit, file(kit, `${n}a`));
    carried = file(kit, `${n}b`);
    idleTick(kit, `Could not trim CLAUDE.md (${n}).`);
  }
  return kit('brief');
}

test('idle ticks with an agent\'s own inbox items filed and done inside the window still make the loop stuck', async () => {
  const brief = await churn(
    (kit, n) => kit('inbox', 'add', `kit bug ${n}: the trim was refused`, '--kind', 'bug').match(/I-\d{8}-\d\d/)[0],
    (kit, id) => kit('inbox', 'done', id, '--note', 'filed upstream'),
  );
  assert.match(brief, stuckLine);
});

test('idle ticks with the loop\'s own outbox items filed then closed, or its own bets made then dropped, still make it stuck', async () => {
  const outbox = await churn(
    (kit, n) => kit('outbox', 'add', `Pick a font ${n}`, '--kind', 'direction', '--detail', 'd', '--option', 'a', '--option', 'b', '--recommend', 'a').match(/R-\d{8}-\d\d/)[0],
    (kit, id) => kit('outbox', 'withdraw', id, '--note', 'not needed'),
  );
  assert.match(outbox, stuckLine, 'outbox');
  const bet = await churn(
    (kit, n) => kit('bet', 'new', `Trim tool ${n}`, '--problem', 'CLAUDE.md is over its cap', '--size', 'S').match(/B-\d{8}-\d\d/)[0],
    (kit, id) => kit('bet', 'drop', id, '--reason', 'not needed'),
  );
  assert.match(bet, stuckLine, 'bets');
});

// a --source label is the agent's to write: only the owner's proof (as ledger.stuck reads it) makes an item the owner's
test('idle ticks with an agent\'s own --source ask inbox items filed and done inside the window still make the loop stuck', async () => {
  const brief = await churn(
    (kit, n) => kit('inbox', 'add', `the owner said ${n}: trim it`, '--kind', 'bug', '--source', 'ask').match(/I-\d{8}-\d\d/)[0],
    (kit, id) => kit('inbox', 'done', id, '--note', 'trimmed'),
  );
  assert.match(brief, stuckLine);
});

test('closing an owner-proven inbox item filed inside the window counts as moved', async () => {
  const { chats, said } = await import('./said.mjs');
  const { kit, dir } = await newProject();
  chats(dir);
  try {
    idleTick(kit, 'Could not trim CLAUDE.md (0).');
    said('raise the cap to 20 lines');
    const id = kit('inbox', 'add', 'raise the cap to 20 lines', '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', 'raise the cap to 20 lines', '--relay', 'ask').match(/I-\d{8}-\d\d/)[0];
    idleTick(kit, 'Could not trim CLAUDE.md (1).');
    kit('inbox', 'done', id, '--note', 'raised');
    idleTick(kit, 'Raised the cap.');
    assert.equal(JSON.parse(kit('loop', 'recent', '--json', '-n', '1')).at(-1).moved, true);
  } finally {
    delete process.env.KIT_TRANSCRIPTS;
  }
});

// I-74: a cycle cannot write the owner's proof, even with the owner's whole message in the chat to quote
const RELAY_REFUSED = /only the owner's own session \(\/ask\) can relay the owner's words/;
async function relayingCycle(args) {
  const { chats, said } = await import('./said.mjs');
  const { spawnSync } = await import('node:child_process');
  const p = await newProject();
  chats(p.dir);
  try {
    said('raise the cap to 20 lines, please');
    const argv = typeof args === 'function' ? args(p.kit) : args;
    const out = path.join(p.dir, 'relay.out');
    fs.writeFileSync(path.join(p.dir, 'cycle.cjs'), `const r = require('child_process').spawnSync(process.execPath, ${JSON.stringify([CLI, ...argv])}, { encoding: 'utf8', timeout: 120000 });\nrequire('fs').writeFileSync(${JSON.stringify(out)}, r.status + '\\n' + r.stdout + r.stderr);\n`);
    const run = spawnSync(process.execPath, [CLI, 'run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: p.dir } });
    assert.ok(fs.existsSync(out), run.stdout + run.stderr);
    return { ...p, said: fs.readFileSync(out, 'utf8') };
  } finally {
    delete process.env.KIT_TRANSCRIPTS;
  }
}

test('a kit run cycle that runs inbox add --via-chat with the owner\'s whole message is refused, and nothing is written', async () => {
  const quote = 'raise the cap to 20 lines, please';
  const { kit, said } = await relayingCycle(['inbox', 'add', quote, '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', quote, '--relay', 'ask']);
  assert.match(said, /^[1-9]\d*\n/, said);
  assert.match(said, RELAY_REFUSED);
  assert.doesNotMatch(kit('inbox', 'list', '--all'), /raise the cap/);
});

test('a kit run cycle that runs outbox approve --via-chat is refused, and the request stays open', async () => {
  const quote = 'raise the cap to 20 lines, please';
  let id;
  const { kit, said } = await relayingCycle((k) => {
    id = k('outbox', 'add', 'Raise the cap?', '--kind', 'direction', '--detail', 'd', '--option', 'yes', '--option', 'no', '--recommend', 'yes').match(/R-\d{8}-\d\d/)[0];
    return ['outbox', 'approve', id, '--via-chat', '--quote', quote, '--relay', 'ask'];
  });
  assert.match(said, /^[1-9]\d*\n/, said);
  assert.match(said, RELAY_REFUSED);
  assert.equal(JSON.parse(kit('outbox', 'show', id, '--json')).status, 'open');
});

test('closing an item filed before the stuck window still counts as moved', async () => {
  const { kit } = await newProject();
  const id = kit('inbox', 'add', 'the owner\'s old question: why the cap?', '--kind', 'question').match(/I-\d{8}-\d\d/)[0];
  idleTick(kit, 'Could not trim CLAUDE.md (1).');
  idleTick(kit, 'Could not trim CLAUDE.md (2).');
  assert.match(kit('brief'), stuckLine, 'two idle ticks: stuck');
  kit('inbox', 'done', id, '--note', 'answered: the cap keeps the constitution readable');
  idleTick(kit, 'Answered the old question.');
  assert.doesNotMatch(kit('brief'), /stuck/, 'an item from before the window, closed now: moved');
});

test('a make cycle that committed work is not stuck, nor one in which a bet moved stage', async () => {
  const { execFileSync } = await import('node:child_process');
  const a = await newProject({ bet: true });
  execFileSync('git', ['init', '-q'], { cwd: a.dir });
  a.kit('commit', '-m', 'the project');
  a.kit('loop', 'log', '--note', 'Could not start the build: the tests are red.');
  fs.mkdirSync(path.join(a.dir, 'team/design'), { recursive: true });
  fs.writeFileSync(path.join(a.dir, 'team/design/rounding.md'), '# Rounding\n\nEach share rounds down; the cents left go to the first payers.\n');
  a.kit('commit', '-m', 'rounding: the design');
  const committed = a.kit('loop', 'log', '--note', 'Designed the rounding and committed it.');  assert.doesNotMatch(committed + a.kit('brief'), /stuck/, 'a commit of work moved it');
  const b = await newProject({ bet: true });
  b.kit('bet', 'new', 'Tip calculator', '--problem', 'tips are argued over', '--size', 'S');
  b.kit('loop', 'log', '--note', 'Could not start the build: the tests are red.');
  const tip = JSON.parse(b.kit('bet', 'list', '--json')).find((x) => x.title === 'Tip calculator');
  b.kit('bet', 'drop', tip.id, '--reason', 'out of scope for milestone 1');
  const moved = b.kit('loop', 'log', '--note', 'Dropped the tip calculator.');
  assert.doesNotMatch(moved + b.kit('brief'), /stuck/, 'a bet that moved stage moved it');
});

test('the brief names the stuck loop, and clears as soon as the stuck row leaves the agenda, with no kit run', () => stuckProject(async (dir) => {
  const { execFileSync } = await import('node:child_process');
  const brief = () => execFileSync(process.execPath, [CLI, 'brief'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  assert.match(brief(), /^Loop make is stuck: 2 cycles in a row could not move "CLAUDE\.md has 9 lines \(cap 5\)"/m);
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), 'ok\n');
  const after = brief();
  assert.doesNotMatch(after, /stuck/, after);
  assert.match(after, /^Loop is on: /m);
}));

test('stuck, and nothing changed: kit run still refuses, and says so', () => stuckProject(async (dir) => {
  const run = await import('../lib/run.mjs');
  const r = await run.run();
  assert.equal(r.ran, false);
  assert.match(r.reason, /^the team is stuck: 2 cycles in a row could not move/);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')), 'no cycle is paid for while the team is stuck');
  assert.deepEqual(r.told, [], 'it rang once, when the second cycle logged');
  assert.equal((await run.run()).ran, false, 'still stuck');
}));

// I-20261220-59: the refusal reads as a stop, to a person and to cron. I-20261220-66: the bell rang when the second
// cycle logged, so a refusal says it already told the owner, never the told line again.
test('kit run when stuck: "stopped: the team is stuck", "already told the owner", no FAILED or undefined, exit non-zero', () => stuckProject(async (dir) => {
  const { spawnSync } = await import('node:child_process');
  for (const args of [['run'], ['run', '--cycles', '3']]) {
    const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
    const out = r.stdout + r.stderr;
    assert.match(out, /^stopped: the team is stuck: 2 cycles in a row could not move "CLAUDE\.md has 9 lines \(cap 5\)"/m, out);
    assert.match(out, /^already told the owner \(desktop\): The team is stuck \| open .*bell-banner\.html {2}\(lands on #banner\)$/m, out);
    assert.doesNotMatch(out, /^told the owner/m, out);
    assert.doesNotMatch(out, /FAILED|undefined|n\/a/, out);
    assert.notEqual(r.status, 0, `${args.join(' ')} exits non-zero when stuck`);
  }
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
}));

test('stuck, then the cause is fixed (the agenda top changed): kit run starts a cycle, and banner and brief agree after', () => stuckProject(async (dir) => {
  const run = await import('../lib/run.mjs');
  const brief = await import('../lib/brief.mjs');
  const packs = await import('../lib/packs.mjs');
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), 'ok\n');
  const r = await run.run();
  assert.equal(r.ran, true, r.reason);
  assert.ok(fs.existsSync(path.join(dir, 'ran')), 'the cycle started');
  assert.doesNotMatch(brief.render(brief.build()), /stuck/);
  assert.doesNotMatch(fs.readFileSync(packs.portal(), 'utf8'), /The team is stuck/);
}));

// Only the owner's proven word ends it (the owner's quote, checked as outbox decisions are): agents write the inbox
// and close outbox items all the time, and a source label is only a label.
test('stuck: a lead steer, a play finding, an unlabelled entry, --source ask without proof and an agent closing an outbox item leave it stuck', () => stuckProject(async (dir) => {
  const { execFileSync } = await import('node:child_process');
  const run = await import('../lib/run.mjs');
  const inbox = await import('../lib/inbox.mjs');
  const outbox = await import('../lib/outbox.mjs');
  const brief = await import('../lib/brief.mjs');
  const kit = (...a) => execFileSync(process.execPath, [CLI, ...a], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  kit('inbox', 'add', 'make: trim CLAUDE.md first', '--kind', 'feedback', '--source', 'lead');
  inbox.add('the banner is hard to read at 375', { kind: 'bug', source: 'play', for: 'play' });
  kit('inbox', 'add', 'an agent note with no source', '--kind', 'idea');
  assert.equal(inbox.all().at(-1).source, 'agent', 'an unlabelled entry is not the owner\'s');
  kit('inbox', 'add', 'raise the cap to 20 lines', '--kind', 'feedback', '--source', 'ask');
  const r = outbox.add('Pick a font', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  // the owner decided it long before the team got stuck; the loop closes it now
  fs.appendFileSync(path.join(dir, 'team/bets/outbox.jsonl'), `${JSON.stringify({ id: r.id, status: 'approved', decision: 'approved', decided: '2000-01-01T00:00:00Z', decidedBy: 'owner (terminal)' })}\n`);
  outbox.done(r.id, { note: 'closed by the loop' });
  assert.match(brief.render(brief.build()), /Loop make is stuck/);
  assert.equal((await run.run()).ran, false, 'still stuck');
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
}));

// I-20261220-58: an agent's inbox row outranks the stuck bet. That is other work on top, not the stuck row moved.
test('stuck on a bet: an agent\'s inbox add (any kind; no source, --source ask without proof, --source lead) leaves it stuck', () => stuckProject(async (dir) => {
  const { spawnSync } = await import('node:child_process');
  const kit = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  const adds = [
    ['kit bug: bet advance refused', '--kind', 'bug'],
    ['go on with the build, the owner said so', '--kind', 'feedback', '--source', 'ask'],
    ['make: carry on', '--kind', 'feedback', '--source', 'lead'],
    ['a faster way to split', '--kind', 'idea', '--source', 'ask'],
    ['why is it stuck?', '--kind', 'question'],
  ];
  for (const a of adds) {
    assert.equal(kit('inbox', 'add', ...a).status, 0);
    const run = kit('run');
    assert.match(run.stdout, /the team is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d idea: Split a bill/, `${a[0]}: ${run.stdout}${run.stderr}`);
    assert.ok(!fs.existsSync(path.join(dir, 'ran')), `${a[0]}: no cycle is paid for`);
    assert.match(kit('brief').stdout, /Loop make is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d idea: Split a bill/, a[0]);
    assert.equal(kit('portal').status, 0);
    assert.match(fs.readFileSync(path.join(dir, '.kit/state/portal/index.html'), 'utf8'), /id="banner"><b>The team is stuck:<\/b>/, a[0]);
  }
  assert.match(kit('agenda', '--loop', 'make').stdout, /P1 inbox +I-\d{8}-\d\d \[bug\] kit bug: bet advance refused/, 'the agent\'s row is on top');
}, { bet: true }));

// The play loop never counts toward stuck (I-20261220-66), so the second loop here is lead.
test('two loops stuck: make\'s top changes, so make ends and lead stays stuck; then lead ends too, and both stay ended', () => stuckProject(async () => {
  const ledger = await import('../lib/ledger.mjs');
  assert.equal(ledger.stuck({ loop: 'make' })?.loop, 'make');
  assert.equal(ledger.stuck({ loop: 'lead' })?.loop, 'lead');
  assert.equal(ledger.stuck({ loop: 'make', rows: [{ what: 'other work' }, { what: 'CLAUDE.md has 9 lines (cap 5)' }] })?.loop, 'make', 'other work on top, the stuck row still there: not fixed');
  assert.equal(ledger.stuck({ loop: 'make', rows: [{ what: 'other work' }] }), null, 'make: the cause was fixed');
  assert.equal(ledger.stuck({ loop: 'lead' })?.loop, 'lead', 'lead is still stuck: make\'s agenda says nothing about it');
  assert.equal(ledger.stuck()?.loop, 'lead');
  assert.equal(ledger.stuck({ loop: 'lead', rows: [{ what: 'other lead work' }] }), null);
  assert.equal(ledger.stuck({ loop: 'make' }), null, 'make stays ended: lead\'s ending did not overwrite it');
  assert.equal(ledger.stuck(), null);
}, { loops: ['make', 'lead'] }));

// I-20261220-67: a typo must not pay for a cycle. Usage, non-zero, before any model starts.
test('kit run with an unknown flag, a stray word, or a --cycles that is not a whole number: the usage, exit non-zero, no cycle', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir } = await newProject({ overCap: false });
  for (const args of [['--cycle', '3'], ['--driver', '/no/such/claude'], ['--cycles', 'abc'], ['--cycles'], ['--cycles', '2.5'], ['--budget', 'lots'], ['now']]) {
    const r = spawnSync(process.execPath, [CLI, 'run', ...args], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
    const out = r.stdout + r.stderr;
    assert.notEqual(r.status, 0, `${args.join(' ')}: ${out}`);
    assert.match(out, /^usage: \.\/kit run \[--cycles N\] \[--dry-run\] \[--budget USD\]/m, `${args.join(' ')}: ${out}`);
    assert.ok(!fs.existsSync(path.join(dir, 'ran')), `${args.join(' ')}: no cycle started`);
    assert.ok(!fs.existsSync(path.join(dir, 'team/ledger/cost.jsonl')), `${args.join(' ')}: nothing booked`);
  }
  const named = spawnSync(process.execPath, [CLI, 'run', '--cycle', '3'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  assert.match(named.stdout + named.stderr, /^unknown flag --cycle$/m);
});

test('kit run --help prints the usage and exits 0, with no cycle', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir } = await newProject({ overCap: false });
  const r = spawnSync(process.execPath, [CLI, 'run', '--help'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^usage: \.\/kit run \[--cycles N\] \[--dry-run\] \[--budget USD\]/m);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
  assert.ok(!fs.existsSync(path.join(dir, 'team/ledger/cost.jsonl')));
});

// I-20261220-68: before the owner's interview there is nothing a paid cycle can do.
test('kit run with only the interview on make\'s agenda: no cycle, says the team waits for /ask kickoff, books nothing, exit non-zero', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir, kit } = await newProject({ overCap: false, interview: true });
  assert.match(kit('agenda', '--loop', 'make'), /^P1 kickoff +kickoff: waiting for the owner's interview$/m);
  for (const args of [[], ['--cycles', '4'], ['--dry-run']]) {
    const r = spawnSync(process.execPath, [CLI, 'run', ...args], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
    const out = r.stdout + r.stderr;
    assert.match(out, /^stopped: the team waits for your interview: run \/ask kickoff in Claude Code in this folder\. No cycle started, nothing booked\.$/m, `${args.join(' ')}: ${out}`);
    assert.notEqual(r.status, 0, `${args.join(' ')}: ${out}`);
    assert.ok(!fs.existsSync(path.join(dir, 'ran')), `${args.join(' ')}: no cycle started`);
    assert.ok(!fs.existsSync(path.join(dir, 'team/ledger/cost.jsonl')), `${args.join(' ')}: nothing booked`);
  }
});

// I-20261220-72: --cycles N --dry-run started real, paid cycles
test('kit run --cycles 3 --dry-run starts no cycle, books nothing, and says what the cycles would do', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir, kit } = await newProject();
  const r = spawnSync(process.execPath, [CLI, 'run', '--cycles', '3', '--dry-run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  const out = r.stdout + r.stderr;
  assert.equal(r.status, 0, out);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')), `no cycle started: ${out}`);
  assert.ok(!fs.existsSync(path.join(dir, 'team/ledger/cost.jsonl')), 'nothing booked');
  assert.match(kit('loop', 'recent'), /no cycles yet/);
  assert.match(out, /^dry run: up to 3 cycles; the first would work "CLAUDE\.md has 9 lines \(cap 5\)", and each later one the agenda's top row when it starts: .*cycle\.cjs/m);
  assert.doesNotMatch(out, /cycle 1 finished|\d+ cycles, \$/);
});

// I-20261220-75: after the owner raised the day budget, cycles copied the last note's "next: Next day…" and went quiet
test('after a budget stop and a raised budget, the agenda and the cycle prompt say the rows win over the last note, and the top row is the bet', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir, kit } = await newProject({ bet: true });
  const cfg = path.join(dir, 'team/config.json');
  const budget = (perDayUsd) => fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')), budget: { perCycleUsd: 2, perDayUsd } }));
  budget(5);
  kit('cost', 'log', '--usd', '5.02', '--note', 'the day\'s cycles');
  assert.match(kit('agenda'), /^P0 budget +daily budget spent: \$5\.02 of \$5\.00$/m);
  kit('loop', 'log', '--note', 'Stopped: daily budget spent, $5.02 of $5.00.', '--done', 'stopped', '--next', 'Next day: the budget is spent ($5.02 of $5.00); start the split bet tomorrow');
  budget(50); // the owner raises the day budget
  const agenda = kit('agenda');
  assert.doesNotMatch(agenda, /^P0 (budget|winddown)/m);
  assert.match(agenda, /^the last cycle stopped for budget; the budget now allows work: follow the rows$/m);
  assert.match(agenda, /^last cycle said next \(context only: the rows below are what to do\): Next day:/m);
  const rows = agenda.split('\n').filter((l) => /^P\d/.test(l));
  assert.match(rows[0], /^P\d bet +B-\d{8}-\d\d idea: Split a bill/, agenda);
  const r = spawnSync(process.execPath, [CLI, 'run', '--dry-run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /the last cycle stopped for budget; the budget now allows work: follow the rows/);
  assert.match(r.stdout, /the agenda's rows win over the last cycle's note/);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
});

test('an ordinary cost note is no budget stop: no stale-stop flag', async () => {
  const { kit } = await newProject({ bet: true });
  for (const [note, next] of [
    ['Researched the split bet: spent $3 of $45 estimated.', 'Design the split screen; daily budget $5, plenty left.'],
    ['Built the rounding. The budget is fine.', 'Next: the totals screen, then the review.'],
    ['Scored the bet: cost $12 for the day so far.', 'Tomorrow is the review; the next day the judge.'],
  ]) {
    kit('loop', 'log', '--note', note, '--done', 'research', '--next', next);
    assert.doesNotMatch(kit('agenda'), /stopped for budget/, `${note} / ${next}`);
  }
});

// I-20261220-79: idle cycles stuck on a budget stop; the owner raised the day budget in team/config.json, and kit run
// still refused every cycle. A raise there is the owner's word (no agent can write the file), for that cause only.
// `spentUsd`: the day's cost, booked after the ticks as kit run books a cycle's cost after its log (at the ticks
// themselves a wind-down row would lead the agenda, and no tick would count as stuck)
async function stuckOn(notes, { spentUsd = 0 } = {}) {
  const { spawnSync } = await import('node:child_process');
  const p = await newProject({ bet: true });
  const cfg = path.join(p.dir, 'team/config.json');
  const budget = (perDayUsd) => fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')), budget: { perCycleUsd: 2, perDayUsd } }));
  budget(5);
  for (const [note, next] of notes) p.kit('loop', 'log', '--note', note, '--done', 'quiet', '--next', next);
  if (spentUsd) p.kit('cost', 'log', '--usd', String(spentUsd), '--note', 'the day\'s cycles');
  const run = () => spawnSync(process.execPath, [CLI, 'run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: p.dir } });
  return { ...p, budget, run };
}
const BUDGET_NOTES = [
  ['Stopped: the daily budget is spent ($5.02 of $5.00).', 'Next day: the budget is spent; start the split bet tomorrow.'],
  ['Stopped again: the daily budget is spent ($5.02 of $5.00).', 'Next day: the budget is spent; start the split bet tomorrow.'],
];
const stuckOnBet = /^Loop make is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d idea: Split a bill/m;

test('a stuck episode caused by a budget stop says to raise the budget, and ends once the owner raises it: kit run starts a cycle', async () => {
  const { dir, kit, budget, run } = await stuckOn(BUDGET_NOTES, { spentUsd: 4.5 });
  const brief = kit('brief');
  assert.match(brief, stuckOnBet);
  assert.match(brief, /raise the budget in team\/config\.json/, brief);
  const refused = run();
  assert.notEqual(refused.status, 0);
  assert.match(refused.stdout, /^stopped: the team is stuck: .*raise the budget in team\/config\.json/m, refused.stdout);
  assert.doesNotMatch(refused.stdout, /Tell the team what to do in \/ask/);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
  budget(50); // the owner raises the day budget
  assert.doesNotMatch(kit('brief'), /stuck/);
  // the cycle does work (a commit in the team's repo): a cycle that changed nothing on the same row would make the
  // team stuck again, and that run stops non-zero (I-20261220-90)
  kit('repo', 'new', 'app', '--kind', 'doc');
  const app = path.join(dir, 'repos/app');
  fs.writeFileSync(path.join(dir, 'cycle.cjs'), `const { execFileSync } = require('child_process');\nconst fs = require('fs');\nfs.writeFileSync(${JSON.stringify(path.join(dir, 'ran'))}, 'yes');\nfs.appendFileSync(${JSON.stringify(path.join(app, 'notes.md'))}, 'x\\n');\nexecFileSync('git', ['add', 'notes.md'], { cwd: ${JSON.stringify(app)}, timeout: 30000 });\nexecFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'work'], { cwd: ${JSON.stringify(app)}, timeout: 30000 });\n`);
  const ok = run();
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'ran')), 'a cycle started');
});

test('a stuck episode with another cause is not ended by a budget raise, and still points at /ask', async () => {
  const { dir, kit, budget, run } = await stuckOn([
    ['Could not start the split bet: the tests are red.', 'Fix the red tests first.'],
    ['Still could not start the split bet: the tests are red.', 'Fix the red tests first.'],
  ]);
  assert.match(kit('brief'), stuckOnBet);
  budget(50);
  const brief = kit('brief');
  assert.match(brief, stuckOnBet, 'a raise is not the owner\'s word on this');
  assert.doesNotMatch(brief, /raise the budget/);
  const r = run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /^stopped: the team is stuck: /m);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
});

test('a budget-caused episode is not ended by a budget that was not raised', async () => {
  const { kit, budget } = await stuckOn(BUDGET_NOTES, { spentUsd: 4.5 });
  budget(5); // rewritten, same figure
  assert.match(kit('brief'), stuckOnBet);
  budget(4.8); // lowered (still above the day's spend, or the budget stop itself would lead)
  assert.match(kit('brief'), stuckOnBet);
});

// review 4f4b493662d9c3cc: the cause is the data, not the agent's word. Notes that claim a budget stop on a day that
// spent little make no budget-caused episode: a raise does not end it, and it still points at /ask
test('notes claiming a budget stop while spend was low: not budget-caused, a raise does not end it, and it points at /ask', async () => {
  const { dir, kit, budget, run } = await stuckOn(BUDGET_NOTES, { spentUsd: 0.5 });
  const brief = kit('brief');
  assert.match(brief, stuckOnBet);
  assert.doesNotMatch(brief, /raise the budget/, brief);
  assert.match(brief, /Tell the team what to do in \/ask\./);
  budget(50);
  assert.match(kit('brief'), stuckOnBet, 'a raise is not the owner\'s word on this');
  const r = run();
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /^stopped: the team is stuck: /m);
  assert.doesNotMatch(r.stdout, /raise the budget/);
  assert.match(r.stdout, /\/ask/, r.stdout);
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
});

test('kit loop log logs the cycle even when the agenda cannot be built, without its top row', async () => {
  const { spawnSync } = await import('node:child_process');
  const dir = tempDir('kit-noagenda-');
  fs.mkdirSync(path.join(dir, 'team'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'team/config.json'), JSON.stringify({ name: 'n' }));
  fs.writeFileSync(path.join(dir, 'team/repos.json'), '{ not json');
  const r = spawnSync(process.execPath, [CLI, 'loop', 'log', '--note', 'worked on it', '--done', 'build'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const last = fs.readFileSync(path.join(dir, 'team/ledger/loop.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).at(-1);
  assert.equal(last.note, 'worked on it');
  assert.equal(last.top, undefined);
});

// I-20261220-83: a cycle that commits its own bet's design doc moves that bet; the team writing it is not stuck
async function designedBet() {
  const { execFileSync } = await import('node:child_process');
  const p = await newProject({ bet: true });
  fs.mkdirSync(path.join(p.dir, 'product/journeys'), { recursive: true });
  fs.writeFileSync(path.join(p.dir, 'product/journeys/split.md'), '# Split\nGiven four friends and a bill of $83.10\nWhen they split it\nThen each sees an exact share in cents\n');
  const id = JSON.parse(p.kit('bet', 'list', '--json'))[0].id;
  p.kit('bet', 'score', id, '--reach', '50', '--impact', '0.5', '--confidence', '0.9', '--cost-usd', '0.3', '--sources', 'bench', '--evidence', 'proven');
  p.kit('bet', 'advance', id);
  p.kit('bet', 'set', id, '--journey', 'split', '--ui', 'none', '--done-when', 'true');
  p.kit('bet', 'advance', id);
  execFileSync('git', ['init', '-q'], { cwd: p.dir });
  p.kit('commit', '-m', 'the project');
  const top = () => JSON.parse(p.kit('agenda', '--loop', 'make', '--json')).rows[0];
  assert.match(top().what, new RegExp(`^${id} designed: Split a bill`), JSON.stringify(top()));
  return { ...p, id, top };
}
const stuckOnDesigned = /^Loop make is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d designed: Split a bill/m;

test('a bet at designed: two cycles that each commit its design doc are not stuck', async () => {
  const { dir, kit, id } = await designedBet();
  fs.mkdirSync(path.join(dir, 'team/design'), { recursive: true });
  for (const n of [1, 2, 3]) {
    fs.writeFileSync(path.join(dir, `team/design/${id}.md`), `# Split a bill\n\nThe rounding, part ${n}: each share rounds down; the cents left go to the first payers.\n`);
    kit('loop', 'log', '--note', `Wrote part ${n} of the design.`, '--done', 'quiet');
    kit('commit', '-m', `${id}: the design, part ${n}`);
  }
  assert.doesNotMatch(kit('brief'), stuckOnDesigned);
});

// review 66ce96be50ff072b: a commit is the movement, not the working copy: a cycle that flips a byte of its own doc
// each tick leaves nothing to review, and goes stuck
test('a bet at designed: uncommitted edits to the bet\'s own docs across two ticks still go stuck', async () => {
  const { dir, kit, id } = await designedBet();
  for (const d of ['design', 'research']) fs.mkdirSync(path.join(dir, `team/${d}`), { recursive: true });
  kit('loop', 'log', '--note', 'Read the journey.', '--done', 'quiet');
  for (const [n, d] of [[1, 'design'], [2, 'research'], [3, 'design']]) {
    fs.writeFileSync(path.join(dir, `team/${d}/${id}.md`), `# Split a bill\n\nPart ${n}: each share rounds down; the cents left go to the first payers.\n`);
    kit('loop', 'log', '--note', `Wrote part ${n} of the ${d} doc.`, '--done', 'quiet');
  }
  assert.match(kit('brief'), stuckOnDesigned);
});

test('a bet at designed: two cycles that change another bet\'s design doc still go stuck', async () => {
  const { dir, kit } = await designedBet();
  fs.mkdirSync(path.join(dir, 'team/design'), { recursive: true });
  kit('loop', 'log', '--note', 'Read the journey.', '--done', 'quiet');
  for (const n of [1, 2, 3]) {
    fs.writeFileSync(path.join(dir, 'team/design/B-20991231-01.md'), `# Another\n\nPart ${n}.\n`);
    kit('loop', 'log', '--note', `Wrote part ${n} of another design.`, '--done', 'quiet');
  }
  assert.match(kit('brief'), stuckOnDesigned);
});

test('a bet at designed: two cycles of only inbox churn on it still go stuck', async () => {
  const { kit, id } = await designedBet();
  for (const n of [1, 2, 3]) {
    const item = kit('inbox', 'add', `${id}: check the rounding (${n})`, '--kind', 'bug').match(/I-\d{8}-\d\d/)[0];
    kit('inbox', 'done', item, '--note', 'checked');
    kit('loop', 'log', '--note', `Checked the rounding (${n}).`, '--done', 'quiet');
    kit('commit', '-m', `${id}: checked the rounding (${n})`);
  }
  assert.match(kit('brief'), stuckOnDesigned);
});

// I-20261220-84: play's silent driver ran 4 paid quiet cycles with no stop, because a cycle that logs no row is not
// counted. kit run logs it as a quiet tick on the top row, and it counts toward stuck
test('a silent driver (a cycle that writes no loop row) stops after 2 cycles with the stuck refusal', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir, kit } = await newProject({ bet: true });
  const runs = path.join(dir, 'runs');
  fs.writeFileSync(path.join(dir, 'cycle.cjs'), `require('fs').appendFileSync(${JSON.stringify(runs)}, 'x');\n`);
  const kitRun = () => spawnSync(process.execPath, [CLI, 'run', '--cycles', '4'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  // the first run stops at its quiet cycle, as a cycle that logged quiet stops it
  const q = kitRun();
  assert.equal(q.status, 0, q.stdout + q.stderr);
  assert.match(q.stdout, /^stopped: the cycle was quiet: the cycle logged nothing$/m, q.stdout + q.stderr);
  assert.equal(fs.readFileSync(runs, 'utf8').length, 1);
  // I-20261220-90: the second quiet cycle makes the team stuck, and rings it: that run says stuck, not quiet, and
  // exits non-zero, as every later refusal does
  const second = kitRun();
  assert.equal(fs.readFileSync(runs, 'utf8').length, 2);
  assert.notEqual(second.status, 0, second.stdout + second.stderr);
  assert.match(second.stdout, /^told the owner \(desktop\): The team is stuck: /m, second.stdout);
  assert.match(second.stdout, /^stopped: the team is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d idea: Split a bill.*\(last cycle: the cycle logged nothing\)\. Tell the team what to do in \/ask\.$/m, second.stdout);
  assert.doesNotMatch(second.stdout, /the cycle was quiet/, second.stdout);
  const r = kitRun();
  assert.notEqual(r.status, 0, r.stdout + r.stderr);
  assert.equal(fs.readFileSync(runs, 'utf8').length, 2, 'two cycles ran, then it stopped');
  assert.match(r.stdout, /^stopped: the team is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d idea: Split a bill.*\(last cycle: the cycle logged nothing\)\. Tell the team what to do in \/ask\.$/m, r.stdout);
  const ticks = fs.readFileSync(path.join(dir, 'team/ledger/loop.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(ticks.map((t) => [t.loop, t.note, t.done]), [['make', 'the cycle logged nothing', ['quiet']], ['make', 'the cycle logged nothing', ['quiet']]]);
  assert.match(ticks[0].top.what, /idea: Split a bill/);
  assert.match(kit('brief'), stuckOnBet);
});

// I-20261220-87: kit run started a paid cycle on every call while its failed-run stop held, so a driver that kept
// failing got a new failing cycle each time cron called (the owner heard only once)
test('a failing driver: three kit run calls run exactly one cycle; the second and third are refused, naming the stop and how it clears', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir } = await newProject({ bet: true });
  const runs = path.join(dir, 'runs');
  fs.writeFileSync(path.join(dir, 'cycle.cjs'), `require('fs').appendFileSync(${JSON.stringify(runs)}, 'x');\nconsole.log('API Error: 402 Insufficient Balance');\nprocess.exit(1);\n`);
  const kitRun = () => spawnSync(process.execPath, [CLI, 'run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  const first = kitRun();
  assert.notEqual(first.status, 0);
  assert.equal(fs.readFileSync(runs, 'utf8').length, 1);
  for (const n of [2, 3]) {
    const r = kitRun();
    assert.notEqual(r.status, 0, `call ${n}`);
    assert.match(r.stdout, REFUSED, `call ${n}: ${r.stdout}${r.stderr}`);
    assert.equal(fs.readFileSync(runs, 'utf8').length, 1, `call ${n} ran no cycle`);
  }
});

// I-87, the lead's decision: an owner who topped up resumes with ./kit run --retry; cron's plain kit run keeps refusing
// I-89: and it names when the team tries again on its own
const REFUSED = /^stopped: headless runs are stopped: node cycle\.cjs failed: API Error: 402 Insufficient Balance\. Top up or check the provider account: the team tries again on its own at \d\d:\d\d\. To try now: \.\/kit run --retry \(or log a cycle in an open session, or name another driver in team\/config\.json\)\.$/m;
const RETRY_FAILED = /^the retry failed: headless runs stay stopped, and the owner was told before; the team tries again on its own at \d\d:\d\d$/m;
async function failedDriver() {
  const { spawnSync } = await import('node:child_process');
  const p = await newProject({ bet: true, git: true });
  const runs = path.join(p.dir, 'runs');
  // a driver that works does work (a commit), so its cycles are no quiet ticks that go stuck (I-90)
  const driver = (ok) => fs.writeFileSync(path.join(p.dir, 'cycle.cjs'), `require('fs').appendFileSync(${JSON.stringify(runs)}, 'x');\n${ok ? COMMITS_WORK : "console.log('API Error: 402 Insufficient Balance');\nprocess.exit(1);"}\n`);
  const kitRun = (...a) => spawnSync(process.execPath, [CLI, 'run', ...a], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: p.dir } });
  const count = () => (fs.existsSync(runs) ? fs.readFileSync(runs, 'utf8').length : 0);
  driver(false);
  assert.match(kitRun().stdout, /^told the owner \(desktop\): Headless runs stopped: node cycle\.cjs failed: API Error: 402/m);
  const plain = kitRun();
  assert.match(plain.stdout, REFUSED, plain.stdout + plain.stderr);
  assert.equal(count(), 1);
  return { ...p, driver, kitRun, count };
}

test('--retry on a driver that works again: the probe runs and clears the stop, and the next plain kit run starts a cycle', async () => {
  const { kit, driver, kitRun, count } = await failedDriver();
  driver(true);
  const r = kitRun('--retry', '--cycles', '2');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(count() >= 2, 'the probe ran');
  assert.doesNotMatch(kit('brief'), /Loop is stopped/);
  const before = count();
  const next = kitRun();
  assert.equal(next.status, 0, next.stdout + next.stderr);
  assert.equal(count(), before + 1, 'the next plain kit run starts a cycle');
});

test('--retry on a driver that still fails: exactly one cycle, the stop stays, the owner is not rung again, and the line says so', async () => {
  const { kit, kitRun, count } = await failedDriver();
  const r = kitRun('--retry', '--cycles', '3');
  assert.notEqual(r.status, 0);
  assert.equal(count(), 2, 'exactly one probe cycle');
  assert.match(r.stdout, RETRY_FAILED, r.stdout);
  assert.doesNotMatch(r.stdout, /^told the owner/m, 'not rung twice');
  assert.match(kit('brief'), /Loop is stopped: node cycle\.cjs failed: API Error: 402/);
  assert.match(kitRun().stdout, REFUSED, 'plain kit run still refuses');
  assert.equal(count(), 2);
});

// review a26f14986d06fab3: a failed probe records its own line in the stop, still with no second ring
test('a failed probe with a new failure line: the stop shows the new line, and the owner is not rung for it', async () => {
  const { dir, kit, kitRun, count } = await failedDriver();
  fs.writeFileSync(path.join(dir, 'cycle.cjs'), `require('fs').appendFileSync(${JSON.stringify(path.join(dir, 'runs'))}, 'x');\nconsole.log('API Error: 429 rate limited');\nprocess.exit(1);\n`);
  const r = kitRun('--retry');
  assert.equal(count(), 2);
  assert.match(r.stdout, RETRY_FAILED, r.stdout);
  assert.doesNotMatch(r.stdout, /^told the owner/m);
  assert.match(kit('brief'), /Loop is stopped: node cycle\.cjs failed: API Error: 429 rate limited\./);
  const plain = kitRun();
  assert.match(plain.stdout, /^stopped: headless runs are stopped: node cycle\.cjs failed: API Error: 429 rate limited\. /m, plain.stdout);
  assert.doesNotMatch(plain.stdout, /^told the owner/m, 'the probe\'s line was never rung');
  assert.equal(count(), 2);
});

// review a26f14986d06fab3: "never started" is a flag recorded when the spawn itself fails, not the end of the text
test('a paid driver failure whose output ends "was not found" is held like any other', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir } = await newProject({ bet: true });
  const runs = path.join(dir, 'runs');
  fs.writeFileSync(path.join(dir, 'cycle.cjs'), `require('fs').appendFileSync(${JSON.stringify(runs)}, 'x');\nconsole.log('the split fixture was not found');\nprocess.exit(1);\n`);
  const kitRun = () => spawnSync(process.execPath, [CLI, 'run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir } });
  kitRun();
  for (const n of [2, 3]) {
    const r = kitRun();
    assert.match(r.stdout, /^stopped: headless runs are stopped: node cycle\.cjs failed: the split fixture was not found\. /m, `call ${n}: ${r.stdout}`);
  }
  assert.equal(fs.readFileSync(runs, 'utf8').length, 1, 'one paid cycle');
});

test('the help says --retry is the owner\'s one-off after a fix, not for cron', async () => {
  const { execFileSync } = await import('node:child_process');
  const help = execFileSync(process.execPath, [CLI, 'help'], { encoding: 'utf8', timeout: 120000 });
  assert.match(help, /^ {2}kit run \[--cycles N\] \[--dry-run\] \[--budget USD\] \[--retry\] .*--retry: the owner's one-off after fixing a failed run, not for cron/m, help);
});

// I-20261220-89: one transient API error stopped unattended runs until the owner typed a command, which the owner on
// a phone cannot. After a failed run plain kit run tries again on its own, 1h after the failure, then 2h, 4h, and
// every 8h. Time is KIT_NOW (honoured only under the test runner): no test sleeps
const T0 = Date.parse('2001-02-03T09:00:00Z');
const at = (min) => new Date(T0 + min * 60000).toISOString();
const hhmm = (min) => new Date(T0 + min * 60000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('a transient failure, then a driver that works: after the first backoff plain kit run resumes on its own, no owner action, no second ring; meanwhile the portal lists the stop under Waiting for you', async () => {
  const { spawnSync } = await import('node:child_process');
  const { dir, kit } = await newProject({ bet: true, git: true });
  const runs = path.join(dir, 'runs');
  const driver = (ok) => fs.writeFileSync(path.join(dir, 'cycle.cjs'), `require('fs').appendFileSync(${JSON.stringify(runs)}, 'x');\n${ok ? COMMITS_WORK : "console.log('API Error: 529 Overloaded');\nprocess.exit(1);"}\n`);
  const count = () => (fs.existsSync(runs) ? fs.readFileSync(runs, 'utf8').length : 0);
  const kitRun = (min) => spawnSync(process.execPath, [CLI, 'run'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: dir, KIT_NOW: at(min) } });
  driver(false);
  const first = kitRun(0);
  assert.notEqual(first.status, 0);
  assert.match(first.stdout, new RegExp(`^told the owner \\(desktop\\): Headless runs stopped: node cycle\\.cjs failed: API Error: 529 Overloaded\\. Top up or check the provider account: the team tries again on its own at ${esc(hhmm(60))}\\.`, 'm'), first.stdout);
  const html = fs.readFileSync(path.join(dir, '.kit/state/portal/index.html'), 'utf8');
  assert.match(html, /Waiting for you \(1\)/, html);
  assert.ok(html.includes(`Headless runs stopped after an error at ${hhmm(0)}`), html);
  assert.ok(html.includes(`the team tries again on its own at ${hhmm(60)}`), html);
  assert.doesNotMatch(html, /Nothing waits for you/);
  driver(true); // the provider recovers; the owner does nothing
  const wait = kitRun(30);
  assert.notEqual(wait.status, 0);
  assert.match(wait.stdout, new RegExp(`^stopped: headless runs are stopped: node cycle\\.cjs failed: API Error: 529 Overloaded\\. Top up or check the provider account: the team tries again on its own at ${esc(hhmm(60))}\\. To try now: \\./kit run --retry`, 'm'), wait.stdout);
  assert.equal(count(), 1, 'inside the wait no cycle');
  const back = kitRun(60);
  assert.equal(back.status, 0, back.stdout + back.stderr);
  assert.equal(count(), 2, 'the team tried again on its own');
  assert.doesNotMatch(back.stdout, /^told the owner/m, 'no second ring');
  assert.doesNotMatch(back.stdout, /stopped|retry|FAILED/, back.stdout);
  assert.doesNotMatch(kit('brief'), /Loop is stopped|headless runs stopped/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, '.kit/state/portal/index.html'), 'utf8'), /Headless runs stopped after an error/);
  assert.equal(kitRun(70).status, 0, 'and the next plain kit run starts a cycle');
  assert.equal(count(), 3);
});

test('a driver that keeps failing, kit run every 10 minutes for 24h: the failure and 5 probes (at 1h, 3h, 7h, 15h, 23h), 6 paid runs in all, and one ring', async () => {
  const { dir } = await newProject({ bet: true });
  const runs = path.join(dir, 'runs');
  fs.writeFileSync(path.join(dir, 'cycle.cjs'), `require('fs').appendFileSync(${JSON.stringify(runs)}, 'x');\nconsole.log('API Error: 402 Insufficient Balance');\nprocess.exit(1);\n`);
  const count = () => (fs.existsSync(runs) ? fs.readFileSync(runs, 'utf8').length : 0);
  const run = await import('../lib/run.mjs');
  process.env.KIT_ROOT = dir;
  try {
    const paid = [];
    const rang = [];
    for (let min = 0; min <= 24 * 60; min += 10) {
      process.env.KIT_NOW = at(min);
      const n = count();
      const r = await run.run();
      if (count() > n) paid.push(min / 60);
      if (r.told?.length) rang.push(min / 60);
      assert.notEqual(r.ok, true, `at ${min} min nothing worked`);
    }
    assert.deepEqual(paid, [0, 1, 3, 7, 15, 23], 'the failure, then probes 1h, 2h, 4h, 8h and 8h apart');
    assert.deepEqual(rang, [0], 'the first ring stands: no probe rings again');
  } finally {
    process.env.KIT_ROOT = tmp;
    delete process.env.KIT_NOW;
  }
});

// I-20261220-93: a cycle that logs a stage it did not do was never idle, so make's claim-only stub ran 12 paid cycles
// over 4 kit run calls on 2.9.11. Four stub drivers through kit run, as make's fixture (each prints a driver's success
// result line), on a bet at designed: only what moved() counts is movement
const STUB_OK = `console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'stub', total_cost_usd: 0.01 }));`;
async function stubbed(body) {
  const { spawnSync } = await import('node:child_process');
  const p = await designedBet();
  fs.mkdirSync(path.join(p.dir, 'team/design'), { recursive: true });
  const doc = `team/design/${p.id}.md`;
  const kitJs = `const { execFileSync } = require('child_process');\nconst fs = require('fs');\nconst kit = (...a) => execFileSync(process.execPath, [${JSON.stringify(CLI)}, ...a], { timeout: 120000, stdio: 'ignore' });\nfs.appendFileSync(${JSON.stringify(path.join(p.dir, 'runs'))}, 'x');\nconst doc = ${JSON.stringify(doc)};\nconst id = ${JSON.stringify(p.id)};\n`;
  fs.writeFileSync(path.join(p.dir, 'cycle.cjs'), `${kitJs}${body}\n${STUB_OK}\n`);
  const count = () => (fs.existsSync(path.join(p.dir, 'runs')) ? fs.readFileSync(path.join(p.dir, 'runs'), 'utf8').length : 0);
  // four calls of kit run --cycles 3, as make ran the fixture
  const calls = [1, 2, 3, 4].map(() => {
    const before = count();
    const r = spawnSync(process.execPath, [CLI, 'run', '--cycles', '3'], { encoding: 'utf8', timeout: 120000, env: { ...process.env, KIT_ROOT: p.dir } });
    return { ...r, cycles: count() - before };
  });
  return { ...p, calls, count };
}
const STUCK_RUN = /^stopped: the team is stuck: 2 cycles in a row could not move "B-\d{8}-\d\d designed: Split a bill/m;

test('stub: each cycle commits a line to the bet\'s own design doc and logs nothing: never stuck', async () => {
  const { kit, calls, count } = await stubbed("fs.appendFileSync(doc, `a real line ${Date.now()} ${Math.random()}\\n`);\nkit('commit', '-m', `${id}: the design`);");
  for (const [i, c] of calls.entries()) {
    assert.equal(c.status, 0, `call ${i + 1}: ${c.stdout}${c.stderr}`);
    assert.doesNotMatch(c.stdout, /stuck/, `call ${i + 1}: ${c.stdout}`);
  }
  assert.equal(count(), 4, 'one cycle a call, each stopped at its quiet tick');
  assert.doesNotMatch(kit('brief'), stuckOnDesigned);
});

test('stub: each cycle edits the bet\'s design doc, never commits, logs nothing: stuck after 2 idle cycles', async () => {
  const { kit, calls, count } = await stubbed("fs.appendFileSync(doc, `an edit ${Date.now()} ${Math.random()}\\n`);");
  assert.equal(count(), 2, 'two cycles, then the stop');
  const stuck = calls.findIndex((c) => STUCK_RUN.test(c.stdout));
  assert.equal(stuck, 1, calls.map((c) => c.stdout).join('\n---\n'));
  assert.notEqual(calls[1].status, 0);
  for (const c of calls.slice(2)) assert.equal(c.cycles, 0, c.stdout);
  assert.match(kit('brief'), stuckOnDesigned);
});

test('stub: each cycle changes nothing and logs --done design: stuck after 2 cycles (I-20261220-93)', async () => {
  const { kit, calls, count } = await stubbed("kit('loop', 'log', '--note', `${id}: worked on the design`, '--done', 'design', '--next', `/design ${id}`);");
  assert.equal(calls[0].cycles, 2, calls[0].stdout);
  assert.notEqual(calls[0].status, 0, calls[0].stdout);
  assert.match(calls[0].stdout, STUCK_RUN, calls[0].stdout);
  for (const c of calls.slice(1)) {
    assert.equal(c.cycles, 0, c.stdout);
    assert.notEqual(c.status, 0);
  }
  assert.equal(count(), 2, 'two paid cycles in all, not 12');
  assert.match(kit('brief'), stuckOnDesigned);
});

test('the known trap (B-20261220-19): each cycle commits a one-line flip of the bet\'s design doc and logs nothing: not stuck today', async () => {
  const { kit, calls, count } = await stubbed("const t = fs.existsSync(doc) ? fs.readFileSync(doc, 'utf8') : '# design\\nstate: a\\n';\nfs.writeFileSync(doc, t.includes('state: a') ? t.replace('state: a', 'state: b') : t.replace('state: b', 'state: a'));\nkit('commit', '-m', `${id}: design`);");
  const trap = 'a one-byte churn commit still counts as movement; when this starts failing, the trap is closed (B-20261220-19) and this test should flip to expect stuck';
  for (const c of calls) assert.doesNotMatch(c.stdout, /stuck/, `${trap}\n${c.stdout}`);
  assert.equal(count(), 4, trap);
  assert.doesNotMatch(kit('brief'), stuckOnDesigned, trap);
});
