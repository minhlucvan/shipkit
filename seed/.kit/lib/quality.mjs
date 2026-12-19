// The product's own quality gate, product/quality.md: the hardest user, the method the player follows, and the
// dimensions it scores 1 to 10 (a table: Dimension | 10 looks like | How the player tests it). Each product writes
// its own in its first /design: a game scores feel and difficulty, a finance app trust and speed with real data,
// a document accuracy and readability. The bar is team/config.json "quality.bar", the owner's.
import fs from 'node:fs';
import { config, file } from './store.mjs';

export const PATH = 'product/quality.md';
export const TEMPLATE = /<!--\s*template:/;

const section = (text, name) => (text.match(new RegExp(`^## ${name}\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm')) || [])[1]?.trim() || '';

/** The dimensions of a quality file: name -> { ten, how }, from its table. */
export function parse(text) {
  const dims = {};
  for (const line of section(text, 'Dimensions').split('\n')) {
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 3 || /^-+$/.test(cells[0]) || /^dimension$/i.test(cells[0])) continue;
    const name = cells[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (name) dims[name] = { ten: cells[1], how: cells[2] };
  }
  return { hardest: section(text, 'The hardest user'), method: section(text, 'Method'), dims, template: TEMPLATE.test(text) };
}

/** This product's gate: its file if written, else the kit's defaults (config "quality.dimensions"). */
export function load() {
  const bar = config().quality.bar;
  const p = file(PATH);
  if (fs.existsSync(p)) {
    const q = parse(fs.readFileSync(p, 'utf8'));
    if (Object.keys(q.dims).length) return { ...q, bar, from: PATH };
  }
  const dims = Object.fromEntries(Object.entries(config().quality.dimensions).map(([k, d]) => [k, { ten: d, how: '' }]));
  return { hardest: '', method: '', dims, template: true, bar, from: 'team/config.json' };
}

/** Why the gate is not ready for a bet users will see, or '' when it is. */
export function problem() {
  const p = file(PATH);
  if (!fs.existsSync(p)) return `${PATH} is missing: how this product is judged (the hardest user, the method, the dimensions)`;
  const q = parse(fs.readFileSync(p, 'utf8'));
  if (q.template) return `${PATH} is still the template: write this product's own gate (the hardest user, the method, 4 to 8 dimensions with what 10 looks like and how to test it)`;
  if (!q.hardest || !q.method) return `${PATH} needs "## The hardest user" and "## Method"`;
  const n = Object.keys(q.dims).length;
  if (n < 4) return `${PATH} has ${n} dimensions: a product is judged on at least 4`;
  const thin = Object.entries(q.dims).filter(([, d]) => !d.ten || !d.how).map(([k]) => k);
  if (thin.length) return `${PATH}: say what 10 looks like and how to test it for ${thin.join(', ')}`;
  return '';
}

/** Dimensions in `before` that `after` dropped: the gate got softer. */
export function dropped(before, after) {
  if (!before) return [];
  const a = parse(after).dims;
  return Object.keys(parse(before).dims).filter((k) => !(k in a));
}
