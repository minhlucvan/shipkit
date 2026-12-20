// Review packs and the owner's portal. A decision reaches the owner as one page in the same shape every time
// (the ask first, the problem, the evidence, the options side by side, the team's pick, the cost), written by the
// team in team/packs/NAME.md and filed with `kit outbox add ... --pack team/packs/NAME.md`. `kit portal` renders
// every pack and one overview page (what waits for the owner, every ticket and its stage, scores, spend) into
// .kit/state/portal/, which the owner opens in a browser. No dependencies: a small Markdown renderer, images inlined.
import fs from 'node:fs';
import path from 'node:path';
import * as bets from './bets.mjs';
import * as doorbell from './doorbell.mjs';
import * as judge from './judge.mjs';
import * as ledger from './ledger.mjs';
import * as kickoff from './kickoff.mjs';
import * as operating from './operating.mjs';
import * as outbox from './outbox.mjs';
import { agents } from './grow.mjs';
import { config, file, localDate, usd } from './store.mjs';

export const SECTIONS = ['The ask', 'Problem', 'Evidence', 'Options', 'Recommendation', 'Cost'];
export const NEEDS_PACK = ['kickoff', 'discovery', 'concepts', 'opportunities'];
export const DIR = '.kit/state/portal';

const section = (t, h) => (t.split(/^## /m).find((x) => x.toLowerCase().startsWith(h.toLowerCase())) || '').slice(h.length);

/** What is missing from a pack, as a list of reasons (empty = fit to send). */
export function problems(rel) {
  if (!rel) return ['no --pack: write team/packs/NAME.md (the ask, problem, evidence, options, recommendation, cost) and name it'];
  const p = file(rel);
  if (!fs.existsSync(p)) return [`${rel} does not exist`];
  const t = fs.readFileSync(p, 'utf8');
  const why = SECTIONS.filter((s) => !new RegExp(`^## ${s}\\s*$`, 'mi').test(t)).map((s) => `${rel} has no "## ${s}"`);
  if (why.length) return why;
  if (!/https?:\/\/|\]\((?!https?:)[^)]+\)|`[^`]+\.(md|json|png|jpg|webp)`/.test(section(t, 'Evidence'))) why.push(`${rel} Evidence links nothing: every claim carries its source (a link, a file, a screenshot)`);
  if ((section(t, 'Options').match(/^### /gm) || []).length < 2) why.push(`${rel} Options has fewer than two "### " options side by side`);
  if (section(t, 'The ask').trim().split('\n').filter(Boolean).length > 4) why.push(`${rel} The ask is longer than four lines: one decision, said plainly`);
  return why;
}

// ---------------------------------------------------------------- Markdown, small and safe
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };

function image(src, base) {
  if (/^https?:/.test(src)) return src;
  const p = [path.resolve(base, src), file(src)].find((x) => x.startsWith(file()) && fs.existsSync(x));
  const type = p && MIME[path.extname(p).toLowerCase()];
  return type ? `data:${type};base64,${fs.readFileSync(p).toString('base64')}` : '';
}

function inline(s, base) {
  return esc(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => { const u = image(src.replace(/&amp;/g, '&'), base); return u ? `<img alt="${alt}" src="${u}">` : `<em>[missing image ${src}]</em>`; })
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

export function markdown(text, base = file()) {
  const out = [];
  const lines = String(text).replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) {
      const code = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (/^#{1,4} /.test(l)) {
      const n = l.match(/^#+/)[0].length;
      out.push(`<h${n}>${inline(l.slice(n + 1), base)}</h${n}>`);
    } else if (/^\s*\|/.test(l)) {
      const rows = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|'));
      i--;
      out.push(`<div class="scroll"><table>${rows.map((r, k) => `<tr>${r.map((c) => `<${k ? 'td' : 'th'}>${inline(c.trim(), base)}</${k ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table></div>`);
    } else if (/^\s*([-*]|\d+\.) /.test(l)) {
      const tag = /^\s*\d/.test(l) ? 'ol' : 'ul';
      const items = [];
      for (; i < lines.length && /^\s*([-*]|\d+\.) /.test(lines[i]); i++) items.push(`<li>${inline(lines[i].replace(/^\s*([-*]|\d+\.) /, ''), base)}</li>`);
      i--;
      out.push(`<${tag}>${items.join('')}</${tag}>`);
    } else if (l.trim() && !/^<!--/.test(l)) {
      const para = [l];
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#|```|\s*\||\s*([-*]|\d+\.) )/.test(lines[i + 1])) para.push(lines[++i]);
      out.push(`<p>${inline(para.join(' '), base)}</p>`);
    }
  }
  return out.join('\n');
}

// ---------------------------------------------------------------- pages
const CSS = `:root{color-scheme:light dark;--bg:light-dark(#f4f4f2,#141517);--card:light-dark(#fff,#1d1f22);--ink:light-dark(#111,#eceef0);--mute:light-dark(#5c5f66,#a3a7ad);--line:light-dark(#d9dade,#2c2f33);--acc:#ff4f00;--accs:light-dark(#ffe6da,#3a1d10)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 18px 64px}h1{font-size:clamp(28px,4vw,40px);line-height:1.1;margin:8px 0}
h2{font-size:22px;margin:36px 0 10px}h3{font-size:17px;margin:18px 0 6px}a{color:var(--acc)}img{max-width:100%;border-radius:8px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:15px}th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line)}th{color:var(--mute);font-size:13px;font-weight:600}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;margin:10px 0}.ask{border-left:4px solid var(--acc);background:var(--accs)}
.mute{color:var(--mute);font-size:14px}.pill{display:inline-block;padding:1px 8px;border-radius:99px;border:1px solid var(--line);font-size:13px}.low{color:var(--acc);font-weight:600}.stop{border-left:4px solid #c0392b;background:light-dark(#fdecea,#2a1214);color:light-dark(#5c1010,#ffd9d6)}.pill.new{border-color:var(--acc);color:var(--acc);font-weight:600}
code{font-size:14px}pre{overflow-x:auto;background:var(--card);padding:12px;border-radius:8px}`;

const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>${body}</main></body></html>`;

const answerHow = (r) => `Answer in <code>/ask</code> in your own words: “${r.kind === 'release' ? 'it is good' : esc(r.recommend || r.options?.[0] || 'yes')}”, or say what to change.`;

function packPage(r) {
  const rel = r.pack;
  const body = rel && fs.existsSync(file(rel)) ? markdown(fs.readFileSync(file(rel), 'utf8'), path.dirname(file(rel))) : `<p>${esc(r.detail).replace(/\n/g, '<br>')}</p>`;
  return page(`${r.id} ${r.title}`, `<p class="mute"><a href="index.html">← portal</a> · ${esc(r.id)} · ${esc(r.kind)}${r.bet ? ` · ${esc(r.bet)}` : ''} · ${esc(r.status)}</p><h1>${esc(r.title)}</h1>
<div class="card ask">${r.options?.length ? `<b>Options:</b> ${r.options.map(esc).join(' · ')}<br>` : ''}${r.recommend ? `<b>The team recommends:</b> ${esc(r.recommend)}<br>` : ''}${r.status === 'open' ? answerHow(r) : `Decided: ${esc(r.decision || r.status)}${r.ownerQuote ? ` (“${esc(r.ownerQuote)}”)` : ''}`}</div>${body}`);
}

/** Write the portal and every pack page; returns the index path. */
export function portal() {
  const dir = file(DIR);
  fs.mkdirSync(dir, { recursive: true });
  const c = config();
  const all = outbox.all();
  for (const r of all) fs.writeFileSync(path.join(dir, `${r.id}.html`), packPage(r));
  const vision = fs.existsSync(file('product', 'vision.md')) ? fs.readFileSync(file('product', 'vision.md'), 'utf8') : '';
  const name = (vision.match(/^# (.+)$/m) || [])[1] || path.basename(file());
  const open = all.filter((r) => r.status === 'open');
  const st = ledger.status();
  const week = ledger.since(7).reduce((s, x) => s + (x.usd || 0), 0);
  const ticket = (b) => {
    const r = judge.rounds(b.id);
    const last = r.rounds.at(-1);
    const scores = last ? Object.entries(last.scores).map(([k, v]) => `<span class="${v < r.bar ? 'low' : ''}">${esc(k)} ${v}</span>`).join(' · ') : '<span class="mute">not played</span>';
    return `<tr><td>${esc(b.id)}</td><td>${esc(b.title)}</td><td><span class="pill">${esc(b.stage)}</span></td><td>${esc(b.evidence || '-')}</td><td>${scores}</td><td>${usd(ledger.spentOnBet(b.id))}</td></tr>`;
  };
  const list = bets.all().filter((b) => b.stage !== 'dropped').sort((a, b) => bets.STAGES.indexOf(a.stage) - bets.STAGES.indexOf(b.stage));
  const graded = bets.outcomes().slice(-8).reverse();
  const decided = all.filter((r) => r.decided).sort((a, b) => (a.decided < b.decided ? 1 : -1)).slice(0, 8);
  const model = fs.existsSync(file(operating.PATH));
  if (model) fs.writeFileSync(path.join(dir, 'operating-model.html'), page('How we work', `<p class="mute"><a href="index.html">← portal</a></p>${markdown(fs.readFileSync(file(operating.PATH), 'utf8'))}`));
  const interview = kickoff.status(bets.all()).phases[0].problem && !kickoff.signedOff(bets.all());
  // a failed headless run that holds waits for the owner too, with the team's next try (I-20261220-89)
  const held = doorbell.stops().filter((s) => String(s.key).startsWith('failed:') && s.halts);
  // working: a tick today that was not only a wait on the owner (its agenda top a wait row)
  const nothing = interview ? 'Nothing else waits for you: the team waits for your interview.' : doorbell.stops().some((s) => s.halts) || !ledger.cycles().some((x) => x.day === localDate() && !x.top?.waits) ? 'Nothing waits for you.' : 'Nothing: the team is working.';
  const body = `<p class="mute">${esc(new Date().toLocaleString())} · today ${usd(ledger.spentToday())} of ${usd(c.budget.perDayUsd)} · last 7 days ${usd(week)}</p>
<h1>${esc(name)}</h1>
${(() => { const s = doorbell.stops(); return s.length ? `<div class="card stop" id="banner">${s.map((x) => `<b>${x.title || 'The team has stopped'}:</b> ${esc(x.why)}. ${x.how}`).join('<br>')}</div>` : ''; })()}
${interview ? '<div class="card ask" id="start"><b>Start here: tell the team what you want.</b> Run <code>/ask kickoff</code> in Claude Code in this folder: one sitting, about 15 minutes, one question at a time. Nothing is researched or built before it.</div>' : ''}
<h2 id="turn">Waiting for you (${open.length + held.length})</h2>
${held.map((x) => `<div class="card ask" id="headless"><b>Headless runs stopped${x.since ? ` after an error at ${x.since}` : ''}</b>: ${esc(x.why)}. ${x.how}</div>`).join('')}
${open.length ? [...open].sort((a, b) => doorbell.lastRung().includes(b.id) - doorbell.lastRung().includes(a.id)).map((r) => { const fresh = doorbell.lastRung().includes(r.id); return `<div class="card ask${fresh ? ' new' : ''}" id="${esc(r.id)}">${fresh ? '<span class="pill new">new</span> ' : ''}<b><a href="${esc(r.id)}.html">${esc(r.title)}</a></b> <span class="pill">${esc(r.kind)}</span><br>${r.recommend ? `The team recommends: <b>${esc(r.recommend)}</b><br>` : ''}<span class="mute">${answerHow(r)}</span></div>`; }).join('') : held.length ? '' : `<p class="mute">${nothing}</p>`}
${(() => { const k = kickoff.status(bets.all()); return k.done ? '' : `<h2>Kickoff</h2><p>${k.phases.map((p) => `${p.problem ? '·' : '✓'} ${esc(p.key)}`).join(' &nbsp; ')} &nbsp; ${esc(k.signoff)}</p>`; })()}
<h2>The team now</h2>
<div class="scroll"><table><tr><th>Loop</th><th>Last tick</th><th>Said</th></tr>${st.map((s) => `<tr><td>${esc(s.loop)}</td><td>${s.minutes == null ? 'never' : `${s.minutes} min ago`}</td><td>${esc(s.note || '')}</td></tr>`).join('')}</table></div>
<p class="mute">${model ? '<a href="operating-model.html">How we work on this project</a> · ' : ''}specialists: ${esc(agents().join(', ') || 'none yet')}</p>
<h2>Tickets</h2>
<div class="scroll"><table><tr><th>Id</th><th>Ticket</th><th>Stage</th><th>Evidence</th><th>Latest scores (bar ${c.quality?.bar ?? 8})</th><th>Spent</th></tr>${list.map(ticket).join('') || '<tr><td colspan="6" class="mute">no tickets yet</td></tr>'}</table></div>
<h2>Your recent decisions</h2>
${decided.map((r) => `<p><a href="${esc(r.id)}.html">${esc(r.id)}</a> ${esc(r.title)}: <b>${esc(r.decision)}</b>${r.answer ? ` (${esc(r.answer)})` : ''}</p>`).join('') || '<p class="mute">none yet</p>'}
<h2>After launch</h2>
${graded.map((o) => `<p>${esc(o.bet)} ${o.hit ? 'hit' : '<span class="low">missed</span>'} its metric: ${esc(o.actual)}</p>`).join('') || '<p class="mute">nothing graded yet</p>'}`;
  const index = path.join(dir, 'index.html');
  fs.writeFileSync(index, page(`${name}: portal`, body));
  return index;
}

// ---------------------------------------------------------------- telling the owner
/** Ring the doorbell (doorbell.mjs) for what is new in the outbox, and for a stop; returns the lines said. */
export const notify = ({ desktop = true } = {}) => doorbell.bell({ items: outbox.openItems(), desktop, dir: DIR });

/** Keep the owner's view current: at a cycle's end (a loop log since the bell last looked) ring once for what was
 * filed in it, then rebuild the portal, which marks what the bell named. Returns the lines said. Never fails. */
export function refresh() {
  try {
    const told = doorbell.cycleEnded() ? notify() : [];
    portal();
    return told;
  } catch {
    return [];
  }
}
