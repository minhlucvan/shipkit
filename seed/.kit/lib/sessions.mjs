// What the open Claude sessions in this team folder cost. `./kit run` logs each headless run from its own report;
// a session the owner opens (`/loop /cycle`, `/ask`) reports nothing, so its spend is read from Claude Code's
// transcripts (~/.claude/projects/<this folder>/<session>.jsonl, and its subagents) and priced from
// team/config.json "prices" (USD per million tokens). Only sessions the guard saw here as interactive
// (team/ledger/tools.jsonl, run "session") count, so a headless run is never counted twice. Each sync logs the
// growth since the last one as an agent cost row, so the daily budget and `./kit cost` see it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as bets from './bets.mjs';
import * as ledger from './ledger.mjs';
import { config, file, readLog, root } from './store.mjs';

export const NOTE = 'open session (Claude Code transcript)';
const STATE = () => file('.kit', 'state', 'sessions.json');

export function transcriptsDir() {
  if (process.env.KIT_TRANSCRIPTS) return process.env.KIT_TRANSCRIPTS;
  const base = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  return path.join(base, 'projects', root().replace(/[^A-Za-z0-9]/g, '-'));
}

/** The price of one model's usage, from "prices": [input, output, cache read] per million tokens. */
export function price(model, u, prices = config().prices || {}) {
  const key = Object.keys(prices).sort((a, b) => b.length - a.length).find((k) => String(model).startsWith(k));
  if (!key) return null;
  const [pin, pout, pread] = prices[key];
  const c = u.cache_creation || {};
  const w1h = c.ephemeral_1h_input_tokens ?? 0;
  const w5m = c.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens || 0) - w1h);
  const usd = ((u.input_tokens || 0) * pin + (u.output_tokens || 0) * pout + (u.cache_read_input_tokens || 0) * pread + w5m * pin * 1.25 + w1h * pin * 2) / 1e6;
  return u.speed === 'fast' ? usd * 2 : usd;
}

/** One transcript's cost: the last usage of each message (streamed parts repeat it), priced. */
export function costOf(text, prices) {
  const last = new Map();
  for (const line of text.split('\n')) {
    if (!line.includes('"usage"')) continue;
    try {
      const d = JSON.parse(line);
      const m = d.message;
      if (d.type === 'assistant' && m?.usage && m.id) last.set(m.id, m);
    } catch {}
  }
  let usd = 0;
  const unpriced = new Set();
  const models = {};
  for (const m of last.values()) {
    const p = price(m.model, m.usage, prices);
    if (p == null) {
      if (m.model && m.model !== '<synthetic>') unpriced.add(m.model);
      continue;
    }
    usd += p;
    models[m.model] = (models[m.model] || 0) + p;
  }
  return { usd, models, unpriced: [...unpriced] };
}

function files(dir, id) {
  const out = [path.join(dir, `${id}.jsonl`)];
  const sub = path.join(dir, id, 'subagents');
  if (fs.existsSync(sub)) for (const f of fs.readdirSync(sub)) if (f.endsWith('.jsonl')) out.push(path.join(sub, f));
  return out.filter((f) => fs.existsSync(f));
}

// a session's spend goes to its role, and make's and play's to the bet in progress and its stage
const STAGE_OF = { idea: 'research', researched: 'design', designed: 'build', building: 'build', reviewed: 'review', judged: 'test' };
function attribute(role) {
  if (!role) return { stage: 'loop' };
  const b = bets.all().find((x) => bets.IN_PROGRESS.includes(x.stage));
  if (role === 'lead' || role === 'ask' || !b) return { stage: 'loop', role };
  return { stage: role === 'play' ? 'test' : STAGE_OF[b.stage] || 'build', bet: b.id, role };
}

/** Log what the open sessions spent since the last sync. Returns the rows it wrote. */
export function sync() {
  const dir = transcriptsDir();
  if (!fs.existsSync(dir)) return [];
  const ids = new Set(readLog('team/ledger/tools.jsonl').filter((r) => r.run === 'session' && r.session).map((r) => r.session));
  if (!ids.size) return [];
  let state = {};
  try {
    state = JSON.parse(fs.readFileSync(STATE(), 'utf8'));
  } catch {}
  const prices = config().prices || {};
  const logged = {};
  for (const r of ledger.costRows()) if (r.note === NOTE && r.session) logged[r.session] = (logged[r.session] || 0) + (r.usd || 0);
  let roles = {};
  try {
    roles = JSON.parse(fs.readFileSync(file('.kit', 'state', 'roles.json'), 'utf8'));
  } catch {}
  const rows = [];
  for (const id of ids) {
    let total = 0;
    const models = {};
    const unpriced = new Set();
    for (const f of files(dir, id)) {
      const st = fs.statSync(f);
      let s = state[f];
      if (!s || s.size !== st.size || s.mtimeMs !== st.mtimeMs) {
        s = { size: st.size, mtimeMs: st.mtimeMs, ...costOf(fs.readFileSync(f, 'utf8'), prices) };
        state[f] = s;
      }
      total += s.usd;
      for (const [k, v] of Object.entries(s.models)) models[k] = (models[k] || 0) + v;
      for (const u of s.unpriced) unpriced.add(u);
    }
    const delta = total - (logged[id] || 0);
    if (delta < 0.005) continue;
    const model = Object.entries(models).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    const note = unpriced.size ? `${NOTE}; not priced: ${[...unpriced].join(', ')} (add to team/config.json "prices")` : NOTE;
    rows.push(ledger.logCost({ usd: Number(delta.toFixed(4)), ...attribute(roles[id]), model, session: id, note }));
    if (unpriced.size) console.error(`kit: ${note}`);
  }
  fs.mkdirSync(path.dirname(STATE()), { recursive: true });
  fs.writeFileSync(STATE(), JSON.stringify(state));
  return rows;
}
