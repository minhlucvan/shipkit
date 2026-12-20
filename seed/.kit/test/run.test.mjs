// A run is billed what it really cost: Claude models at the figure Claude Code reports, any other model (DeepSeek
// through an Anthropic-compatible endpoint) from team/config.json "prices" and its token usage. Measured: Claude
// Code logged a DeepSeek cycle at $1.67 that cost $0.0375 (decision 003, bench 202612192236).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, test } from 'node:test';

let tmp;
const setConfig = (c) => fs.writeFileSync(path.join(tmp, 'team/config.json'), JSON.stringify({ name: 'r', ...c }));
const report = (model, usage, total = 1.67) =>
  `{"type":"result","subtype":"success","is_error":false,"duration_ms":60000,"total_cost_usd":${total},"session_id":"s1",` +
  `"usage":{"input_tokens":1,"output_tokens":1},"modelUsage":${JSON.stringify({ [model]: { ...usage, costUSD: total } })},"result":"done"}`;
const DEEPSEEK = { inputTokens: 100000, outputTokens: 10000, cacheReadInputTokens: 1000000, cacheCreationInputTokens: 0 };

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-run-'));
  fs.mkdirSync(path.join(tmp, 'team'), { recursive: true });
  setConfig({});
  process.env.KIT_ROOT = tmp;
});

test('a DeepSeek run is billed from the default prices and its tokens, not total_cost_usd', async () => {
  const { parseClaude } = await import('../lib/run.mjs');
  setConfig({}); // a project config with no "prices" key keeps working on the kit's defaults
  const r = parseClaude(report('deepseek-flash[1m]', DEEPSEEK));
  // deepseek-flash [0.3, 1.2, 0.006] USD per million (team/tools/deepseek.mjs PRICES, api-docs.deepseek.com, 2026-12-20)
  assert.equal(r.usd, 0.048);
  assert.equal(r.model, 'deepseek-flash[1m]');
});

test('a project prices its own models in team/config.json "prices"', async () => {
  const { parseClaude } = await import('../lib/run.mjs');
  setConfig({ prices: { 'deepseek-flash': [0.6, 2.4, 0.012] } });
  assert.equal(parseClaude(report('deepseek-flash', DEEPSEEK)).usd, 0.096);
  setConfig({});
});

test('a Claude run is billed as before, from the reported total', async () => {
  const { parseClaude } = await import('../lib/run.mjs');
  const r = parseClaude(report('claude-opus-5-5', DEEPSEEK, 0.42));
  assert.equal(r.usd, 0.42);
  assert.equal(r.note ?? '', '');
});

test('a non-Claude model with no price says so, never silently at Claude prices', async () => {
  const { parseClaude } = await import('../lib/run.mjs');
  const r = parseClaude(report('mystery-1', DEEPSEEK));
  assert.match(r.note || '', /not priced: mystery-1/);
  assert.match(r.note || '', /team\/config\.json "prices"/);
  assert.notEqual(r.usd, 0); // never logged as free: the reported figure stays, flagged by the note
});

test('a report with no per-model usage keeps the reported total and says so', async () => {
  const { parseClaude } = await import('../lib/run.mjs');
  const bare = '{"type":"result","subtype":"success","is_error":false,"total_cost_usd":1.67,"usage":{"input_tokens":1}}';
  // a DeepSeek run that died on a 402 (bench 202612200101): its model is not Claude, so no "Claude prices" label
  const r = parseClaude(bare, undefined, 'deepseek-flash');
  assert.equal(r.usd, 1.67);
  assert.equal(r.note, 'no per-model usage in the run report: logged at the reported total');
  assert.equal(r.model, 'deepseek-flash', 'the configured model, when the report names none');
  assert.equal(parseClaude(bare).note, 'no per-model usage in the run report: logged at the reported total', 'model unknown: neutral');
  // only a model known to be Claude gets the label
  assert.equal(parseClaude(bare, undefined, 'claude-opus-5-5').note, 'no per-model usage in the run report: logged at the reported total, Claude prices');
});

test('a non-Claude row re-prices from its own token fields: they are the sums of what it priced', async () => {
  const { parseClaude } = await import('../lib/run.mjs');
  // as Claude Code reports it (checked on a real run with a subagent, 2026-12-20): top-level "usage" is only part of
  // the run, "modelUsage" holds every call (main loop, subagents) and its costUSD sums to total_cost_usd
  const r = parseClaude(JSON.stringify({
    type: 'result', subtype: 'success', is_error: false, total_cost_usd: 9,
    usage: { input_tokens: 2, output_tokens: 15, cache_read_input_tokens: 43186, cache_creation_input_tokens: 0 },
    modelUsage: {
      'deepseek-flash[1m]': { inputTokens: 80000, outputTokens: 60000, cacheReadInputTokens: 5000000, cacheCreationInputTokens: 20000, costUSD: 6 },
      'deepseek-flash': { inputTokens: 6480, outputTokens: 25200, cacheReadInputTokens: 2170432, cacheCreationInputTokens: 0, costUSD: 3 },
    },
  }));
  assert.deepEqual([r.tokensIn, r.tokensOut, r.cacheRead, r.cacheWrite], [86480, 85200, 7170432, 20000]);
  // deepseek-flash [0.3, 1.2, 0.006, 0.3] (seed/.kit/lib/store.mjs DEFAULT_CONFIG.prices)
  const repriced = (r.tokensIn * 0.3 + r.tokensOut * 1.2 + r.cacheRead * 0.006 + r.cacheWrite * 0.3) / 1e6;
  assert.equal(r.usd, +repriced.toFixed(6));
});
