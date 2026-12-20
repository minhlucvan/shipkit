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
  said(`${d.id} no, not now`);
  await outbox.decide(d.id, 'denied', { viaChat: true, quote: `${d.id} no, not now`, relay: 'ask', note: 'not now' });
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

// B-20261220-16. The bench 202612200219-tip-split-claude (its outbox, cycles 11 to 14): the owner approved the kickoff
// "go with A", the loop closed it with `outbox done`, and the closing row's status "done" was read as "came back done:
// rework the proposal". A second kickoff request, approved and closed the same way, was misread the same way.
// Each case replays that sequence through the outbox in its own project, so the shared one above is left as it was.
const PACK = '## The ask\n\nSign off.\n\n## Problem\n\nbills are split by hand\n\n## Evidence\n\n[research](../research/kickoff.md)\n\n## Options\n\n### A\n\ncalculator\n\n### B\n\nshared tab\n\n## Recommendation\n\nA\n\n## Cost\n\n$12 for milestone 1\n\n## Milestone 1\n\na calculator on your phone\n';
const OPTIONS = ['go with A', 'go with B', 'change: <what>'];
async function inProject(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-kickoff-'));
  const w = (p, s) => {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), s);
  };
  w('team/config.json', '{"name":"k"}');
  w('product/brief.md', '# Brief\n\nsplit a bill fairly\n');
  w('team/research/kickoff.md', '# Research\n');
  w('team/packs/kickoff.md', PACK);
  process.env.KIT_ROOT = dir;
  try {
    return await fn(w);
  } finally {
    process.env.KIT_ROOT = tmp;
  }
}
// the owner decides a request in their own words, then the loop closes it: the bench's three rows per request
async function decideAndClose(outbox, id, status, words, { note = '', closing = '' } = {}) {
  said(`${id} ${words}`);
  await outbox.decide(id, status, { viaChat: true, quote: `${id} ${words}`, relay: 'ask', answer: words, note });
  outbox.done(id, { note: closing });
}

test('a closed kickoff stays signed off: approved "go with A", then outbox done (the bench\'s R-01)', () => inProject(async () => {
  const kickoff = await lib('kickoff');
  const outbox = await lib('outbox');
  const r = outbox.add('Kickoff: our proposal', { kind: 'kickoff', pack: 'team/packs/kickoff.md', options: OPTIONS, recommend: 'go with A' });
  await decideAndClose(outbox, r.id, 'approved', 'go with A', { note: "bench owner: the team's pick", closing: 'Owner chose A; specialists being filled; milestone 1 starting' });
  assert.equal(outbox.get(r.id).decision, 'approved');
  assert.equal(kickoff.status([]).signoff, 'signed off', 'the owner approved it; closing the request is not a rework');
  assert.equal(kickoff.signedOff([]), true);
  assert.deepEqual(kickoff.tasks([]), []);
}));

test('a closed kickoff stays signed off when it was refiled: R-01, a concepts request, then R-03, each approved and done', () => inProject(async (w) => {
  const kickoff = await lib('kickoff');
  const outbox = await lib('outbox');
  const r1 = outbox.add('Kickoff: our proposal', { kind: 'kickoff', pack: 'team/packs/kickoff.md', options: OPTIONS, recommend: 'go with A' });
  await decideAndClose(outbox, r1.id, 'approved', 'go with A', { closing: 'Owner chose A; specialists being filled; milestone 1 starting' });
  w('team/packs/B-20261220-01-concepts.md', PACK);
  const r2 = outbox.add('Which direction?: Four-person split to the cent', { kind: 'concepts', bet: 'B-20261220-01', pack: 'team/packs/B-20261220-01-concepts.md', options: ['1: Calculator dark', '2: Receipt light'], recommend: '1: Calculator dark' });
  await decideAndClose(outbox, r2.id, 'approved', '1: Calculator dark');
  const r3 = outbox.add('Kickoff: confirm go with A', { kind: 'kickoff', pack: 'team/packs/kickoff.md', options: OPTIONS, recommend: 'go with A' });
  await decideAndClose(outbox, r3.id, 'approved', 'go with A', { closing: 'Owner chose go with A; kickoff signed off, proceeding to advance B-20261220-01.' });
  assert.equal(kickoff.status([]).signoff, 'signed off');
  assert.equal(kickoff.signedOff([]), true);
}));

test('a kickoff the owner sent back with their words still reads rework, open or closed', () => inProject(async () => {
  const kickoff = await lib('kickoff');
  const outbox = await lib('outbox');
  const r = outbox.add('Kickoff: our proposal', { kind: 'kickoff', pack: 'team/packs/kickoff.md', options: OPTIONS, recommend: 'go with A' });
  said(`${r.id} change: one payer only, no groups`);
  await outbox.decide(r.id, 'denied', { viaChat: true, quote: `${r.id} change: one payer only, no groups`, relay: 'ask', note: 'one payer only, no groups' });
  assert.equal(kickoff.signedOff([]), false);
  assert.match(kickoff.status([]).signoff, /rework the proposal with their words/);
  outbox.done(r.id);
  assert.equal(kickoff.signedOff([]), false, 'closing a rejection does not sign it off');
  assert.match(kickoff.status([]).signoff, /rework/);
}));

test('a closed kickoff stays signed off for the gate: bet advance designed to building succeeds after approve and done', () => inProject(async (w) => {
  const kickoff = await lib('kickoff');
  const outbox = await lib('outbox');
  const bets = await lib('bets');
  const r = outbox.add('Kickoff: our proposal', { kind: 'kickoff', pack: 'team/packs/kickoff.md', options: OPTIONS, recommend: 'go with A' });
  await decideAndClose(outbox, r.id, 'approved', 'go with A', { closing: 'Owner chose A; milestone 1 starting' });
  w('product/journeys/split.md', '# Split\n\nGiven a bill of $40 and four people\nWhen I enter them\nThen each pays $10\n');
  const b = bets.create('Split a bill', { size: 'S', problem: 'friends split bills by hand (the brief)', journey: 'split' });
  bets.score(b.id, { reach: 4, impact: 1, confidence: 0.3, costUsd: 2, sources: 'the brief', evidence: 'opinion' });
  bets.set(b.id, { ui: 'none', doneWhen: 'npm test' });
  bets.advance(b.id);
  bets.advance(b.id);
  assert.equal(bets.get(b.id).stage, 'designed');
  bets.advance(b.id);
  assert.equal(bets.get(b.id).stage, 'building');
  assert.equal(kickoff.signedOff(bets.all()), true);
}));

// I-74: the owner's word is a whole message they typed, long enough to stand alone, never a piece of one
test('a quote that is a fragment of an owner message is refused, inbox and outbox, and nothing is written', () => {
  said('we should ship the signup page today, all three steps');
  const add = kit('inbox', 'add', 'ship the signup page', '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', 'ship the signup page', '--relay', 'ask');
  assert.notEqual(add.status, 0, add.stdout);
  assert.match(add.stderr, /is not a whole message the owner typed/);
  assert.doesNotMatch(kit('inbox', 'list', '--all').stdout, /ship the signup page/);
  const id = kit('outbox', 'add', 'Signup: ship it?', '--kind', 'direction', '--detail', 'd', '--option', 'yes', '--option', 'no', '--recommend', 'yes').stdout.match(/R-\d{8}-\d\d/)[0];
  const ok = kit('outbox', 'approve', id, '--via-chat', '--quote', 'ship the signup page today', '--relay', 'ask');
  assert.notEqual(ok.status, 0, ok.stdout);
  assert.match(ok.stderr, /is not a whole message the owner typed/);
  assert.equal(JSON.parse(kit('outbox', 'show', id).stdout).status, 'open');
  kit('outbox', 'withdraw', id, '--note', 'test done');
});

test('a quote shorter than a sentence (3 words, 12 characters) is refused, even as a whole owner message', () => {
  for (const words of ['ship it', 'go with A']) {
    said(words);
    const r = kit('inbox', 'add', words, '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', words, '--relay', 'ask');
    assert.notEqual(r.status, 0, r.stdout);
    assert.match(r.stderr, /too short to stand as the owner's word: at least 3 words and 12 characters/);
  }
  assert.doesNotMatch(kit('inbox', 'list', '--all').stdout, /\] (ship it|go with A)$/m);
});

// the lead's call on I-74: a short reply ("go", "yes") stands only as the latest message of the ask session relaying it
function relayFrom(session, command) {
  const hook = path.join(SEED, '.kit', 'hooks', 'guard.mjs');
  const call = (c) => spawnSync('node', [hook], { input: JSON.stringify({ session_id: session, tool_name: 'Bash', tool_input: { command: c } }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: tmp, KIT_RUN: '', KIT_WORKER: '' } });
  assert.equal(call('./kit role ask').status, 0);
  const g = call(command);
  assert.equal(g.status, 0, g.stderr);
}

test('a short quote passes when it is the whole of the owner\'s latest message in the relaying ask session', () => {
  said('go', { session: 'ask-1' });
  relayFrom('ask-1', './kit inbox add "go" --kind feedback --source ask --via-chat --quote "go" --relay ask');
  const r = kit('inbox', 'add', 'go', '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', 'go', '--relay', 'ask');
  assert.equal(r.status, 0, r.stderr);
  const id = kit('outbox', 'add', 'Totals: bigger again?', '--kind', 'direction', '--detail', 'd', '--option', 'yes', '--option', 'no', '--recommend', 'yes').stdout.match(/R-\d{8}-\d\d/)[0];
  said('yes', { session: 'ask-1' });
  relayFrom('ask-1', `./kit outbox approve ${id} --via-chat --quote "yes" --relay ask`);
  const ok = kit('outbox', 'approve', id, '--via-chat', '--quote', 'yes', '--relay', 'ask');
  assert.equal(ok.status, 0, ok.stderr);
});

test('the same short text as an older message, or the latest of another session, keeps the 3-word, 12-character floor', () => {
  said('ok', { session: 'ask-2' });
  said('and make the totals bigger on phones', { session: 'ask-2' });
  relayFrom('ask-2', './kit inbox add "ok" --kind feedback --source ask --via-chat --quote "ok" --relay ask');
  const older = kit('inbox', 'add', 'ok', '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', 'ok', '--relay', 'ask');
  assert.notEqual(older.status, 0, older.stdout);
  assert.match(older.stderr, /too short to stand as the owner's word: at least 3 words and 12 characters/);
  said('fine', { session: 'other' });
  relayFrom('ask-2', './kit inbox add "fine" --kind feedback --source ask --via-chat --quote "fine" --relay ask');
  const other = kit('inbox', 'add', 'fine', '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', 'fine', '--relay', 'ask');
  assert.notEqual(other.status, 0, other.stdout);
  assert.match(other.stderr, /too short to stand as the owner's word/);
  assert.doesNotMatch(kit('inbox', 'list', '--all').stdout, /\] (ok|fine)$/m);
});

test('the ask path still records the owner\'s whole message, inbox and outbox (spacing at the ends trimmed)', () => {
  said('  please make the totals bigger on phones  ');
  const add = kit('inbox', 'add', 'please make the totals bigger on phones', '--kind', 'feedback', '--source', 'ask', '--via-chat', '--quote', 'please make the totals bigger on phones', '--relay', 'ask');
  assert.equal(add.status, 0, add.stderr);
  const row = JSON.parse(kit('inbox', 'list', '--all', '--json').stdout).find((r) => r.id === add.stdout.match(/I-\d{8}-\d\d/)[0]);
  assert.equal(row.by, 'owner (chat, relayed by ask)');
  const id = kit('outbox', 'add', 'Totals: bigger?', '--kind', 'direction', '--detail', 'd', '--option', 'yes', '--option', 'no', '--recommend', 'yes').stdout.match(/R-\d{8}-\d\d/)[0];
  said('yes, the bigger totals look right');
  const ok = kit('outbox', 'approve', id, '--via-chat', '--quote', 'yes, the bigger totals look right', '--relay', 'ask');
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(kit('outbox', 'show', id).stdout).decidedBy, 'owner (chat, relayed by ask)');
});
