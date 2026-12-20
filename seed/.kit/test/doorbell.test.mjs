// The doorbell (B-20261220-05): one desktop notification per new thing that waits for the owner.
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
const item = (id, kind, title, extra = {}) => ({ id, kind, title, status: 'open', ...extra });

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-bell-'));
  put('team/config.json', JSON.stringify({ name: 'd', budget: { perCycleUsd: 2, perDayUsd: 5 } }));
  process.env.KIT_ROOT = tmp;
});

test('one new release item: "Ready to try: <title>. The judge played it first." and its click opens that tile', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const r = item('R-20261220-01', 'release', 'Split a bill', { bet: 'B-20261220-01' });
  const got = bell.ring({ items: [r], rung: [] });
  assert.equal(got.say, 'Ready to try: Split a bill. The judge played it first.');
  assert.equal(got.land, '#R-20261220-01');
  assert.deepEqual(got.keys, ['R-20261220-01']);
  const lines = bell.bell({ items: [r], dir: '.kit/state/portal' });
  assert.equal(lines[0], got.say);
  const door = path.join(tmp, '.kit/state/portal/bell-R-20261220-01.html');
  assert.equal(lines[1], `open ${door}  (lands on #R-20261220-01)`);
  assert.match(fs.readFileSync(door, 'utf8'), /url=index\.html#R-20261220-01"/);
  assert.deepEqual(bell.bell({ items: [r], dir: '.kit/state/portal' }), [], 'never twice for the same thing');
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
  assert.equal(got.say, '2 things wait for you: 1 to look at, 1 to decide.');
  assert.ok(!got.say.includes('The old delivery'));
  assert.equal(got.land, '#turn');
  assert.deepEqual(got.keys, ['R-2', 'R-3']);
});

test('every outbox kind has its line from the design table; only true decisions say "Your call"', async () => {
  const { ring } = await import('../lib/doorbell.mjs');
  const { KINDS } = await import('../lib/outbox.mjs');
  const one = (kind, title, recommend = '') => ring({ items: [item('R-4', kind, title, { recommend })], rung: [] }).say;
  const lines = {
    release: [['Split a bill'], 'Ready to try: Split a bill. The judge played it first.'],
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
  assert.equal(several.say, '3 things wait for you: 2 to look at, 1 to decide.');
});

test('a bet held back by the judge, and nothing new in the outbox: no notification', async () => {
  const bell = await import('../lib/doorbell.mjs');
  assert.equal(bell.ring({ items: [], rung: [] }), null);
  assert.equal(bell.ring({ items: [item('R-1', 'release', 'Told already')], rung: ['R-1'] }), null);
  assert.equal(bell.ring({ items: [{ ...item('R-7', 'release', 'Decided'), status: 'approved' }], rung: [] }), null, 'only open requests need the owner');
  assert.deepEqual(bell.bell({ items: [], dir: '.kit/state/portal' }), []);
});

test('filings back to back ring once, naming the count; a single filing still rings', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const two = [item('R-20', 'direction', 'Name of the app', { recommend: 'Tally' }), item('R-21', 'external', 'Pay for a domain')];
  const first = bell.arm();
  const second = bell.arm();
  assert.deepEqual(bell.bell({ items: two, dir: '.kit/state/portal', token: first }), [], 'a later filing re-armed the bell');
  const lines = bell.bell({ items: two, dir: '.kit/state/portal', token: second });
  assert.equal(lines[0], '2 things wait for you: 2 to decide.');
  assert.match(lines[1], /bell-turn\.html  \(lands on #turn\)$/);
  const one = bell.arm();
  assert.equal(bell.bell({ items: [...two, item('R-22', 'release', 'Split a bill')], dir: '.kit/state/portal', token: one })[0], 'Ready to try: Split a bill. The judge played it first.');
});

test('the waiter rings after the wait, in its own process, when it is still the last one armed', async () => {
  const bell = await import('../lib/doorbell.mjs');
  const outbox = await import('../lib/outbox.mjs');
  const r = outbox.add('Pick a name', { kind: 'direction', detail: 'd', options: ['a', 'b'], recommend: 'a' });
  const [cmd, args] = bell.waiter(bell.arm(), 10);
  const { execFileSync } = await import('node:child_process');
  execFileSync(cmd, args, { env: { ...process.env, KIT_ROOT: tmp } });
  assert.ok(JSON.parse(fs.readFileSync(path.join(tmp, '.kit/state/notified.json'), 'utf8')).includes(r.id));
  assert.match(fs.readFileSync(path.join(tmp, `.kit/state/portal/bell-${r.id}.html`), 'utf8'), /Open the portal/);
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
  assert.match(html, /<div class="card stop" id="banner"><b>The team has stopped:<\/b> daily budget spent: \$15\.00 of \$15\.00\. It starts again tomorrow, or raise today's cap in team\/config\.json\.<\/div>/);
  assert.deepEqual((await run.run()).told, [], 'once');
});
