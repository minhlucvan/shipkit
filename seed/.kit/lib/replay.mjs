// What the owner accepted must keep working. Every accepted delivery leaves a browser script (the judge's own
// play-through, with what the user must see) in product/journeys/accepted/; `kit replay` runs them all, plus a smoke
// load of each app (every repo with an "app" url in its rules), against a fresh start of this build. Any failed
// expectation or page error fails it.
import fs from 'node:fs';
import path from 'node:path';
import { apps } from './app.mjs';
import * as browser from './browse.mjs';
import { appDown, appUp } from './judge.mjs';
import { file } from './store.mjs';

export const ACCEPTED = path.join('product', 'journeys', 'accepted');

/** A failure of the browser, not of the app (I-63, I-78): Chrome did not start, or stopped answering. '' otherwise. */
export const browserFinding = (e) => (e?.browserStart || e?.browserStuck ? e.message : '');

export function scripts() {
  const d = file(ACCEPTED);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.steps')).sort().map((f) => path.join(ACCEPTED, f)) : [];
}

export async function replay({ only = [] } = {}) {
  const list = apps();
  if (!list.length) return { ok: null, note: 'no repo has an "app" url in team/rules/<repo>.json: nothing to replay in a browser', results: [] };
  if (!browser.chrome()) return { ok: null, note: 'no Chrome, Chromium or Edge on this machine: the accepted journeys were not replayed', results: [] };
  const up = await appUp({ fresh: true });
  const results = [];
  try {
    const runs = only.length ? only.map((f) => ({ f })) : [...list.map((a) => ({ f: `(smoke ${a.repo})`, url: a.url })), ...scripts().map((f) => ({ f }))];
    for (const { f, url } of runs) {
      const steps = url ? [`goto ${url}`, 'wait 300'] : fs.readFileSync(file(f), 'utf8').split('\n');
      let r;
      try {
        r = await browser.browse(steps);
      } catch (e) {
        // the browser did not start or stopped answering: its own finding, still a failure (no retry)
        if (browserFinding(e)) return { ok: false, browser: browserFinding(e), results };
        throw e;
      }
      results.push({ file: f, ok: r.errors.length === 0, errors: r.errors });
    }
  } finally {
    if (up.started) await appDown();
  }
  return { ok: results.every((r) => r.ok), results };
}

export function render(r) {
  if (r.ok === null) return `note: ${r.note}`;
  const lines = r.results.map((x) => `${x.ok ? 'pass' : 'FAIL'} ${x.file}${x.ok ? '' : `\n     ${x.errors.join('\n     ')}`}`);
  if (r.browser) lines.push(`FAIL browser: ${r.browser}. Not a failure of the app or a journey: nothing was played.`);
  return lines.join('\n');
}
