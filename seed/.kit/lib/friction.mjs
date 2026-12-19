// Friction: the folder's weight against its caps. The workflow stays slim because crossing a cap fails here and
// puts a P0 task on the agenda: remove something before adding anything.
import fs from 'node:fs';
import path from 'node:path';
import { config, file } from './store.mjs';

const lines = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').length : 0);

export function measure() {
  const { caps } = config();
  const skillsDir = file('.claude', 'skills');
  const skills = fs.existsSync(skillsDir)
    ? fs.readdirSync(skillsDir).filter((d) => fs.existsSync(path.join(skillsDir, d, 'SKILL.md')))
    : [];
  const skillLines = Object.fromEntries(skills.map((s) => [s, lines(path.join(skillsDir, s, 'SKILL.md'))]));
  const constitution = 'CLAUDE.md';
  const m = { constitutionLines: lines(file(constitution)), skills: skills.length, skillLines };
  const findings = [];
  if (m.constitutionLines > caps.constitutionLines) findings.push(`${constitution} has ${m.constitutionLines} lines (cap ${caps.constitutionLines})`);
  if (m.skills > caps.skills) findings.push(`${m.skills} skills (cap ${caps.skills})`);
  for (const [s, n] of Object.entries(skillLines)) {
    if (n > caps.skillLines) findings.push(`skill ${s} has ${n} lines (cap ${caps.skillLines})`);
  }
  return { measured: m, caps, findings, ok: findings.length === 0 };
}
