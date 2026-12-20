// The loop commits its own work through one door: each repo with changes is committed in its own git after its own
// check, then the team folder (designs, research, knowledge, product journeys, and the kit's record: bets, inbox,
// outbox, ledger, judge evidence, so the team's history is in git too). Nothing that looks like a secret.
import { execFileSync } from 'node:child_process';
import * as check from './check.mjs';
import * as repos from './repos.mjs';
import { root } from './store.mjs';

const SECRET = /(^|\/)(\.env(\..+)?|.+\.(pem|key|p12|pfx|keystore)|id_(rsa|ed25519|ecdsa)[^/]*|credentials[^/]*|secrets?\.[^/]+|\.npmrc|\.pypirc)$/i;
// what ./kit writes all the time, and the repos (each its own git): not "uncommitted work" for a gate
export const KIT_STATE = ['team/ledger', 'team/bets', 'team/judge', '.kit/state', 'repos'];

const status = (name) => {
  const ex = name === '.' ? ['.', ...KIT_STATE.map((d) => `:(exclude)${d}`)] : ['.'];
  try {
    return repos.git(name, ['status', '--porcelain', '--', ...ex]).split('\n').filter(Boolean);
  } catch {
    return [];
  }
};

/** Uncommitted changes in the team folder (outside the kit's own state) and in every repo. */
export function dirty() {
  const out = status('.');
  for (const r of repos.list()) out.push(...status(r.name).map((l) => `${l.slice(0, 3)}${r.name}:${l.slice(3)}`));
  return out;
}

function commitOne(name, message) {
  const g = (a) => repos.git(name, a);
  // the team folder's commit carries the kit's record too; .kit/state and repos/ are gitignored
  g(['add', '-A']);
  const staged = g(['diff', '--cached', '--name-only']).split('\n').filter(Boolean);
  const secrets = staged.filter((f) => SECRET.test(f));
  if (secrets.length) {
    g(['reset', '-q', '--', ...secrets]);
    throw new Error(`refused: these look like secrets and were unstaged; add them to .gitignore:\n  ${secrets.join('\n  ')}`);
  }
  if (!staged.length) return null;
  const r = name === '.' ? check.render(check.runStatic({ teamOnly: true })) : check.render(check.runStatic({ repo: name }), check.runCommands({ repo: name }));
  if (!r.ok) {
    g(['reset', '-q']);
    throw new Error(`kit check is red for ${name === '.' ? 'the team folder' : name}, nothing committed there:\n${r.text}`);
  }
  const who = (k, d) => {
    try {
      return g(['config', k]) || d;
    } catch {
      return d;
    }
  };
  g(['-c', `user.name=${who('user.name', 'kit loop')}`, '-c', `user.email=${who('user.email', 'loop@localhost')}`, 'commit', '-qm', message.trim()]);
  return { repo: name, sha: g(['rev-parse', 'HEAD']), files: staged.length };
}

/** Commit every repo with changes (or only `repo`), then the team folder. Returns what was committed. */
export function commit(message, { repo = '' } = {}) {
  if (!String(message || '').trim()) throw new Error('-m: what changed and why, starting with the bet id when there is one');
  const names = repo ? [repo] : [...repos.list().map((r) => r.name), '.'];
  const done = [];
  for (const n of names) {
    if (n === '.' && !isGit(root())) continue;
    const r = commitOne(n, message);
    if (r) done.push(r);
  }
  return done;
}

function isGit(dir) {
  try {
    execFileSync('git', ['rev-parse', '--git-dir'], { cwd: dir, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
