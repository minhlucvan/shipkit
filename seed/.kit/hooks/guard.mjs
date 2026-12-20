// The harness guard: Claude Code runs this before every tool call (PreToolUse, matcher "*"), so a new rule here
// applies at once, with no new session: the settings that point at it are read only when a session starts. It writes each
// call to team/ledger/tools.jsonl and refuses, failing closed, edits to the kit's own state and the owner's files.
// Exit 2 blocks the call and tells the agent why. Rules here are limits, not requests.
import fs from 'node:fs';
import path from 'node:path';

// the owner's secrets: no agent reads or writes them; `./kit tool` hands them to the project's tools
const SECRET = /^\.env(\.[\w.-]+)?$/;
const SECRET_IN_CMD = /(^|[\s'"=<>/])\.env(\.[\w.-]+)?($|[\s'";|&)])/;
const PROTECTED = [/^team\/ledger\//, /^team\/bets\//, /^\.kit\/(?!state\/)/, /^\.kit\/state\/roles\.json$/, /^kit$/, /^team\/(config|repos)\.json$/, /^\.claude\/settings(\.local)?\.json$/];
// The owner's files: in an open session the harness asks the owner (settings "ask"); an unattended run never edits them.
const OWNER = /^product\/(brief|vision|users|non-goals)\.md$/;
const unattended = () => Boolean(process.env.KIT_RUN || process.env.KIT_JUDGE_RUN || process.env.KIT_WORKER);
// the owner's Claude Code transcripts prove what they typed: no command redirects or edits them
const CHATS = /\b(KIT_TRANSCRIPTS|CLAUDE_CONFIG_DIR)\s*=|(>>?|\btee\b|\bcp\b|\bmv\b|\brm\b|\bsed\s+-i\b)[^|;&]*\.claude\/projects\//;
const OWNER_ONLY = /\boutbox\s+(approve|deny|answer)\b|\brepo\s+link\b/;
// I-74: the owner's words are relayed only from the owner's own session (/ask), never a loop's or a worker's
const RELAY = /(^|\s)--(via-chat|quote)(\s|=|$)/;
// Paths are matched from the project root only ("./team/ledger/", not "seed/team/ledger/"), so a project that develops
// a kit in a subfolder is not blocked, and the running kit is still protected.
const WRITES_INTO = /(>>?|\btee\b|\bcp\b|\bmv\b|\brm\b|\btruncate\b|\bsed\s+-i\b|\bperl\s+-[a-z]*i)[^|;&]*?(^|[\s'"=])(\.\/)?(team\/(ledger|bets)\/|team\/(config|repos)\.json|\.kit\/(?!state\/)|\.kit\/state\/roles\.json)/;

// A session's role, set when it runs `./kit role NAME` (its first command under /lead). The play session is a
// player: it sees the product, never how it was built, and writes only its evidence. Its subagents share its id.
const ROLES = (rootDir) => path.join(rootDir, '.kit', 'state', 'roles.json');
const BEHIND = /(^|[\s'"=(])(\.\/)?(repos|team\/design|team\/research)(\/|$|[\s'"])/;

function roleOf(call, rootDir) {
  const id = call.session_id || '';
  let roles = {};
  try {
    roles = JSON.parse(fs.readFileSync(ROLES(rootDir), 'utf8'));
  } catch {}
  const m = call.tool_name === 'Bash' && String(call.tool_input?.command || '').match(/^\s*\.\/kit\s+role\s+(make|play|lead|ask)\b/);
  // ask relays the owner's words: no loop's session, and no cycle or worker, makes itself ask (I-74)
  if (m?.[1] === 'ask' && ((roles[id] && roles[id] !== 'ask') || unattended())) return { role: roles[id] || '', refused: `a ${roles[id] || 'kit run cycle or swarm worker'} session cannot become ask: only the owner's own session (/ask) can relay the owner's words` };
  if (m && id) {
    roles[id] = m[1];
    fs.mkdirSync(path.dirname(ROLES(rootDir)), { recursive: true });
    fs.writeFileSync(ROLES(rootDir), JSON.stringify(roles));
  }
  return { role: roles[id] || '' };
}

function asPlayer(call, rootDir) {
  const t = call.tool_name;
  const i = call.tool_input || {};
  const p = i.file_path || i.notebook_path || i.path || '';
  const rel = p ? path.relative(rootDir, path.resolve(rootDir, p)) : '';
  const why = 'the player sees the product, not how it was built: play it through the browser and ./kit';
  if (['Read', 'Grep', 'Glob'].includes(t) && (BEHIND.test(` ${rel}`) || BEHIND.test(` ${i.pattern || ''}`) || (t !== 'Read' && !p && /repos|design|research/.test(String(i.pattern || ''))))) return why;
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(t) && !/^team\/judge\//.test(rel)) return 'the player writes only its evidence, under team/judge/';
  if (t === 'Bash') {
    const cmd = String(i.command || '').replace(/(^|[;&|(]\s*)(\.\/kit\b[^;&|]*)/g, (m, pre) => `${pre}./kit`);
    if (/(^|[\s;&|(])git\b/.test(cmd) || BEHIND.test(cmd)) return why;
  }
  return '';
}

function decide(call, rootDir) {
  const t = call.tool_name;
  const i = call.tool_input || {};
  const { role, refused } = roleOf(call, rootDir);
  if (refused) return refused;
  if (role === 'play') {
    const w = asPlayer(call, rootDir);
    if (w) return w;
  }
  // a session that never ran ./kit role is the least trusted: ask is explicit (the ask skill registers it)
  if (t === 'Bash' && RELAY.test(String(i.command || '')) && (role !== 'ask' || unattended())) {
    const where = unattended() ? 'a kit run cycle or a swarm worker' : role ? `a ${role} session` : 'a session that has not run ./kit role ask';
    return `only the owner's own session (/ask) can relay the owner's words: --via-chat and --quote are refused in ${where}`;
  }
  if (['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(t)) {
    const p = path.relative(rootDir, path.resolve(rootDir, i.file_path || i.notebook_path || ''));
    if (SECRET.test(p)) return `${p} holds the owner's secrets: use them through a tool (./kit tool NAME), never read them`;
  }
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(t)) {
    const rel = path.relative(rootDir, path.resolve(rootDir, i.file_path || i.notebook_path || ''));
    if (PROTECTED.some((re) => re.test(rel))) return `${rel} is written only by ./kit or by the owner in their own editor`;
    if (OWNER.test(rel) && unattended()) return `${rel} is the owner's: propose the change in the outbox`;
  }
  if (t === 'Bash') {
    const cmd = String(i.command || '');
    // a ./kit command's quoted text (a note, a commit message, the owner's quote) is data, not a path it writes:
    // look only at the shell around it
    const shell = cmd.replace(/(^|[;&|(]\s*)(\.\/kit\b[^;&|]*)/g, (m, pre, k) => pre + k.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""'));
    if (SECRET_IN_CMD.test(shell)) return 'this command touches .env, the owner\'s secrets: use them through a tool (./kit tool NAME)';
    if (WRITES_INTO.test(shell)) return 'this command writes into the kit\'s state (team/ledger/, team/bets/, .kit/, team/config.json or team/repos.json): use ./kit';
    if (OWNER_ONLY.test(cmd) && unattended()) return 'only the owner decides outbox requests and links repos';
    if (CHATS.test(shell)) return 'the owner\'s chats are how the kit knows their words: never point the kit elsewhere or write into them';
  }
  return '';
}

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  const rootDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let call;
  let why;
  try {
    call = JSON.parse(raw);
    why = decide(call, rootDir);
  } catch (e) {
    call = {};
    why = `the guard could not read the call (${e.message}): refused`;
  }
  try {
    const p = path.join(rootDir, 'team', 'ledger', 'tools.jsonl');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const input = call.tool_input || {};
    fs.appendFileSync(p, `${JSON.stringify({ ts: new Date().toISOString(), session: call.session_id || '', tool: call.tool_name || '?', input: String(input.command || input.file_path || '').slice(0, 200), run: process.env.KIT_RUN ? 'cycle' : process.env.KIT_JUDGE_RUN ? 'judge' : process.env.KIT_WORKER || 'session', ...(why ? { refused: why } : call.tool_name === 'Bash' && RELAY.test(String(input.command || '')) ? { relay: true } : {}) })}\n`);
  } catch {}
  if (why) {
    process.stderr.write(`refused by the kit guard: ${why}\n`);
    process.exit(2);
  }
  process.exit(0);
});
