// The project's operating model, team/operating-model.md: the team, the sessions, the workflow and the decisions
// the owner makes, designed by the lead for this project (a game is not run like an API). The owner reviews it
// once, through one outbox request, and the team works by it meanwhile; the lead adapts it as the work teaches.
import fs from 'node:fs';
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
