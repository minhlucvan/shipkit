#!/usr/bin/env node
// kit: the CLI that owns every number in this project. Run `./kit help`.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as agenda from './lib/agenda.mjs';
import * as bets from './lib/bets.mjs';
import * as brief from './lib/brief.mjs';
import * as browser from './lib/browse.mjs';
import * as check from './lib/check.mjs';
import * as commits from './lib/commit.mjs';
import * as vault from './lib/vault.mjs';
import * as floor from './lib/floor.mjs';
import * as friction from './lib/friction.mjs';
import * as grow from './lib/grow.mjs';
import * as inbox from './lib/inbox.mjs';
import * as judge from './lib/judge.mjs';
import * as kickoff from './lib/kickoff.mjs';
import * as ledger from './lib/ledger.mjs';
import * as outbox from './lib/outbox.mjs';
import * as progress from './lib/progress.mjs';
import * as repos from './lib/repos.mjs';
import * as runner from './lib/run.mjs';
import * as sessions from './lib/sessions.mjs';
import * as swarm from './lib/swarm.mjs';
import { config, root, usd } from './lib/store.mjs';

const HELP = `kit: the project's autonomous team kit

  kit brief [--days 7] [--json]               for the owner: deliveries to try, track record, spend
  kit scorecard [--json]                      acceptance, rework, cost per accepted feature, hit rate, calibration
  kit agenda [--loop make|play] [--json]      what to do next, in order, and why (one loop's rows with --loop)

  kit bet new TITLE --problem T [--size S|M|L] [--journey NAME] [--from I-ID]
  kit bet score B --reach N --impact 0.25|0.5|1|2|3 --confidence 0-1 --cost-usd X [--review-min N] --sources T --evidence opinion|repeated|observed|measured|proven
  kit bet set B [--metric T] [--kill T] [--check-date YYYY-MM-DD] [--journey NAME] [--ui new|change|none]
                [--done-when "<command that passes only when it is done>"] [--size S|M|L]
  kit bet list [--all] [--json] | show B
  kit bet advance B [--note T]                next stage, if its gate passes (the gate says what is missing)
  kit bet rework B --note T | drop B --reason T
  kit judge run B --kind code|product         an agent that did not build it reviews the code or uses the product
  kit judge list [B] [--json]
  kit judge rounds B                          the play loop's scores per round against the quality bar
  kit deliver B                               hand a judged bet to the owner
  kit grade B --hit yes|no --actual T         at the check date: did the metric move
  kit swarm plan B --part "name:repos/R/x,repos/R/y;after=a+b;usd=N" --part ...   split a large bet into owned parts
  kit swarm lead B [--json]                   the lead's plan: waves, folder or worktrees, ports and DBs, cost vs budget
  kit swarm run B [--dry-run]                 build wave by wave, merge, check as one
  kit commit -m MSG [--repo R]                commit each repo with changes, then the team folder: check first, no secrets
  kit diff B                                  the bet's whole change: the team folder and every repo since its bases
  kit repo list | new NAME --kind code|prototype|design|doc   the team's repos, each its own git (team/repos.json)
  kit repo link NAME PATH --kind K            the owner only: register a repo that lives elsewhere, changing nothing in it
  kit kb [list|new TYPE TITLE --source S|index|stale]   the knowledge vault: typed notes, an index, rechecks
  kit lesson [list|add TEXT --evidence E|absorb L-.. --step FILE --commit SHA|drop L-.. --note N]   the lessons queue
  kit judge start B-.. --kind code|product   in an open session: the prompt for a fresh subagent judge (uses your browser)
  kit replay [--file F]                       the app in a real browser: loads clean, every accepted journey still works
  kit app [restart|stop]                      start this build of every app in the background (restart: fresh ones)
  kit serve [DIR] [PORT]                      serve a folder over http (a prototype's start command)
  kit wait [--max SECONDS]                    block until there is news: the owner wrote, or another loop logged a tick
  kit role make|play|lead|ask                 this session's role (the guard holds it; only ask relays the owner's words)
  kit loop status                             each loop's last tick, to see one that went quiet
  kit browse "STEP" ... [--out team/judge/B-..]   drive Chrome as a user: goto, click, type, shot, pdf, size, offline
  kit lock NAME -- COMMAND                    run COMMAND while holding a shared test resource

  kit inbox add TEXT [--kind idea|question|feedback|bug] [--source ask] [--for make|play]
  kit inbox list [--all] [--json]
  kit inbox done ID [--note TEXT] [--drop]

  kit outbox add TITLE --kind release|preview|direction|spend|external|discovery|concepts|opportunities --detail T [--bet B] [--pack team/packs/X.md]
                       [--option T --option T --recommend T] [--from cycle|ask|research|design|build|judge|other]
  kit outbox policy                           what the owner is asked, and nothing else
  kit outbox list [--all] [--json] | show ID
  kit outbox approve|deny ID [--note T]       the owner only: in a terminal, or with
  kit outbox answer ID TEXT                     --via-chat --quote "<owner's words naming ID>" --relay SESSION
  kit outbox done ID [--note T] | withdraw ID [--note T]
  kit portal [notify]                         the owner's portal (rebuilt on every loop log and outbox change); notify: tell them what is new

  kit cost [--by stage|bet|role|model|day|who] [--days N] [--json]
  kit kickoff                                 how the project starts: interview, research, directions, architecture, team, proposal, sign-off
  kit models                                  the model each loop, the player and the specialists run on
  kit cost log --usd X [--stage S] [--bet B] [--model M] [--minutes N] [--session ID] [--note T]
  kit cost log --human --minutes N [--stage review] [--bet B]       the owner's time

  kit loop log --note TEXT [--loop make|play|lead] [--done a,b] [--next TEXT]
  kit loop recent [--n 5] [--json]

  kit check [--repo R] [--static] [--json]    the team folder and each repo: boundaries, purity, size, links, commands
  kit check --ratchet | --adopt [--repo R]    lower the debt baseline | record it once for a linked repo's code
  kit test --repo R                           run the repo's declared test command (team/rules/R.json), nothing else
  kit floor [B|BASE] [--repo R] [--json]      nothing lowered since a bet's bases (or BASE): tests, assertions, silencers, rules
  kit skill new NAME --description "Use when ..."   a project skill from the template, within the cap
  kit agent [new NAME --description "Use when ..." [--tools A,B]]   the project's specialists (.claude/agents/), designed by the lead
  kit skill|agent adopt NAME --from FILE        install a skill or specialist the team wrote elsewhere (.claude/ is guarded)
  kit tool [NAME ARGS...]                     list the project's tools, or run team/tools/NAME.mjs|.py
  kit friction [--json]                       the folder against its caps (exit 1 when over)
  kit run [--cycles N] [--dry-run] [--budget USD] [--retry]   unattended cycles (each billed and logged) until nothing is left to do; --retry: the owner's one-off after fixing a failed run, not for cron`;

const BOOL = new Set(['notify', 'fresh', 'json', 'all', 'dryRun', 'viaChat', 'human', 'static', 'ratchet', 'adopt', 'help', 'scorecard', 'render', 'mjs', 'retry']);

function parse(argv) {
  const pos = [];
  const flags = {};
  if (argv[0]?.startsWith('--') && argv[0] !== '--help') throw new Error('the command comes first: ./kit <command> [sub] [--flags]');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] === '-m' ? '--m' : argv[i]; // git's habit: commit -m
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const k = a.slice(2, eq > 0 ? eq : undefined).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      let val = true;
      if (eq > 0) val = a.slice(eq + 1);
      else if (!BOOL.has(k) && argv[i + 1] !== undefined) {
        val = argv[i + 1];
        i++;
      }
      if (k in flags) flags[k] = [].concat(flags[k], val);
      else flags[k] = val;
    } else pos.push(a);
  }
  return { pos, flags };
}

const print = (x, json) => console.log(json ? JSON.stringify(x, null, 2) : x);
const str = (v) => (v === undefined || v === true ? undefined : Array.isArray(v) ? v.at(-1) : v);
const num = (v) => (v === undefined || v === true ? undefined : Number(v));

async function main() {
  const { pos, flags: f } = parse(process.argv.slice(2));
  const [cmd, sub, ...rest] = pos;
  // what open sessions spent is counted before anything reads the budget or the spend
  if (['agenda', 'brief', 'cost', 'run'].includes(cmd) && !(cmd === 'cost' && sub === 'log')) {
    try {
      sessions.sync();
    } catch (e) {
      console.error(`kit: could not read session spend: ${e.message}`);
    }
  }
  if (f.viaChat || 'quote' in f) outbox.mayRelay(); // I-74: the owner's words, relayed only by the owner's own session
  switch (cmd) {
    case 'agenda': {
      const a = agenda.build({ loop: str(f.loop) || '' });
      return print(f.json ? a : agenda.render(a), f.json);
    }
    case 'brief': {
      const b = brief.build({ days: num(f.days) ?? 7 });
      return print(f.json ? b : brief.render(b), f.json);
    }
    case 'inbox': {
      if (sub === 'add') {
        const r = inbox.add([...rest].join(' '), { kind: f.kind || 'idea', source: f.source || 'agent', for: str(f.for) || 'make', proof: f.viaChat ? { by: outbox.ownerSaid(f.quote, f.relay), quote: String(f.quote).trim() } : undefined });
        return console.log(`captured ${r.id} [${r.kind}]`);
      }
      if (sub === 'list' || !sub) {
        const rows = f.all ? inbox.all() : inbox.openItems();
        if (f.json) return print(rows, true);
        if (!rows.length) return console.log('inbox empty');
        return console.log(rows.map((r) => `${r.id} ${r.status.padEnd(7)} [${r.kind}] ${r.text}`).join('\n'));
      }
      if (sub === 'done') {
        const r = inbox.done(rest[0], { note: f.note || '', drop: Boolean(f.drop) });
        return console.log(`${r.id} ${r.status}`);
      }
      break;
    }
    case 'outbox': {
      const decision = { note: f.note || '', viaChat: Boolean(f.viaChat), quote: f.quote || '', relay: f.relay || '' };
      if (sub === 'add') {
        const r = outbox.add([...rest].join(' '), {
          detail: f.detail || '',
          kind: f.kind || 'direction',
          options: [].concat(f.option || []),
          from: f.from || 'cycle',
          recommend: f.recommend || '',
          costUsd: num(f.costUsd),
          bet: f.bet || '',
          pack: str(f.pack) || '',
        });
        (await import('./lib/packs.mjs')).refresh();
        return console.log(`filed ${r.id} [${r.kind}] ${r.title}`);
      }
      if (sub === 'list' || !sub) {
        const rows = f.all ? outbox.all() : outbox.openItems();
        if (f.json) return print(rows, true);
        if (!rows.length) return console.log('nothing waiting for the owner');
        return console.log(rows.map((r) => `${r.id} ${r.status.padEnd(9)} [${r.kind}] ${r.title}`).join('\n'));
      }
      if (sub === 'policy') return console.log(Object.entries(outbox.POLICY).map(([k, v]) => `${k.padEnd(10)} ${v}`).join('\n'));
      if (sub === 'show') return print(outbox.get(rest[0]), true);
      if (sub === 'approve' || sub === 'deny') {
        const r = await outbox.decide(rest[0], sub === 'approve' ? 'approved' : 'denied', decision);
        (await import('./lib/packs.mjs')).refresh();
        return console.log(`${r.id} ${r.status} by ${r.decidedBy}`);
      }
      if (sub === 'answer') {
        const r = await outbox.decide(rest[0], 'answered', { ...decision, answer: rest.slice(1).join(' ') });
        return console.log(`${r.id} answered by ${r.decidedBy}`);
      }
      if (sub === 'done') return console.log(`${outbox.done(rest[0], { note: f.note || '' }).id} done`);
      if (sub === 'withdraw') return console.log(`${outbox.withdraw(rest[0], { note: f.note || '' }).id} withdrawn`);
      break;
    }
    case 'cost': {
      if (sub === 'log') {
        const r = ledger.logCost({
          usd: num(f.usd),
          stage: f.stage || (f.human ? 'review' : 'loop'),
          bet: f.bet || '',
          model: f.model || '',
          minutes: num(f.minutes),
          session: f.session || '',
          human: Boolean(f.human),
          note: f.note || '',
        });
        return console.log(`logged ${r.who} ${r.stage} ${r.who === 'owner' ? `${r.minutes} min` : usd(r.usd)}`);
      }
      const s = ledger.summary({ by: f.by || 'stage', days: num(f.days) ?? 0 });
      if (f.json) return print(s, true);
      const span = s.days ? `last ${s.days} days` : 'all time';
      const lines = s.rows.map((g) => `${String(g.key).padEnd(12)} ${usd(g.usd).padStart(9)}  runs ${g.runs}  owner ${g.ownerMinutes} min`);
      return console.log([`spend by ${s.by}, ${span}:`, ...lines, `${'total'.padEnd(12)} ${usd(s.total.usd).padStart(9)}  runs ${s.total.runs}  owner ${s.total.ownerMinutes} min`].join('\n'));
    }
    case 'loop': {
      if (sub === 'log') {
        const done = typeof f.done === 'string' ? f.done.split(',').map((x) => x.trim()).filter(Boolean) : [];
        const loop = str(f.loop) || 'make';
        ledger.logCycle({ note: f.note === true ? '' : f.note, done, next: typeof f.next === 'string' ? f.next : '', loop, top: (() => { try { return agenda.build({ loop }).rows[0]; } catch {} })(), ...progress.tick(loop) });
        const told = (await import('./lib/packs.mjs')).refresh();
        return console.log(`cycle logged${told.length ? `\ntold the owner (desktop): ${told.join(' | ')}` : ''}`);
      }
      if (sub === 'status') {
        const rows = ledger.status();
        if (f.json) return print(rows, true);
        return console.log(rows.map((r) => `${r.loop.padEnd(5)} ${r.last ? `${r.minutes} min ago: ${r.note.slice(0, 110)}` : 'never ran'}`).join('\n'));
      }
      if (sub === 'recent' || !sub) {
        const rows = ledger.recent(num(f.n) ?? 5);
        if (f.json) return print(rows, true);
        if (!rows.length) return console.log('no cycles yet');
        return console.log(rows.map((c) => `${c.ts} ${c.note}${c.done?.length ? ` [${c.done.join(',')}]` : ''}${c.next ? `\n  next: ${c.next}` : ''}`).join('\n'));
      }
      break;
    }
    case 'check': {
      if (f.ratchet || f.adopt) {
        const r = check.ratchet({ adopt: Boolean(f.adopt), repo: str(f.repo) || '' });
        return console.log(`debt baseline: ${Object.values(r.after).reduce((a, b) => a + b, 0)} findings in ${Object.keys(r.after).length} file-rules`);
      }
      const s = check.runStatic({ repo: str(f.repo) || '' });
      const cmds = f.static ? [] : check.runCommands({ repo: str(f.repo) || '' });
      const r = check.render(s, cmds);
      if (f.json) print({ ...s, commands: cmds, ok: r.ok }, true);
      else console.log(r.text);
      return void (process.exitCode = r.ok ? 0 : 1);
    }
    case 'test': return void (process.exitCode = check.runTests(pos.slice(1), f)); // --repo R, and nothing else
    case 'floor': {
      // a bet id: its bases; --repo R [BASE]: one repo; else the team folder and every repo since BASE (HEAD)
      const bet = /^B-/.test(sub || '') ? bets.get(sub) : null;
      const bases = bet ? (typeof bet.base === 'string' ? { '.': bet.base } : bet.base || {}) : str(f.repo) ? { [str(f.repo)]: sub || 'HEAD' } : sub || 'HEAD';
      const r = floor.scan(bases);
      if (f.json) print(r, true);
      else console.log(floor.render(r));
      return void (process.exitCode = r.ok === true ? 0 : r.ok === null ? 2 : 1);
    }
    case 'agent': {
      if (sub === 'adopt') return console.log(`installed ${grow.adopt('agent', rest[0], str(f.from))}`);
      if (sub === 'new') return console.log(`wrote ${grow.newAgent(rest[0], { description: typeof f.description === 'string' ? f.description : '', tools: str(f.tools) || '' })}: write its job, how it works, what it hands over and what it never does`);
      return console.log(grow.agents().join('\n') || 'no specialists yet: kit agent new NAME --description "Use when ..."');
    }
    case 'skill': {
      if (sub === 'adopt') return console.log(`installed ${grow.adopt('skill', rest[0], str(f.from))}: commit it with ./kit commit`);
      if (sub !== 'new') break;
      return console.log(`wrote ${grow.newSkill(rest[0], { description: typeof f.description === 'string' ? f.description : '' })}: fill in the steps, the excuses and the evidence`);
    }
    case 'tool': {
      if (!sub) return console.log(grow.describe().join('\n') || 'no tools yet: team/tools/NAME.mjs with team/tools/NAME.test.mjs');
      const i = process.argv.indexOf(sub);
      process.exitCode = grow.runTool(sub, process.argv.slice(i + 1));
      return;
    }
    case 'friction': {
      const m = friction.measure();
      if (f.json) print(m, true);
      else console.log(m.ok ? `under its caps: ${JSON.stringify(m.measured)}` : `over its caps:\n  ${m.findings.join('\n  ')}`);
      process.exitCode = m.ok ? 0 : 1;
      return;
    }
    case 'scorecard': {
      const s = brief.scorecard();
      return print(f.json ? s : brief.renderScorecard(s), f.json);
    }
    case 'bet': {
      const id = rest[0];
      if (sub === 'new') {
        const r = bets.create(rest.join(' '), { problem: str(f.problem) || '', journey: str(f.journey) || '', from: str(f.from) || '', size: str(f.size) || 'M' });
        return console.log(`bet ${r.id}: ${r.title}`);
      }
      if (sub === 'score') {
        bets.score(id, { reach: num(f.reach), impact: num(f.impact), confidence: num(f.confidence), costUsd: num(f.costUsd), reviewMin: num(f.reviewMin), sources: str(f.sources) || '', evidence: str(f.evidence) || '' });
        return console.log(`${id} score ${bets.scoreOf(bets.get(id))}`);
      }
      if (sub === 'set') {
        bets.set(id, { metric: f.metric, kill: f.kill, checkDate: f.checkDate, journey: f.journey, title: f.title, problem: f.problem, ui: f.ui, doneWhen: f.doneWhen, size: f.size });
        return console.log(`${id} updated`);
      }
      if (sub === 'list' || !sub) {
        const rows = f.all ? bets.all().map((b) => ({ ...b, score: bets.scoreOf(b) })) : bets.ranked();
        if (f.json) return print(rows, true);
        if (!rows.length) return console.log('no open bets');
        return console.log(rows.map((b) => `${b.id} ${b.stage.padEnd(10)} ${String(b.score ?? '-').padStart(8)}  ${b.title}`).join('\n'));
      }
      if (sub === 'show') return console.log(bets.card(bets.get(id)));
      if (sub === 'advance') {
        const b = bets.get(id);
        const ctx = { note: str(f.note) || '', verdict: (k) => judge.latest(id, k), code: judge.codeState(), dirty: b.stage === 'building' ? commits.dirty() : [] };
        if (b.stage === 'designed') {
          ctx.base = repos.heads();
          if (!ctx.base['.']) throw new Error('commit the design first (./kit commit): the floor measures the build against a commit');
        }
        if (b.stage === 'reviewed') {
          const play = `team/judge/${id}/play.steps`;
          if (fs.existsSync(play)) ctx.play = (await (await import('./lib/replay.mjs')).replay({ only: [play] })).results?.[0] || null;
        }
        if (b.stage === 'building') {
          ctx.checkGreen = check.render(check.runStatic(), check.runCommands()).ok;
          ctx.floor = b.base ? floor.scan(typeof b.base === 'string' ? { '.': b.base } : b.base) : { ok: null, error: 'the bet has no base commit' };
          if (b.doneWhen) {
            const d = spawnSync(b.doneWhen, { shell: true, encoding: 'utf8', timeout: 600000, cwd: root(), env: { ...process.env, KIT_TEAM: root() } });
            ctx.doneWhen = { ok: d.status === 0, out: (d.stderr || d.stdout || '').trim().split('\n').slice(-3).join('\n    ') };
          }
        }
        const r = bets.advance(id, ctx);
        return console.log(`${id} is now ${r.stage}`);
      }
      if (sub === 'rework') return console.log(`${bets.rework(id, { note: str(f.note) || '' }).id} back to building`);
      if (sub === 'drop') return console.log(`${bets.drop(id, { reason: str(f.reason) || '' }).id} dropped`);
      break;
    }
    case 'judge': {
      if (sub === 'record') {
        const r = judge.record(rest[0], { kind: f.kind, verdict: f.verdict, notes: typeof f.notes === 'string' ? f.notes : '', evidence: typeof f.evidence === 'string' ? f.evidence : '', run: str(f.run) || '', scores: str(f.scores) || '' });
        return console.log(`recorded ${r.kind} ${r.verdict} for ${r.bet}${r.scores ? ` (${Object.entries(r.scores).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}`);
      }
      if (sub === 'start') {
        const r = await judge.start(rest[0], { kind: f.kind, fresh: Boolean(f.fresh) });
        if (f.json) return print(r, true);
        return console.log(`Give this to a fresh subagent with browser tools (the Agent tool${r.model ? `, model "${r.model}"` : ''}), word for word. Do not judge it yourself.${r.resumed ? ' This resumes an interrupted round.' : ''}\n---\n${r.prompt}`);
      }
      if (sub === 'run') {
        const r = await judge.run(rest[0], { kind: f.kind });
        console.log(r.verdict ? `${f.kind}: ${r.verdict.verdict}\n${r.verdict.notes}` : `${f.kind}: no verdict recorded (the run ${r.ok ? 'ended without one' : 'failed'}); cost ${usd(r.usd)}`);
        process.exitCode = r.verdict?.verdict === 'pass' ? 0 : 1;
        return;
      }
      if (sub === 'rounds') {
        const r = judge.rounds(rest[0]);
        if (f.json) return print(r, true);
        const lines = r.rounds.map((x, i) => `${String(i + 1).padStart(2)}. ${x.ts.slice(0, 16)} ${x.verdict.padEnd(4)} ${Object.entries(x.scores).map(([k, v]) => `${k} ${v}`).join('  ')}   weakest: ${x.weakest}`);
        return console.log([`play rounds on ${rest[0]}, bar ${r.bar}:`, ...(lines.length ? lines : ['  none yet']), r.stuck ? 'STUCK: three rounds and the weakest score has not risen: change the approach, not the polish' : ''].filter(Boolean).join('\n'));
      }
      if (sub === 'list' || !sub) {
        const rows = judge.verdicts(rest[0]);
        if (f.json) return print(rows, true);
        return console.log(rows.map((v) => `${v.ts} ${v.bet} ${v.kind.padEnd(7)} ${v.verdict}: ${v.notes.slice(0, 120)}`).join('\n') || 'no verdicts yet');
      }
      break;
    }
    case 'portal': {
      const { portal } = await import('./lib/packs.mjs');
      const at = portal();
      if (sub === 'notify' || f.notify !== undefined) {
        const { notify } = await import('./lib/packs.mjs');
        return console.log(notify().join('\n') || 'nothing new for the owner');
      }
      return console.log(`wrote ${at}: open it in a browser (open it, or ./kit serve .kit/state/portal 4300)`);
    }
    case 'deliver': {
      const r = judge.deliver(sub);
      (await import('./lib/packs.mjs')).refresh();
      return console.log(`delivered to the owner as ${r.id}: ${r.title}`);
    }
    case 'grade': {
      const r = bets.grade(sub, { hit: f.hit, actual: typeof f.actual === 'string' ? f.actual : '', note: typeof f.note === 'string' ? f.note : '' });
      return console.log(`${r.bet} graded ${r.hit ? 'hit' : 'miss'}; actual cost ${usd(r.actualCostUsd)} vs ${usd(r.estCostUsd)} estimated`);
    }
    case 'swarm': {
      const id = rest[0];
      if (sub === 'plan') {
        swarm.plan(id, [].concat(f.part || []));
        return console.log(swarm.renderLead(swarm.lead(id)));
      }
      if (sub === 'lead') {
        const l = swarm.lead(id);
        return print(f.json ? l : swarm.renderLead(l), f.json);
      }
      if (sub === 'run') {
        const r = await swarm.run(id, { dryRun: Boolean(f.dryRun) });
        if (f.json || f.dryRun) return print(r, true);
        for (const p of r.reports) console.log(`${p.ok ? 'ok  ' : 'FAIL'} ${p.part} (${p.place}): ${p.ok ? `${p.changed.length} files, ${usd(p.usd)}` : p.why}`);
        console.log(r.merged ? 'all waves merged as one; kit check green' : `stopped: ${r.why}`);
        process.exitCode = r.merged && r.checkGreen ? 0 : 1;
        return;
      }
      break;
    }
    case 'commit': {
      const done = commits.commit(str(f.m) || str(f.message), { repo: str(f.repo) || '' });
      return console.log(done.length ? done.map((r) => `committed ${r.files} file(s) in ${r.repo === '.' ? 'the team folder' : r.repo}: ${r.sha.slice(0, 8)}`).join('\n') : 'nothing to commit');
    }
    case 'diff':
      return console.log(judge.diff(sub));
    case 'repo': {
      if (sub === 'new') {
        const r = repos.create(rest[0], { kind: str(f.kind) || 'code' });
        return console.log(`made repos/${r.name} (${r.kind}), its own git; its rules are team/rules/${r.name}.json`);
      }
      if (sub === 'link') {
        if (process.env.KIT_RUN || process.env.KIT_JUDGE_RUN || process.env.KIT_WORKER) throw new Error('only the owner links a repo: it opens a folder outside the team to the loop (ask in the outbox, kind external)');
        const r = repos.link(rest[0], rest[1] || '', { kind: str(f.kind) || 'code' });
        return console.log(`linked ${r.dir} as repos/${r.name} (${r.kind}); nothing in it changed\n  detected: roots ${r.detected.roots.join(', ')}; commands ${r.detected.commands.join(', ') || 'none found'}\n  rules: team/rules/${r.name}.json`);
      }
      if (sub === 'list' || !sub) {
        const rows = repos.list();
        if (f.json) return print(rows, true);
        return console.log(rows.map((r) => `${r.name.padEnd(14)} ${r.kind.padEnd(10)} ${path.relative(process.cwd(), r.dir) || '.'}${r.linked ? `  (linked ${r.linked})` : ''}`).join('\n') || 'no repos yet: ./kit repo new NAME --kind code');
      }
      break;
    }
    case 'kickoff': {
      const k = kickoff.status(bets.all());
      for (const p of k.phases) console.log(`${p.problem ? '·' : '✓'} ${p.key.padEnd(12)} ${p.problem || p.path}${p.problem ? `\n    ${p.how}${p.sections ? `\n    sections: ${p.sections.map((s) => `## ${s}`).join(', ')}` : ''}` : ''}`);
      return console.log(`${k.done ? '✓' : '·'} sign-off     ${k.signoff}`);
    }
    case 'models': {
      const m = config().models || {};
      return console.log(Object.entries(m).map(([k, v]) => `${k.padEnd(11)} ${v}`).join('\n') + '\n(team/config.json "models": the lead passes these as the model when it starts each session and subagent)');
    }
    case 'role': {
      // the guard records the role when it sees this command, before it runs; say what it may do, or that none is (I-86)
      const roles = { make: 'make: research, design, build and fix; never score the product', play: 'play: you are the player. You see the product through the browser and ./kit; repos/, team/design/, team/research/ and git are closed to you, and you write only evidence under team/judge/', lead: 'lead: run make and play, read them, steer; build and score nothing yourself', ask: "ask: the owner's own session; you carry their words to the team and may relay them (--via-chat)" };
      if (sub && !roles[sub]) throw new Error('kit role make|play|lead|ask');
      const had = (() => { try { return Object.values(JSON.parse(fs.readFileSync(path.join(root(), '.kit', 'state', 'roles.json'), 'utf8'))); } catch { return []; } })();
      if (!sub || !had.includes(sub)) return console.log(!sub && had.length ? `registered here: ${[...new Set(had)].join(', ')}` : `none is registered: no session in this folder ${sub ? `registered as ${sub}` : 'has a role'} (the kit guard records one when a Claude Code session here runs ./kit role make|play|lead|ask)`);
      return console.log(`a session in this folder registered as ${roles[sub]}`); // which one asks, it cannot tell
    }
    case 'wait': {
      const { wait } = await import('./lib/wait.mjs');
      const changed = await wait({ maxSeconds: num(f.max) ?? 3600 });
      return console.log(changed ? `the owner wrote: ${changed.join(', ')}: run the next cycle now` : 'no word from the owner yet');
    }
    case 'serve': {
      const { serve } = await import('./lib/serve.mjs');
      const port = Number(rest[0] || process.env.PORT || 4200);
      serve(sub || '.', port);
      return console.log(`serving ${sub || '.'} at http://localhost:${port}`);
    }
    case 'kb': {
      if (sub === 'new') return console.log(`wrote ${vault.create(rest[0], rest.slice(1).join(' '), { source: str(f.source) || '' })}`);
      if (sub === 'index') return console.log(`rebuilt ${vault.index()}`);
      if (sub === 'stale') return console.log(vault.stale().map((n) => `${n.file} (checked ${n.meta.checked || n.meta.date || 'never'})`).join('\n') || 'nothing due a recheck');
      const all = vault.notes().filter((n) => !f.type || n.meta.type === f.type);
      return console.log(all.map((n) => `${(n.meta.type || '?').padEnd(9)} ${n.file}  ${n.meta.title || ''}`).join('\n') || 'no notes yet: ./kit kb new TYPE "TITLE" --source S');
    }
    case 'lesson': {
      if (sub === 'add') return console.log(`queued ${vault.learn(rest.join(' '), { evidence: str(f.evidence) || '', bet: str(f.bet) || '' }).id}`);
      if (sub === 'absorb') return console.log(`absorbed ${vault.absorb(rest[0], { step: str(f.step) || '', commit: str(f.commit) || '' }).id}`);
      if (sub === 'drop') return console.log(`dropped ${vault.dropLesson(rest[0], { note: str(f.note) || '' }).id}`);
      const st = vault.stats();
      const open = vault.openLessons();
      return console.log(`${open.length} open, ${st.absorbed} absorbed (absorption ${st.rate == null ? '-' : `${Math.round(st.rate * 100)}%`})\n${open.map((l) => `${l.id} ${l.symptom}\n      seen: ${l.evidence}`).join('\n')}`);
    }
    case 'replay': {
      const rp = await import('./lib/replay.mjs');
      const r = await rp.replay({ only: f.file ? [str(f.file)] : [] });
      console.log(rp.render(r));
      process.exitCode = r.ok === false ? 1 : 0;
      return;
    }
    case 'app': {
      if (sub === 'stop') return console.log((await judge.appDown()) ? 'stopped' : 'the kit had not started it');
      const r = await judge.appUp({ fresh: sub === 'restart' });
      return console.log(r.urls.length ? r.urls.map((u) => `${u.repo}: ${u.url}`).join('\n') : 'no repo has an "app" url in team/rules/<repo>.json');
    }
    case 'browse': {
      const steps = [sub, ...rest].filter(Boolean);
      if (f.file) steps.push(...fs.readFileSync(str(f.file), 'utf8').split('\n'));
      if (!steps.length) return console.log(`./kit browse "STEP" "STEP" ... [--file steps.txt] [--out team/judge/B-...]\nsteps:\n${Object.entries(browser.STEPS).map(([k, v]) => `  ${k.padEnd(24)}${v}`).join('\n')}`);
      const r = await browser.browse(steps, { out: str(f.out) || '' });
      for (const l of r.lines) console.log(l);
      for (const x of r.files) console.log(`saved ${x}`);
      for (const e of r.errors) console.log(`ERROR ${e}`);
      process.exitCode = r.errors.some((e) => e.startsWith('step')) ? 1 : 0;
      return;
    }
    case 'lock': {
      const i = process.argv.indexOf('--');
      process.exitCode = swarm.lock(sub, i < 0 ? [] : process.argv.slice(i + 1));
      return;
    }
    case 'run': {
      const bad = runner.badArgs(f, [sub, ...rest]);
      if (bad || f.help) {
        console.log([bad, runner.USAGE].filter(Boolean).join('\n'));
        process.exitCode = bad ? 2 : 0;
        return;
      }
      const many = num(f.cycles) > 1 && !f.dryRun;
      const rs = many ? await runner.runMany({ cycles: num(f.cycles), budget: num(f.budget), retry: Boolean(f.retry), onCycle: (r, i) => console.log(runner.cycleLines(r, i)) }) : [await runner.run({ dryRun: Boolean(f.dryRun), budget: num(f.budget), cycles: num(f.cycles), retry: Boolean(f.retry) })];
      const out = runner.report(rs, { many });
      console.log(out.text);
      process.exitCode = out.code;
      return;
    }
    case undefined:
    case 'help':
    case '-h':
    case '--help':
      return console.log(HELP);
  }
  throw new Error(`unknown command: ${[cmd, sub].filter(Boolean).join(' ')} (./kit help)`);
}

main().catch((e) => {
  console.error(`kit: ${e.message}`);
  process.exitCode = 2;
});
