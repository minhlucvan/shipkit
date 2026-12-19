// The project's own skills and tools, grown from its own lessons. The kit ships a small set; each project adds
// what its work proves it needs, under the same caps and checks:
//   a skill   `kit skill new NAME --description "Use when ..."`: from the template, with the excuses that
//             failed before and the evidence that means done. Refused at the skill cap: merge or delete first.
//   a tool    team/tools/NAME.mjs or team/tools/NAME.py, run as `./kit tool NAME ...`: a script that turns a repeated
//             manual step into one command (seed data, a fixture, a release note). It must have a test next to
//             it; kit check fails a tool without one.
// A paid tool is the owner's call: `team/config.json` "tools": { NAME: { "env": [KEYS], "capUsd": N } } gives
// that tool those keys from .env (and no others) and a spend cap the kit holds: every `./kit cost log` the tool
// makes is counted against it (KIT_TOOL), and the kit refuses to start the tool once the cap is spent. The team
// writes the tool; only the owner grants it keys or money.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as friction from './friction.mjs';
import { costRows } from './ledger.mjs';
import { config, file, secrets, usd } from './store.mjs';

const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'SKILL.md');
const AGENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'agent.md');

/** The project's specialists, .claude/agents/NAME.md: designed by the lead for this project. */
export function agents() {
  const d = file('.claude', 'agents');
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)) : [];
}

/** Install a skill or a specialist the team wrote elsewhere: Claude Code guards .claude/ against direct edits,
 * so the team writes the file where it may (for example .kit/state/merged/) and the kit puts it in place. */
export function adopt(kind, name, from) {
  if (!['skill', 'agent'].includes(kind)) throw new Error('adopt a skill or an agent');
  if (!/^[a-z][a-z0-9-]*$/.test(String(name || ''))) throw new Error(`kit ${kind} adopt NAME --from FILE`);
  const src = path.resolve(file(), String(from || ''));
  if (!from || !fs.existsSync(src) || !fs.statSync(src).isFile()) throw new Error(`--from ${from || '?'}: no such file`);
  const text = fs.readFileSync(src, 'utf8');
  const fm = text.match(/^---\n([\s\S]*?)\n---/);
  if (!fm || !new RegExp(`^name:\\s*${name}\\s*$`, 'm').test(fm[1])) throw new Error(`${from} needs front matter with "name: ${name}"`);
  if (!/^description:\s*\S/m.test(fm[1])) throw new Error(`${from} needs a description in its front matter: that is how it gets picked`);
  const dest = kind === 'skill' ? file('.claude', 'skills', name, 'SKILL.md') : file('.claude', 'agents', `${name}.md`);
  const c = config().caps;
  if (kind === 'skill') {
    const lines = text.split('\n').length;
    if (lines > c.skillLines) throw new Error(`${lines} lines, over the ${c.skillLines}-line cap for a skill: cut it first`);
    const have = friction.measure().measured.skills;
    if (!fs.existsSync(dest) && have >= c.skills) throw new Error(`${have} skills is the cap: replace one instead`);
  } else if (!fs.existsSync(dest) && agents().length >= (c.agents ?? 12)) throw new Error(`${agents().length} specialists is the cap`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
  return path.relative(file(), dest);
}

export function newAgent(name, { description = '', tools = '' } = {}) {
  if (!/^[a-z][a-z0-9-]*$/.test(String(name || ''))) throw new Error('kit agent new NAME: lowercase letters, digits and dashes');
  if (!/use (when|for)/i.test(description)) throw new Error('--description must say when to bring it in ("Use when ..."): that is how it gets picked');
  const p = file('.claude', 'agents', `${name}.md`);
  if (fs.existsSync(p)) throw new Error(`agent ${name} exists: sharpen it instead`);
  const cap = config().caps.agents ?? 12;
  if (agents().length >= cap) throw new Error(`${agents().length} specialists is the cap: merge or retire one before adding ${name}`);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, fs.readFileSync(AGENT, 'utf8').replaceAll('{{agent}}', name).replaceAll('{{description}}', description.replace(/\n/g, ' ')).replaceAll('{{tools}}', tools || 'Read, Grep, Glob, Bash, Edit, Write, WebSearch, WebFetch'));
  return p;
}

export function newSkill(name, { description = '' } = {}) {
  if (!/^[a-z][a-z0-9-]*$/.test(String(name || ''))) throw new Error('kit skill new NAME: lowercase letters, digits and dashes');
  if (!/use (when|for)/i.test(description)) throw new Error('--description must say when to use it ("Use when ..."): that is how it gets picked');
  const dir = file('.claude', 'skills', name);
  if (fs.existsSync(dir)) throw new Error(`skill ${name} exists: amend it instead`);
  const m = friction.measure();
  if (m.measured.skills >= m.caps.skills) throw new Error(`${m.measured.skills} skills is the cap: merge or delete one before adding ${name}`);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, 'SKILL.md');
  fs.writeFileSync(p, fs.readFileSync(TEMPLATE, 'utf8').replaceAll('{{skill}}', name).replaceAll('{{description}}', description.replace(/\n/g, ' ')));
  return p;
}

export function tools() {
  const d = file('team', 'tools');
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d)
    .filter((f) => /^[a-z][a-z0-9-]*\.(mjs|py)$/.test(f))
    .map((f) => ({ name: f.replace(/\.(mjs|py)$/, ''), file: `team/tools/${f}`, about: (fs.readFileSync(path.join(d, f), 'utf8').match(/^(?:\/\/|#)\s*(.+)$/m) || [])[1] || '' }));
}

/** Tools without a test next to them, as kit check findings. */
export function untested() {
  return tools()
    .filter((t) => {
      const base = t.file.replace(/\.(mjs|py)$/, '');
      return !fs.existsSync(file(`${base}.test.mjs`)) && !fs.existsSync(file(`team/tools/test_${t.name}.py`));
    })
    .map((t) => ({ rule: 'tool', file: t.file, line: 1, why: 'a tool without a test breaks silently the day it is needed', fix: `add ${t.file.endsWith('.py') ? `team/tools/test_${t.name}.py` : t.file.replace('.mjs', '.test.mjs')}` }));
}

export function runTool(name, args) {
  const t = tools().find((x) => x.name === name);
  if (!t) throw new Error(`no tool ${name}: ${tools().map((x) => x.name).join(', ') || 'this project has none yet'}`);
  const grant = grantOf(name);
  const env = { ...process.env, KIT_TOOL: name };
  const all = secrets();
  for (const k of grant.env || []) if (all[k] !== undefined) env[k] = all[k];
  if (grant.capUsd != null) {
    const left = grant.capUsd - spentBy(name);
    if (left <= 0) {
      console.error(`kit: ${name} has spent ${usd(spentBy(name))} of its ${usd(grant.capUsd)} cap (team/config.json tools.${name}.capUsd): the owner raises it, through the outbox`);
      return 2;
    }
    env.KIT_TOOL_LEFT_USD = String(left);
  }
  const [cmd, ...pre] = t.file.endsWith('.py') ? ['python3'] : [process.execPath];
  return spawnSync(cmd, [...pre, file(t.file), ...args], { stdio: 'inherit', cwd: file(), env }).status ?? 1;
}

/** What the owner granted a tool in team/config.json: keys from .env, a spend cap. */
export const grantOf = (name) => config().tools?.[name] || {};

/** What a tool has spent, from the cost rows it logged. */
// rows logged before tools were tagged (kit 2.0.6 and older) are matched by their "NAME/..." model
export const spentBy = (name) => costRows().filter((r) => r.tool === name || (!r.tool && String(r.model || '').startsWith(`${name}/`))).reduce((s, r) => s + (r.usd || 0), 0);

/** One line per tool: what it does, and what the owner granted it (key names only, never values). */
export function describe() {
  return tools().map((t) => {
    const g = grantOf(t.name);
    const grant = [g.env?.length ? `keys ${g.env.join(', ')}` : '', g.capUsd != null ? `${usd(spentBy(t.name))} of ${usd(g.capUsd)}` : ''].filter(Boolean).join(' · ');
    return `${t.name.padEnd(16)} ${t.about}${grant ? `\n${''.padEnd(17)}granted: ${grant}` : ''}`;
  });
}
