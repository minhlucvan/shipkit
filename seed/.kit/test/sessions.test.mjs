// An open session's spend is booked to the bet in progress only when there is exactly one. With several in progress
// (wip > 1, one session coordinating parallel work) there is no way to tell which bet a turn worked on, so the spend
// goes to no bet, stage 'loop', and says so: never to whichever bet happens to be listed first.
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
const msg = (id) => JSON.stringify({ type: 'assistant', message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 1000000 } } });

/** A make session that spent $4 (1M input on claude-opus-5-5), with these bets on the board. */
function scene(session, bets) {
  put('team/bets/bets.jsonl', jsonl(bets));
  put('team/ledger/tools.jsonl', jsonl([{ session, run: 'session', tool: 'Bash' }]));
  put('.kit/state/roles.json', JSON.stringify({ [session]: 'make' }));
  fs.writeFileSync(path.join(process.env.KIT_TRANSCRIPTS, `${session}.jsonl`), msg(`${session}-m1`));
}

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-sessions-'));
  put('team/config.json', JSON.stringify({ name: 's' }));
  process.env.KIT_ROOT = tmp;
  process.env.KIT_TRANSCRIPTS = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-sessions-tx-'));
});

test('with one bet in progress, a make session is booked to that bet', async () => {
  const sessions = await import('../lib/sessions.mjs');
  scene('S1', [{ id: 'B-20261220-01', title: 'one', stage: 'building' }]);
  // a project that prices only DeepSeek keeps the kit's Claude prices: "prices" merges key by key
  put('team/config.json', JSON.stringify({ name: 's', prices: { 'deepseek-flash': [0.6, 2.4, 0.012, 0.6] } }));
  const [row] = sessions.sync();
  assert.equal(row.usd, 4, 'claude-opus-5-5 still priced at the default $4 per million input');
  put('team/config.json', JSON.stringify({ name: 's' }));
  assert.equal(row.bet, 'B-20261220-01');
  assert.equal(row.stage, 'build');
});

test('with several bets in progress, session spend goes to no bet, stage loop, and says so', async () => {
  const sessions = await import('../lib/sessions.mjs');
  scene('S2', [
    { id: 'B-20261220-01', title: 'one', stage: 'building' },
    { id: 'B-20261220-02', title: 'two', stage: 'reviewed' },
  ]);
  const [row] = sessions.sync();
  assert.equal(row.usd, 4);
  assert.equal(row.bet || '', '');
  assert.equal(row.stage, 'loop');
  assert.match(row.note, /several bets in progress: not split/);
  assert.deepEqual(sessions.sync(), [], 'the noted row still counts as logged: nothing booked twice');
});
