// How a large bet splits into parts for a team: each part owns paths no other part touches, lives in one repo,
// may wait for others and carries its own cost estimate; the parts run in waves.
import * as repos from './repos.mjs';
import { get } from './bets.mjs';
import { append } from './store.mjs';

const LOG = 'team/bets/bets.jsonl';

/** Record how a bet splits into parts: each part owns paths no other part touches, may wait for others
 * (`after`) and carries its own cost estimate (`usd`). */
export function setParts(id, parts) {
  const b = get(id);
  if (!['designed', 'building'].includes(b.stage)) throw new Error(`${id} is ${b.stage}: split a bet after its design, before or while building`);
  if (parts.length < 2) throw new Error('a team needs at least two parts; one part is just /build');
  const names = new Set(parts.map((p) => p.name));
  if (names.size !== parts.length) throw new Error('a part name is listed twice');
  for (const p of parts) {
    if (!/^[a-z0-9-]+$/.test(p.name)) throw new Error(`part name "${p.name}" must be lowercase letters, digits and dashes`);
    if (!p.touches.length) throw new Error(`part "${p.name}" touches nothing: list the paths it owns`);
    if (!(p.usd > 0)) throw new Error(`part "${p.name}" has no cost estimate: add ;usd=N`);
    // a part lives in one repo: its git is where the worker branches, commits and merges
    const inRepo = p.touches.map((t) => t.match(/^repos\/([a-z][a-z0-9-]*)\/(.+)$/));
    const bad = p.touches.find((t, i) => !inRepo[i]);
    if (bad) throw new Error(`part "${p.name}" may own paths under repos/<repo>/ only, not ${bad}`);
    p.repo = inRepo[0][1];
    if (inRepo.some((m) => m[1] !== p.repo)) throw new Error(`part "${p.name}" spans repos: split it so each part lives in one repo`);
    const contracts = (repos.rules(repos.get(p.repo).name).layers || []).find((l) => l.name === 'contracts');
    for (const m of inRepo) {
      if (contracts && (m[2] === contracts.path || m[2].startsWith(`${contracts.path}/`))) throw new Error(`part "${p.name}" touches ${m[0]}: the lead writes and commits contracts before the team starts, so every part builds on the same shapes`);
    }
    for (const d of p.after) if (!names.has(d)) throw new Error(`part "${p.name}" waits for "${d}", which is not a part`);
  }
  for (const a of parts) for (const o of parts) {
    if (a === o) continue;
    for (const x of a.touches) for (const y of o.touches) {
      if (x === y || x.startsWith(`${y}/`)) throw new Error(`parts "${a.name}" and "${o.name}" both own ${x}: give every path one owner`);
    }
  }
  waves(parts); // throws on a cycle
  const total = parts.reduce((s, p) => s + p.usd, 0);
  if (b.costUsd != null && total > b.costUsd * 1.25) throw new Error(`the parts add up to $${total}, over the bet's $${b.costUsd} estimate: re-score the bet or cut parts`);
  return append(LOG, { id, parts });
}

/** Group parts into waves: a part runs once every part it waits for has merged. */
export function waves(parts) {
  const left = new Map(parts.map((p) => [p.name, p]));
  const done = new Set();
  const out = [];
  while (left.size) {
    const wave = [...left.values()].filter((p) => p.after.every((d) => done.has(d)));
    if (!wave.length) throw new Error(`parts wait for each other in a circle: ${[...left.keys()].join(', ')}`);
    for (const p of wave) left.delete(p.name);
    for (const p of wave) done.add(p.name);
    out.push(wave);
  }
  return out;
}
