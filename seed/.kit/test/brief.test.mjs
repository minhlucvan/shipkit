// Dollars per accepted feature count every dollar spent, not only the dollars tagged to a bet: with several bets in
// progress, open-session spend is booked to no bet by design, and it still bought the accepted features.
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
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-brief-'));
  put('team/config.json', JSON.stringify({ name: 'b' }));
  put('team/bets/outbox.jsonl', jsonl([
    { id: 'O-1', kind: 'release', bet: 'B-20261220-01', title: 'one', decision: 'approved', decided: '2026-12-20T10:00:00Z' },
    { id: 'O-2', kind: 'release', bet: 'B-20261220-02', title: 'two', decision: 'approved', decided: '2026-12-20T11:00:00Z' },
  ]));
  const row = (usd, bet, extra = {}) => ({ ts: '2026-12-20T09:00:00Z', day: '2026-12-20', who: 'agent', stage: 'build', usd, ...(bet && { bet }), ...extra });
  put('team/ledger/cost.jsonl', jsonl([
    row(2, 'B-20261220-01'),
    row(1, 'B-20261220-02'),
    row(3, '', { stage: 'loop', note: 'open session (Claude Code transcript); several bets in progress: not split' }),
    { ts: '2026-12-20T09:00:00Z', day: '2026-12-20', who: 'owner', stage: 'review', minutes: 30 },
  ]));
  process.env.KIT_ROOT = tmp;
});

test('cost per accepted feature is all agent spend over the features accepted, booked to a bet or not', async () => {
  const brief = await import('../lib/brief.mjs');
  const ledger = await import('../lib/ledger.mjs');
  const s = brief.scorecard();
  assert.equal(s.accepted, 2);
  assert.equal(s.usdPerAccepted, 3, '($2 + $1 + $3 unbooked) / 2 accepted');
  assert.equal(ledger.spentOnBet('B-20261220-01'), 2, 'the per-bet view is unchanged');
});
