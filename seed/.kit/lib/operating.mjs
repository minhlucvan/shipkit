// The project's operating model, team/operating-model.md: the team, the sessions, the workflow and the decisions
// the owner makes, designed by the lead for this project (a game is not run like an API). The owner reviews it
// once, through one outbox request, and the team works by it meanwhile; the lead adapts it as the work teaches.
import fs from 'node:fs';
import * as outbox from './outbox.mjs';
import { file } from './store.mjs';

export const PATH = 'team/operating-model.md';
const SECTIONS = ['The project', 'The team', 'Sessions', 'The workflow', 'What we ask the owner', 'How we change this'];

const read = () => (fs.existsSync(file(PATH)) ? fs.readFileSync(file(PATH), 'utf8') : '');

/** What is missing from the operating model, or '' when it is complete. */
export function problem(text = read()) {
  if (!text) return `${PATH} is missing`;
  if (/<!--\s*written by the lead/.test(text) && /^What we are making, for whom/m.test(text)) return `${PATH} is still the template`;
  const missing = SECTIONS.filter((s) => !new RegExp(`^## ${s}\\s*$`, 'm').test(text));
  if (missing.length) return `${PATH} needs: ${missing.map((s) => `"## ${s}"`).join(', ')}`;
  return '';
}

/** The outbox request the owner reviews it through, if filed. */
export const reviewId = (text = read()) => (text.match(/^Owner review:\s*(R-\d{8}-\d+)/m) || [])[1] || '';

/** Agenda rows: design it, then file it for the owner's one review (the work does not wait for the answer). */
export function tasks() {
  const text = read();
  const p = problem(text);
  if (p) return [{ p: 1, kind: 'operating', loop: 'lead', what: `${p}: how this project's team works`, why: 'the lead designs the team, the sessions and the workflow for this project before running them', cmd: `/lead: write ${PATH} for this project (start from .kit/templates/operating-model.md), create its specialists with ./kit agent new, then file it for the owner` }];
  const id = reviewId(text);
  if (!id || !outbox.all().some((r) => r.id === id)) return [{ p: 2, kind: 'operating', loop: 'lead', what: `${PATH} is not filed for the owner's review`, why: 'the owner reviews how the team works once; the team works by it meanwhile', cmd: `./kit outbox add "How we will work on this project" --kind direction --detail "<the team, sessions, workflow and the decisions they will be asked; link ${PATH}>" --option "work this way" --option "change: <what>" --recommend "work this way", then write its id on the "Owner review:" line` }];
  return [];
}
