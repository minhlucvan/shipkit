// The kickoff: how every project starts, as at a good software studio. The owner is interviewed once (/ask writes
// product/brief.md in their words); the team researches, proposes two or three directions and an architecture,
// designs its own team and way of working, and brings it all as one proposal with milestone 1 and its cost. The
// owner signs it off once; from then on the team runs on its own and asks only what `./kit outbox policy` lists.
// Until the sign-off nothing is built: research, references and prototypes are fine.
import fs from 'node:fs';
import * as operating from './operating.mjs';
import * as outbox from './outbox.mjs';
import * as vault from './vault.mjs';
import { config, file } from './store.mjs';

export const BRIEF = 'product/brief.md';
export const PACK = 'team/packs/kickoff.md';
// each phase: the file it leaves, the sections that file needs, the loop that does it, and how
export const PHASES = [
  { key: 'interview', path: BRIEF, loop: 'lead', sections: ['The idea', 'Who it is for', 'Their problem today', 'What success looks like', 'Must have and must not', 'Constraints', 'Taste', 'What I decide'],
    how: 'the owner\'s interview: ask the owner to run "/ask kickoff" (one sitting, about 15 minutes, one question at a time); /ask writes product/brief.md, vision.md, users.md and non-goals.md in their words' },
  { key: 'research', path: 'team/research/kickoff.md', loop: 'make', sections: ['Users', 'Market and rivals', 'What we can build on', 'Risks', 'Answers to the open questions'],
    how: '/research kickoff: real users\' words, rivals and their prices, what exists to build on (libraries, APIs, assets), the risks; every claim with its link; the vault gets a note for each kind of user, each rival, each domain rule and each source (./kit kb new user|rival|domain|source)' },
  { key: 'directions', path: 'team/design/directions.md', loop: 'make', sections: ['Directions', 'Our pick'],
    how: '/design kickoff: two or three directions that differ in kind ("### A ...": who it serves, the core experience, what it is not, an image or a clickable prototype), and our pick with why' },
  { key: 'architecture', path: 'team/design/architecture.md', loop: 'make', sections: ['Stack', 'Repos', 'Structure', 'Data and services', 'Risks and how we contain them'],
    how: '/design kickoff: the stack and why (each choice against one alternative), the repos (./kit repo new), the layers, data, hosting and paid services, the risks; the big choices as ./kit kb new decision' },
  { key: 'team', path: operating.PATH, loop: 'lead',
    how: '/lead: write team/operating-model.md for this project (start from .kit/templates/operating-model.md) and create its specialists with ./kit agent new' },
  { key: 'proposal', path: PACK, loop: 'lead', sections: ['The ask', 'Problem', 'Evidence', 'Options', 'Recommendation', 'Cost', 'Milestone 1'],
    how: '/lead: write team/packs/kickoff.md (the directions as the options, the architecture, the team and how we work, milestone 1: what the owner gets, when, and its cost), then ./kit outbox add "Kickoff: our proposal" --kind kickoff --pack team/packs/kickoff.md --option "go with A" --option "go with B" --option "change: <what>" --recommend "go with A"' },
];

// the team knows the product better than the owner: the research leaves this much in the vault, at least
export const KNOW = { user: 2, rival: 3, domain: 1, source: 5 };
const read = (rel) => (fs.existsSync(file(rel)) ? fs.readFileSync(file(rel), 'utf8') : '');
const body = (text, s) => (text.split(new RegExp(`^## ${s}\\s*$`, 'mi'))[1] || '').split(/^## /m)[0].trim();

/** What a phase still lacks, or '' when it is done. */
export function problem(ph) {
  if (ph.key === 'team') return operating.problem();
  const text = read(ph.path);
  if (!text) return `${ph.path} is missing`;
  if (ph.key === 'interview') {
    if (/<[^>\n]+>/.test(text)) return `${ph.path} is still the template`;
    if (/<[^>\n]+>/.test(read('product/vision.md'))) return 'product/vision.md is still the template';
  }
  const thin = (ph.sections || []).filter((s) => body(text, s).length < 20);
  if (thin.length) return `${ph.path} needs: ${thin.map((s) => `"## ${s}"`).join(', ')}`;
  if (ph.key === 'research') {
    const have = (t) => vault.notes().filter((n) => n.meta.type === t).length;
    const short = Object.entries(KNOW).filter(([t, n]) => have(t) < n).map(([t, n]) => `${n - have(t)} more ${t} note(s)`);
    if (short.length) return `the vault does not know the product yet: ${short.join(', ')} (./kit kb new TYPE "TITLE" --source S)`;
  }
  if (ph.key === 'directions' && (body(text, 'Directions').match(/^### /gm) || []).length < 2) return `${ph.path}: fewer than two "### " directions`;
  return '';
}

const request = () => outbox.all().filter((r) => r.kind === 'kickoff').sort((a, b) => (a.ts < b.ts ? 1 : -1))[0];

/** Whether the team may build: the owner signed the kickoff off, or the project predates the kickoff. */
export function signedOff(bets = []) {
  if (config().kickoff === false || !fs.existsSync(file(BRIEF))) return true;
  // the owner's decision, not the request's status: closing an approved request (`outbox done`) is not a rework
  if (['approved', 'answered'].includes(request()?.decision)) return true;
  return bets.some((b) => (b.history || []).some((h) => h.stage === 'building'));
}

/** Each phase with its state, for ./kit kickoff and the portal. */
export function status(bets = []) {
  const r = request();
  const phases = PHASES.map((ph) => ({ ...ph, problem: problem(ph) }));
  const signoff = signedOff(bets) ? 'signed off' : r ? `${r.id} ${r.decision ? `came back ${r.decision}: rework the proposal with their words` : r.status === 'open' ? 'is with the owner' : `was closed (${r.status}) without the owner's decision: file it again`}` : 'not filed';
  return { phases, signoff, done: signoff === 'signed off', request: r };
}

/** Agenda rows: the first open phase for each loop, then filing the proposal. */
export function tasks(bets = []) {
  const s = status(bets);
  if (s.done) return [];
  const rows = [];
  const interview = s.phases[0];
  const row = (ph, p = 1) => ({ p, kind: 'kickoff', loop: ph.loop, what: `kickoff, ${ph.key}: ${ph.problem}`, why: 'every project starts like a studio engagement: understand the owner, research, propose, sign off once, then run on its own', cmd: ph.how });
  if (interview.problem) {
    rows.push(row(interview));
    rows.push({ p: 1, kind: 'kickoff', loop: 'make', what: 'kickoff: waiting for the owner\'s interview', why: 'nothing is researched or built before the team knows what the owner wants', cmd: 'log the cycle as quiet: "waiting for the owner\'s interview (/ask kickoff)"' });
    return rows;
  }
  const open = s.phases.slice(1).filter((ph) => ph.problem);
  for (const loop of ['make', 'lead']) {
    const ph = open.find((x) => x.loop === loop && x.key !== 'proposal');
    if (ph) rows.push(row(ph));
  }
  const ready = !open.some((x) => x.key !== 'proposal');
  if (ready && !s.request) rows.push(row({ ...PHASES.at(-1), problem: problem(PHASES.at(-1)) || 'ready to file for the owner' }));
  if (s.request?.decision === 'denied') rows.push({ p: 1, kind: 'kickoff', loop: 'lead', what: `kickoff: the owner sent the proposal back (${s.request.id})`, why: 'their words are the brief for the next proposal', cmd: `./kit outbox show ${s.request.id}; rework the directions, architecture or team with their words, then file it again` });
  return rows;
}
