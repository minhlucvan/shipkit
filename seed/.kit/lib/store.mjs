// Shared storage for the kit: the project root, append-only JSONL logs merged by id, ids, time and config.
// Every log is append-only: a record is added, later records with the same id are merged over it.
import fs from 'node:fs';
import path from 'node:path';

export function root() {
  if (process.env.KIT_ROOT) return path.resolve(process.env.KIT_ROOT);
  let d = process.cwd();
  for (;;) {
    if (fs.existsSync(path.join(d, 'team/config.json'))) return d;
    const up = path.dirname(d);
    if (up === d) throw new Error('not inside a kit project (no team/config.json above this folder)');
    d = up;
  }
}

export const file = (...parts) => path.join(root(), ...parts);

/** UTC timestamp to the second, e.g. 2026-12-19T08:00:00Z */
export const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Under node's test runner: it sets NODE_TEST_CONTEXT in each test file's process, and every kit process a test
 * starts inherits it. A real shell never has it, so a test switch below never reaches a real run. */
export const underTest = () => Boolean(process.env.NODE_TEST_CONTEXT);

/** The time now, for what waits on the clock (a failed run's next try). Under a test, KIT_NOW (an ISO time) when set:
 * a test moves the clock and never sleeps; a real run ignores it. */
export const clock = () => (underTest() && process.env.KIT_NOW ? new Date(process.env.KIT_NOW) : new Date());

/** A time as the owner reads it on the portal and the phone: HH:MM, local. */
export const hhmm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Local calendar date as YYYY-MM-DD. Under a test, today is KIT_TODAY when set (a test pins its day, so state it
 * adds up across steps, like the day's spend, cannot cross a real midnight); a real run ignores it. A given date is
 * always that date. */
export function localDate(d) {
  if (!d && underTest() && process.env.KIT_TODAY) return process.env.KIT_TODAY;
  return (d || new Date()).toLocaleDateString('sv-SE');
}

const logFile = (rel) => (process.env.KIT_LOG_ROOT ? path.join(process.env.KIT_LOG_ROOT, rel) : file(rel));

export function readLog(rel) {
  const p = logFile(rel);
  if (!fs.existsSync(p)) return [];
  return fs
    .readFileSync(p, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

export function append(rel, rec) {
  const p = logFile(rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.appendFileSync(p, `${JSON.stringify(rec)}\n`);
  return rec;
}

/** All records of a log merged by id, in first-seen order. */
export function merged(rel) {
  const out = new Map();
  for (const r of readLog(rel)) out.set(r.id, { ...(out.get(r.id) || {}), ...r });
  return out;
}

/** Next id of the form PREFIX-YYYYMMDD-NN among the ids given. */
export function nextId(prefix, ids) {
  const stem = `${prefix}-${localDate().replaceAll('-', '')}`;
  const n = 1 + [...ids].filter((k) => k.startsWith(stem)).length;
  return `${stem}-${String(n).padStart(2, '0')}`;
}

export const DEFAULT_CONFIG = {
  caps: { constitutionLines: 150, skills: 9, skillLines: 200, agents: 12 },
  // windDownPct: at this share of the day's budget the loops finish what is in hand and start nothing new
  budget: { perCycleUsd: 2, perDayUsd: 20, windDownPct: 0.8 },
  // the model each loop and the player run on (the lead passes them when it starts sessions and subagents):
  // judgement-heavy work on the strongest model, steering and routine checks on a cheaper one
  models: { lead: 'sonnet', make: 'opus', play: 'sonnet', player: 'opus', specialist: 'opus' },
  // USD per million tokens [input, output, cache read, cache write]; without a cache-write price, writes are 1.25x
  // input (5 min) or 2x (1 h); fast 2x. Prices open sessions from their transcripts, and ./kit run's non-Claude
  // models (Claude runs keep the cost Claude Code reports, which prices every model as if it were Claude).
  prices: {
    'claude-fable-5-2': [8, 40, 0.2],
    'claude-opus-5-5': [4, 20, 0.2],
    'claude-sonnet-5-5': [2, 10, 0.1],
    'claude-haiku-5-5': [0.1, 0.5, 0.01],
    // DeepSeek at peak hours (off-peak is half), api-docs.deepseek.com/quick_start/pricing, read 2026-12-20:
    // [cache miss, output, cache hit, cache miss]: writing the cache costs no more than a miss
    'deepseek-flash': [0.3, 1.2, 0.006, 0.3],
    'deepseek-v4-pro': [1.32, 3.96, 0.044, 1.32],
    'deepseek-chat': [0.3, 1.2, 0.006, 0.3],
    'deepseek-reasoner': [0.3, 1.2, 0.006, 0.3],
  },
  // the play loop's bar: every dimension scored 1-10 by a player who did not build it; the bet reaches the owner
  // only when each one is at the bar. 10 = as good as the best reference; 8 = a good release; 6 = a prototype.
  quality: {
    bar: 8,
    dimensions: {
      task: 'a first-time user does the real job end to end, with no hints',
      feel: 'every action answers at once, with motion and feedback; smooth, no jank',
      look: 'the picked direction (product/taste/), consistent and finished: no placeholder, no default UI',
      clarity: 'what to do next is obvious without reading',
      delight: 'the user wants to keep going: it is fun, or satisfying, not merely working',
      robustness: 'reload, back, phone size, offline, wrong input: nothing breaks',
    },
  },
  // paid tools the owner allows: { NAME: { env: ["KEY"], capUsd: N } } (see ./kit tool)
  tools: {},
  weeklyReviewDays: 7,
  ownerUsdPerHour: 60,
  askAboveUsd: 30,
  previewUi: 'new',
  killCostMultiple: 2,
  wip: 1,
  stuckAfter: 3,
  lessonsCap: 20,
  recheckDays: 60,
  monthlyDays: 30,
  calibrateAfter: 5,
  swarm: { earnAfter: 3, maxWorkers: 3, setup: '', linkDeps: ['node_modules', '.venv'], portBase: 4100, portsPerWorker: 10 },
  reviewer: {
    name: 'claude',
    model: '',
    perRunUsd: 1,
    permissionMode: 'default',
    allowedTools: ['Bash(./kit diff *)', 'Bash(./kit check *)', 'Bash(./kit floor *)', 'Bash(./kit judge record *)', 'Read', 'Grep', 'Glob'],
    disallowedTools: ['Edit', 'Write'],
  },
  judge: {
    name: 'claude',
    model: '',
    perRunUsd: 2,
    permissionMode: 'acceptEdits',
    allowedTools: ['Bash(./kit judge record *)', 'Bash(./kit browse *)', 'Read(/product/**)', 'Read(/team/judge/**)', 'Write(/team/judge/**)', 'Edit(/team/judge/**)', 'Bash(curl *)'],
    disallowedTools: ['Read(/repos/**)', 'Read(/team/research/**)', 'Read(/team/design/**)', 'Read(/team/bets/**)', 'Read(/team/ledger/**)', 'Edit(/repos/**)', 'Edit(/product/**)', 'Edit(/.kit/**)', 'Edit(/team/bets/**)', 'Edit(/team/ledger/**)', 'Edit(/team/design/**)', 'Edit(/team/research/**)', 'Edit(/team/rules/**)', 'Edit(/team/config.json)', 'Edit(/team/repos.json)'],
  },
  agent: {
    name: 'claude',
    permissionMode: 'acceptEdits',
    allowedTools: ['Bash(./kit *)', 'Read', 'Edit', 'Write', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'Bash(git status *)', 'Bash(git diff *)', 'Bash(git log *)', 'Bash(git -C * status*)', 'Bash(git -C * diff*)', 'Bash(git -C * log*)', 'Bash(git -C * show*)'],
    model: '',
    disallowedTools: [
      'Bash(./kit outbox approve *)', 'Bash(./kit outbox deny *)', 'Bash(./kit outbox answer *)',
      'Edit(/product/brief.md)', 'Edit(/product/vision.md)', 'Edit(/product/users.md)',
      'Edit(/product/non-goals.md)', 'Edit(/team/ledger/**)', 'Bash(./kit judge record *)',
      'Edit(/team/config.json)', 'Edit(/team/repos.json)', 'Edit(/team/bets/**)', 'Edit(/.kit/**)', 'Edit(/kit)',
      'Bash(./kit check --adopt*)', 'Bash(./kit cost log *)', 'Bash(./kit repo link *)',
    ],
  },
};

export function config() {
  const p = file('team/config.json');
  const user = JSON.parse(fs.readFileSync(p, 'utf8'));
  const c = { ...DEFAULT_CONFIG, ...user };
  for (const k of ['caps', 'budget', 'models', 'prices', 'quality', 'agent', 'swarm', 'judge', 'reviewer']) c[k] = { ...DEFAULT_CONFIG[k], ...(user[k] || {}) };
  // the kit's tool limits always hold; a project only adds to them (its stack's commands, its own denials)
  for (const k of ['agent', 'judge', 'reviewer']) {
    for (const t of ['allowedTools', 'disallowedTools']) c[k][t] = [...new Set([...DEFAULT_CONFIG[k][t], ...(user[k]?.[t] || [])])];
  }
  return c;
}

/** The team folder's secrets: .env (gitignored), KEY=value lines. Only `./kit tool` passes them on, to the
 * project's own tools: an agent uses a key through a tool and never reads it. */
export function secrets() {
  const p = file('.env');
  if (!fs.existsSync(p)) return {};
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

export const usd = (x) => (x == null ? 'n/a' : `$${Number(x).toFixed(2)}`);
