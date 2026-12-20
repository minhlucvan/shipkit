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
  const door = path.join(tmp, '.kit/state/portal/bell.html');
  assert.match(lines[1], new RegExp(`open ${door.replace(/[.\\/]/g, '\\$&')}`));
  assert.match(fs.readFileSync(door, 'utf8'), /url=index\.html#R-20261220-01"/);
  assert.deepEqual(bell.bell({ items: [r], dir: '.kit/state/portal' }), [], 'never twice for the same thing');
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

test('each case says its line from the design table', async () => {
  const { ring } = await import('../lib/doorbell.mjs');
  const one = (r) => ring({ items: [r], rung: [] }).say;
  assert.equal(one(item('R-4', 'preview', 'The showroom')), 'Screens to look at before they are built: The showroom. Yes, or what to change.');
  assert.equal(one(item('R-5', 'direction', 'Connect a phone channel to the doorbell?', { recommend: 'not yet' })), 'Your call: Connect a phone channel to the doorbell? The team recommends: not yet.');
  assert.equal(one(item('R-6', 'external', 'Publish to npm')), 'Your call: Publish to npm.');
});

test('a bet held back by the judge, and nothing new in the outbox: no notification', async () => {
  const bell = await import('../lib/doorbell.mjs');
  assert.equal(bell.ring({ items: [], rung: [] }), null);
  assert.equal(bell.ring({ items: [item('R-1', 'release', 'Told already')], rung: ['R-1'] }), null);
  assert.equal(bell.ring({ items: [{ ...item('R-7', 'release', 'Decided'), status: 'approved' }], rung: [] }), null, 'only open requests need the owner');
  assert.deepEqual(bell.bell({ items: [], dir: '.kit/state/portal' }), []);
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
  assert.match(fs.readFileSync(path.join(tmp, '.kit/state/portal/bell.html'), 'utf8'), /url=index\.html#banner"/);
  assert.deepEqual(bell.bell({ items: [], dir: '.kit/state/portal' }), [], 'one ring per stop');
});
