// Bets: every piece of work is a bet with a card, a score and a graded outcome. No work starts without a card,
// and the agenda builds the highest score first. The owner never approves plans: they receive the delivered
// feature and give feedback. Spending is held by the daily budget and each bet's kill line on cost.
//
//   score = Reach x Impact x Confidence / (model cost USD + owner review minutes x owner rate)
//
// Confidence is calibrated: once `calibrateAfter` bets are graded, it is scaled by the loop's hit rate over its
// mean predicted confidence, so a loop that overestimates learns to bid lower.
//
// Stages move forward one at a time, and each move has a gate the code checks:
//   idea -> researched       scored (reach, impact, confidence, cost) and team/research/<id>.md written
//   researched -> designed   metric, kill line, check date, a journey with a Given/When/Then, team/design/<id>.md
//   designed -> building     within the work-in-progress limit; the base commit of the team folder and of each
//                            repo is recorded for review and the floor
//   building -> reviewed     code quality: kit check green and the code reviewer's pass on the bet's diff
//   reviewed -> judged       output quality: the judge's pass from using the product like a user
//   judged -> delivered      the owner accepted the delivery; a rejection sends it back to building with their note
//   delivered -> graded      `kit grade` at the check date
// Storage: team/bets/bets.jsonl, append-only, merged by id. Cards are rendered by `kit bet show`, never hand-written.
import fs from 'node:fs';
import * as inbox from './inbox.mjs';
import * as ledger from './ledger.mjs';
import * as kickoff from './kickoff.mjs';
import * as outbox from './outbox.mjs';
import * as quality from './quality.mjs';
import { apps } from './app.mjs';
import * as repos from './repos.mjs';
import { append, config, file, localDate, merged, nextId, now, readLog } from './store.mjs';

const LOG = 'team/bets/bets.jsonl';
const OUTCOMES = 'team/ledger/outcomes.jsonl';
export const STAGES = ['idea', 'researched', 'designed', 'building', 'reviewed', 'judged', 'delivered', 'graded'];
export const ACTIVE = ['idea', 'researched', 'designed', 'building', 'reviewed', 'judged'];
export const IN_PROGRESS = ['building', 'reviewed', 'judged'];
export const IMPACT = [0.25, 0.5, 1, 2, 3];
// How strong the evidence for a bet is, and the most confidence it can claim: one person's opinion (the owner's
// included) cannot score like a measured problem.
export const EVIDENCE = { opinion: 0.3, repeated: 0.5, observed: 0.7, measured: 0.85, proven: 1 };

export const all = () => [...merged(LOG).values()];
export function get(id) {
  const b = merged(LOG).get(id);
  if (!b) throw new Error(`no bet ${id}`);
  return b;
}

export const SIZES = ['S', 'M', 'L'];

export function create(title, { problem = '', journey = '', from = '', size = 'M' } = {}) {
  const t = String(title || '').trim();
  if (!t) throw new Error('bet new needs a title');
  if (!String(problem).trim()) throw new Error('bet new needs --problem: the user problem in one sentence, with its source');
  if (!SIZES.includes(size)) throw new Error('--size must be S (a fix or small change: no research or design doc), M or L (may be split for a team)');
  const item = from && /^I-/.test(from) ? inbox.all().find((r) => r.id === from) : null;
  if (from && /^I-/.test(from) && !item) throw new Error(`--from ${from}: no such inbox item`);
  const id = nextId('B', merged(LOG).keys());
  const rec = append(LOG, { id, title: t, problem: problem.trim(), journey, from, size, stage: 'idea', ts: now(), history: [] });
  // the inbox item became this bet: it leaves the agenda, so the work is listed once
  if (item?.status === 'open') inbox.done(from, { note: `became ${id}` });
  return rec;
}

export function score(id, { reach, impact, confidence, costUsd, reviewMin = 0, sources = '', evidence = '' } = {}) {
  get(id);
  const r = Number(reach);
  const i = Number(impact);
  const c = Number(confidence);
  const k = Number(costUsd);
  if (!(r > 0)) throw new Error('--reach must be users affected per month, above 0');
  if (!IMPACT.includes(i)) throw new Error(`--impact must be one of ${IMPACT.join(', ')} (the RICE scale)`);
  if (!(c > 0 && c <= 1)) throw new Error('--confidence must be a probability between 0 and 1');
  if (!(k >= 0)) throw new Error('--cost-usd must be the estimated model spend in USD');
  if (!String(sources).trim()) throw new Error('--sources must say where reach, impact and confidence come from');
  if (!(evidence in EVIDENCE)) throw new Error(`--evidence must be one of ${Object.keys(EVIDENCE).join(', ')}: how strong the proof that the problem is real`);
  if (c > EVIDENCE[evidence]) throw new Error(`--confidence ${c} is more than ${evidence} evidence supports (${EVIDENCE[evidence]} at most): find stronger evidence or bid lower`);
  return append(LOG, { id, reach: r, impact: i, confidence: c, costUsd: k, reviewMin: Number(reviewMin) || 0, sources: sources.trim(), evidence, scored: now() });
}

export function set(id, fields) {
  get(id);
  const allowed = ['metric', 'kill', 'checkDate', 'journey', 'title', 'problem', 'ui', 'doneWhen', 'size'];
  const rec = { id };
  for (const k of allowed) if (fields[k] !== undefined && fields[k] !== true) rec[k] = String(fields[k]).trim();
  if (rec.checkDate && !/^\d{4}-\d{2}-\d{2}$/.test(rec.checkDate)) throw new Error('--check-date must be YYYY-MM-DD');
  if (rec.size && !SIZES.includes(rec.size)) throw new Error('--size must be S, M or L');
  if (rec.ui && !['new', 'change', 'none'].includes(rec.ui)) throw new Error('--ui must be new (a new screen or journey), change (an existing screen) or none');
  if (Object.keys(rec).length === 1) throw new Error(`nothing to set: use ${allowed.map((k) => `--${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`).join(', ')}`);
  return append(LOG, rec);
}

// ---------------------------------------------------------------- calibration and score
export const outcomes = () => readLog(OUTCOMES);

export function calibration() {
  const o = outcomes();
  const c = config();
  const n = o.length;
  const hits = o.filter((x) => x.hit).length;
  const meanC = n ? o.reduce((s, x) => s + (x.predictedConfidence || 0), 0) / n : 0;
  const costRatios = o.filter((x) => x.estCostUsd > 0).map((x) => x.actualCostUsd / x.estCostUsd);
  const factor = n >= c.calibrateAfter && meanC > 0 ? (hits / n) / meanC : 1;
  return {
    graded: n,
    hitRate: n ? hits / n : null,
    meanPredictedConfidence: n ? meanC : null,
    confidenceFactor: factor,
    costRatio: costRatios.length ? costRatios.reduce((a, b) => a + b, 0) / costRatios.length : null,
    active: n >= c.calibrateAfter,
  };
}

export function scoreOf(b, cal = calibration(), c = config()) {
  if (b.reach == null) return null;
  const conf = Math.min(1, b.confidence * cal.confidenceFactor);
  const cost = b.costUsd * (cal.active && cal.costRatio ? cal.costRatio : 1) + ((b.reviewMin || 0) * c.ownerUsdPerHour) / 60;
  return +((b.reach * b.impact * conf) / Math.max(cost, 0.01)).toFixed(2);
}

export function ranked() {
  const cal = calibration();
  const c = config();
  return all()
    .filter((b) => ACTIVE.includes(b.stage))
    .map((b) => ({ ...b, score: scoreOf(b, cal, c), spentUsd: ledger.spentOnBet(b.id) }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}

// ---------------------------------------------------------------- gates
function journeyProblem(b) {
  if (!b.journey) return 'no --journey: name the file in product/journeys/ this bet serves';
  const p = file('product', 'journeys', `${b.journey}.md`);
  if (!fs.existsSync(p)) return `product/journeys/${b.journey}.md does not exist: write it from the vision, with acceptance examples`;
  if (!/given[\s\S]*?when[\s\S]*?then/i.test(fs.readFileSync(p, 'utf8'))) return `product/journeys/${b.journey}.md has no Given / When / Then acceptance example yet`;
  return '';
}

const journeyText = (b) => (b.journey && fs.existsSync(file('product', 'journeys', `${b.journey}.md`)) ? fs.readFileSync(file('product', 'journeys', `${b.journey}.md`), 'utf8') : '');

/** "Given ..." lines listed under ADDED in the design's Journey changes. */
export function addedScenarios(b) {
  const p = file('team', 'design', `${b.id}.md`);
  if (!fs.existsSync(p)) return [];
  const sec = fs.readFileSync(p, 'utf8').split(/^## /m).find((x) => x.toLowerCase().startsWith('journey changes')) || '';
  const added = sec.split(/^#+\s*|^\*\*/m).find((x) => /^added/i.test(x)) || '';
  return [...added.matchAll(/^\s*[-*]?\s*(Given .+)$/gim)].map((m) => m[1].trim());
}

/** The design doc must hold an architecture and, when users see a change, a UI design with every state. */
export function designProblems(b) {
  const p = file('team', 'design', `${b.id}.md`);
  if (!fs.existsSync(p)) return [`team/design/${b.id}.md not written`];
  const t = fs.readFileSync(p, 'utf8');
  const section = (h) => t.split(/^## /m).find((x) => x.toLowerCase().startsWith(h)) || '';
  const why = [];
  if (!section('journey changes')) why.push(`team/design/${b.id}.md has no "## Journey changes": the scenarios this bet ADDS, MODIFIES or REMOVES in product/journeys/${b.journey || '<journey>'}.md`);
  const arch = section('architecture');
  if (!arch) why.push(`team/design/${b.id}.md has no "## Architecture": the contracts it adds or changes and the layer each piece lives in`);
  else {
    // every code repo with layers: the design names a contract and places its pieces, in some repo
    const layers = repos.list().filter((r) => r.kind === 'code').flatMap((r) => repos.rules(r.name).layers || []);
    const contracts = layers.filter((l) => l.name === 'contracts');
    const rest = layers.filter((l) => l.name !== 'contracts');
    if (contracts.length && !contracts.some((l) => arch.includes(l.path))) why.push(`team/design/${b.id}.md Architecture names no ${[...new Set(contracts.map((l) => l.path))].join(' or ')} file: every shared shape starts as a contract`);
    if (rest.length && !rest.some((l) => arch.includes(l.path))) why.push(`team/design/${b.id}.md Architecture places nothing in ${[...new Set(rest.map((l) => l.path))].join(', ')}`);
  }
  if (b.ui && b.ui !== 'none') {
    const ui = section('ui');
    if (!ui) why.push(`team/design/${b.id}.md has no "## UI": each screen, what the user does there, and its states`);
    else for (const st of ['empty', 'loading', 'error']) if (!new RegExp(st, 'i').test(ui)) why.push(`team/design/${b.id}.md UI does not say what the user sees in the ${st} state`);
    if (b.ui === 'new' && !fs.existsSync(file('team', 'design', 'system.md'))) why.push('team/design/system.md (the design system: colours, type, spacing, components) does not exist yet');
  }
  return why;
}

/**
 * What blocks the next stage, as a list of reasons (empty = may advance).
 * ctx: checkGreen (kit check result), verdict(kind) -> the latest code or product verdict since the build started.
 */
export function blockers(b, { checkGreen, floor, doneWhen, code = '', dirty = [], play = null, verdict = () => null } = {}) {
  const stale = (v) => v && code && v.head && v.head !== code;
  if (b.stage === 'dropped') return ['dropped'];
  if (b.stage === 'delivered') return ['delivered bets move on through kit grade at their check date'];
  const next = STAGES[STAGES.indexOf(b.stage) + 1];
  if (!next) return ['graded: nothing left'];
  const why = [];
  if (next === 'researched') {
    if (b.reach == null) why.push('not scored: kit bet score');
    if (b.size !== 'S' && !fs.existsSync(file('team', 'research', `${b.id}.md`))) why.push(`team/research/${b.id}.md not written`);
  }
  if (next === 'designed') {
    // the owner's big decisions, each as a review pack: is a large bet worth exploring, and which direction
    const ask = (kind, title, ok) => {
      const d = outbox.decisionFor(b.id, kind);
      if (d === 'denied') return kind === 'discovery' ? `the owner said it is not worth exploring: ./kit bet drop ${b.id}` : 'the owner picked none of the concepts: new concepts from their reason, a new pack';
      if (ok.includes(d)) return '';
      return outbox.pendingFor(b.id, kind) ? `${kind} is with the owner (the team works on other things meanwhile)` : `${title}: write team/packs/${b.id}-${kind}.md and ./kit outbox add "${title}: ${b.title}" --kind ${kind} --bet ${b.id} --pack team/packs/${b.id}-${kind}.md --option ... --option ... --recommend ...`;
    };
    const lg = b.size === 'L';
    const disc = lg ? ask('discovery', 'Worth exploring?', ['approved', 'answered']) : '';
    if (disc) why.push(disc);
    else if (lg || (b.ui === 'new' && config().previewUi !== 'never')) {
      const con = ask('concepts', 'Which direction?', ['approved', 'answered']);
      if (con) why.push(con);
    }
  }
  if (next === 'designed') {
    for (const k of b.size === 'S' ? [] : ['metric', 'kill', 'checkDate']) if (!b[k]) why.push(`no --${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`);
    const j = journeyProblem(b);
    if (j) why.push(j);
    if (!b.ui) why.push('no --ui new|change|none: say what users will see change');
    if (!b.doneWhen) why.push('no --done-when: the command that passes only when this bet is done (a test, a script)');
    // users will see it: the product must say how it is judged before anything is built for them
    if (['new', 'change'].includes(b.ui) && quality.problem()) why.push(quality.problem());
    if (b.size !== 'S') why.push(...designProblems(b));
  }
  if (next === 'building') {
    const c = config();
    if (!kickoff.signedOff(all())) why.push(`the kickoff is not signed off (${kickoff.status(all()).signoff}): research, references and prototypes only until then; ./kit kickoff shows what is left`);
    if (b.ui === 'new' && c.previewUi !== 'never' && !['approved', 'answered'].includes(outbox.decisionFor(b.id, 'concepts'))) {
      const d = outbox.decisionFor(b.id, 'preview');
      if (d === 'denied') why.push('the owner asked for changes to the screens: redesign with their note, then preview again');
      else if (d !== 'approved' && !outbox.pendingFor(b.id, 'preview')) why.push(`new screens: show them to the owner first (the build does not wait for the answer): kit outbox add "Preview: ${b.title}" --kind preview --bet ${b.id} --detail "<how to see the screens>"`);
    }
    if (b.costUsd > c.askAboveUsd) {
      const d = outbox.decisionFor(b.id, 'spend');
      if (d === 'denied') why.push('the owner said no to the spend: cut the scope and re-score, or drop the bet');
      else if (d !== 'approved') why.push(outbox.pendingFor(b.id, 'spend') ? 'the spend is with the owner' : `estimated $${b.costUsd}, above askAboveUsd $${c.askAboveUsd}: kit outbox add "Spend: ${b.title}" --kind spend --bet ${b.id} --detail "<what users get for it>"`);
    }
    const wip = all().filter((x) => IN_PROGRESS.includes(x.stage) && !(x.stage === 'judged' && outbox.pendingFor(x.id, 'release'))).length;
    if (wip >= config().wip) why.push(`work in progress is at its limit (${config().wip}): finish the bet in progress first`);
  }
  if (next === 'reviewed') {
    if (checkGreen !== true) why.push('kit check is not green: run it and fix every finding');
    if (dirty.length) why.push(`uncommitted work: ./kit commit -m "${b.id}: ..." (the reviewer judges committed code)\n    ${dirty.slice(0, 5).join('\n    ')}`);
    if (b.doneWhen && doneWhen && doneWhen.ok !== true) why.push(`the done-when command does not pass yet: ${b.doneWhen}${doneWhen.out ? `\n    ${doneWhen.out}` : ''}`);
    if (floor && floor.ok !== true) why.push(floor.ok === null ? `kit floor could not run: ${floor.error}` : `the floor was lowered: ${floor.findings.map((x) => `${x.file}: ${x.why}`).join('; ')}`);
    const v = verdict('code');
    if (!v) why.push(`no code review since the build started: kit judge run ${b.id} --kind code`);
    else if (v.verdict !== 'pass') why.push(`the code reviewer failed it: ${v.notes || 'see team/ledger/verdicts.jsonl'}`);
    else if (stale(v)) why.push(`the code changed after the reviewer passed it: kit judge run ${b.id} --kind code again`);
  }
  if (next === 'judged' && !(b.size === 'S' && b.ui === 'none')) {
    const v = verdict('product');
    if (!v) why.push(`no product judgement since the build started: kit judge run ${b.id} --kind product`);
    else if (v.verdict !== 'pass') why.push(`the judge failed it: ${v.notes || 'see team/ledger/verdicts.jsonl'}`);
    else if (stale(v)) why.push(`the code changed after the judge passed it: kit judge run ${b.id} --kind product again`);
    else if (b.ui !== 'none' && apps().length && !fs.existsSync(file('team', 'judge', b.id, 'play.steps'))) why.push(`the judge left no play-through: team/judge/${b.id}/play.steps (the steps and what the user must see), so the owner's acceptance could not be kept`);
    else if (play && play.ok === false) why.push(`the judge's play-through does not replay on this build:\n    ${play.errors.join('\n    ')}`);
    else if (!v.evidence || !fs.existsSync(file(v.evidence)) || (fs.statSync(file(v.evidence)).isDirectory() && !fs.readdirSync(file(v.evidence)).length)) why.push(`the judge's pass has no evidence: notes, screenshots or a recording under team/judge/${b.id}/; a pass without evidence is a claim`);
  }
  if (next === 'reviewed' || next === 'delivered') {
    for (const g of addedScenarios(b)) if (!journeyText(b).includes(g)) why.push(`the journey does not have the scenario this bet adds yet: "${g}"`);
  }
  if (next === 'delivered') {
    const d = outbox.decisionFor(b.id, 'release');
    if (d === 'denied') why.push('the owner rejected the delivery: kit bet rework with their note');
    else if (d !== 'approved') why.push(outbox.pendingFor(b.id, 'release') ? 'delivered to the owner: waiting for their verdict' : `deliver it: kit deliver ${b.id}`);
  }
  return why;
}

export function advance(id, { note = '', base = '', ...ctx } = {}) {
  const b = get(id);
  const why = blockers(b, ctx);
  if (why.length) throw new Error(`${id} cannot leave ${b.stage}:\n  - ${why.join('\n  - ')}`);
  const stage = STAGES[STAGES.indexOf(b.stage) + 1];
  const rec = { id, stage, history: [...(b.history || []), { stage, ts: now(), note }] };
  if (stage === 'building') {
    rec.base = base;
    rec.buildStarted = now();
    rec.verdictsFrom = readLog('team/ledger/verdicts.jsonl').length;
  }
  return append(LOG, rec);
}

/** Move a bet back to building (a failed judge or a rejected release). */
export function rework(id, { note = '' } = {}) {
  const b = get(id);
  if (!IN_PROGRESS.includes(b.stage)) throw new Error(`${id} is ${b.stage}: only a bet in progress goes back to building`);
  if (!String(note).trim()) throw new Error("kit bet rework needs --note: what was wrong, in the reviewer's or the owner's words");
  return append(LOG, { id, stage: 'building', buildStarted: now(), verdictsFrom: readLog('team/ledger/verdicts.jsonl').length, history: [...(b.history || []), { stage: 'building', ts: now(), note: `rework: ${note}` }] });
}

export function drop(id, { reason = '' } = {}) {
  const b = get(id);
  if (!String(reason).trim()) throw new Error('kit bet drop needs --reason');
  if (!ACTIVE.includes(b.stage)) throw new Error(`${id} is ${b.stage}`);
  return append(LOG, { id, stage: 'dropped', history: [...(b.history || []), { stage: 'dropped', ts: now(), note: reason }] });
}

// ---------------------------------------------------------------- grading
export const due = () => all().filter((b) => b.stage === 'delivered' && b.checkDate && b.checkDate <= localDate());

export function grade(id, { hit, actual = '', note = '' } = {}) {
  const b = get(id);
  if (b.stage !== 'delivered') throw new Error(`${id} is ${b.stage}: only a delivered bet is graded`);
  if (!['yes', 'no'].includes(hit)) throw new Error('--hit must be yes or no: did the metric reach its target?');
  if (!String(actual).trim()) throw new Error('--actual must say what the metric did, with its source');
  const rec = {
    ts: now(),
    bet: id,
    hit: hit === 'yes',
    actual: actual.trim(),
    note,
    metric: b.metric,
    predictedConfidence: b.confidence,
    estCostUsd: b.costUsd,
    actualCostUsd: +ledger.spentOnBet(id).toFixed(4),
  };
  append(OUTCOMES, rec);
  append(LOG, { id, stage: 'graded', history: [...(b.history || []), { stage: 'graded', ts: now(), note: `${hit}: ${actual}` }] });
  return rec;
}

export function card(b) {
  const s = scoreOf(b);
  const lines = [
    `# ${b.id}: ${b.title}`,
    `stage: ${b.stage} · size ${b.size || 'M'} · score: ${s ?? 'not scored'} · spent: $${ledger.spentOnBet(b.id).toFixed(2)} of $${b.costUsd ?? '?'} estimated`,
    '',
    `| Field | Value |`,
    `|---|---|`,
    `| Problem | ${b.problem} |`,
    `| From | ${b.from || '-'} |`,
    `| Journey | ${b.journey || '-'} |`,
    `| Reach | ${b.reach ?? '-'} users / month |`,
    `| Impact | ${b.impact ?? '-'} |`,
    `| Confidence | ${b.confidence ?? '-'} |`,
    `| Cost | $${b.costUsd ?? '-'} + ${b.reviewMin ?? 0} min of the owner |`,
    `| Evidence | ${b.evidence || '-'} |`,
    `| Sources | ${b.sources || '-'} |`,
    `| Success metric | ${b.metric || '-'} |`,
    `| Kill line | ${b.kill || '-'} |`,
    `| Check date | ${b.checkDate || '-'} |`,
    `| Done when | ${b.doneWhen ? `\`${b.doneWhen}\`` : '-'} |`,
  ];
  if (b.parts?.length) lines.push('', 'Parts:', ...b.parts.map((p) => `- ${p.name} ($${p.usd}${p.after.length ? `, after ${p.after.join(', ')}` : ''}): ${p.touches.join(', ')}`));
  if (b.history?.length) lines.push('', 'History:', ...b.history.map((h) => `- ${h.ts} ${h.stage}${h.note ? `: ${h.note}` : ''}`));
  return lines.join('\n');
}

/** How a bet's product gets judged from here. An unattended cycle (kit run) may not run `kit judge record`, and a
 * judge started in its Bash call dies at the tool's timeout: kit run judges it itself between cycles, so inside a
 * cycle the row is a wait (stuck skips it). An open session plays it with a fresh subagent and its browser. */
export const howToJudge = (id) =>
  process.env.KIT_RUN ? 'log the cycle as quiet: kit run judges it before the next cycle' : `./kit judge start ${id} --kind product, then give its prompt word for word to a fresh subagent (Agent tool)`;

/** Agenda rows for bets. */
export function tasks() {
  const c = config();
  const rows = [];
  const active = ranked();
  for (const b of active) {
    const reworks = (b.history || []).filter((h) => h.note?.startsWith('rework')).length;
    if (reworks >= c.stuckAfter) {
      rows.push({ p: 1, kind: 'stuck', what: `${b.id} went back to building ${reworks} times`, why: 'more attempts at the same approach waste money: the problem is upstream', cmd: `stop building; reread the reworks (./kit bet show ${b.id}), then redesign it, split it, or drop it, and log why` });
    }
    if (b.costUsd != null && b.spentUsd > c.killCostMultiple * b.costUsd) {
      rows.push({ p: 1, kind: 'kill', what: `${b.id} spent $${b.spentUsd.toFixed(2)}, over ${c.killCostMultiple}x its $${b.costUsd} estimate`, why: 'the kill line on cost', cmd: `./kit bet drop ${b.id} --reason "...", or cut its scope and re-score it` });
    }
  }
  const step = {
    idea: '/research',
    researched: '/design',
    designed: '/build (starts it)',
    building: '/build, then ./kit check and ./kit judge run --kind code',
    judged: './kit deliver',
  };
  for (const b of active.filter((x) => IN_PROGRESS.includes(x.stage))) {
    if (b.stage === 'judged' && outbox.pendingFor(b.id, 'release')) {
      rows.push({ p: 8, kind: 'waiting', what: `${b.id} is with the owner to try`, why: 'delivered; their verdict comes back as P1 feedback', cmd: 'nothing: work the next bet' });
      continue;
    }
    rows.push({ p: 2, kind: 'bet', what: `${b.id} ${b.stage}: ${b.title}`, why: 'finish the bet in progress before starting another', cmd: b.stage === 'reviewed' ? howToJudge(b.id) : `${step[b.stage]} ${b.id}` });
  }
  const next = active.find((b) => !IN_PROGRESS.includes(b.stage));
  if (next) rows.push({ p: 2, kind: 'bet', starts: true, what: `${next.id} ${next.stage}: ${next.title} (${next.size || 'M'}, score ${next.score ?? 'not scored'})`, why: 'the highest-ranked bet not yet in progress', cmd: next.size === 'S' && next.stage !== 'designed' ? `score it, set --journey --ui --done-when, advance it, then /build ${next.id}` : `${step[next.stage]} ${next.id}` });
  // after launch: the owner is asked only when a feature missed its number
  const asked = new Set(outbox.all().filter((r) => r.title.startsWith('After launch:')).map((r) => r.bet));
  for (const o of outcomes().filter((x) => !x.hit && !asked.has(x.bet))) {
    const b = merged(LOG).get(o.bet);
    rows.push({ p: 1, kind: 'missed', what: `${o.bet} missed its metric: ${o.actual}`, why: 'a feature that missed is kept, changed or dropped by the owner, with the team\'s pick', cmd: `./kit outbox add "After launch: ${b?.title || o.bet}" --kind direction --bet ${o.bet} --detail "<what happened, why, what each option means for users>" --option keep --option change --option drop --recommend <your pick>` });
  }
  for (const b of due()) rows.push({ p: 3, kind: 'grade', what: `${b.id} reached its check date ${b.checkDate}`, why: `metric: ${b.metric}`, cmd: `./kit grade ${b.id} --hit yes|no --actual "<what the metric did, with source>"` });
  return rows;
}

export { setParts, waves } from './parts.mjs';
