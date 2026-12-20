// The owner's protected files: the owner's words and the kit's config change only in a commit the owner made.
// A leaf (store only), so the agenda's P0 stop and the doorbell's stop banner read the same list without a cycle.
import { execFileSync } from 'node:child_process';
import { file } from './store.mjs';

export const PROTECTED = ['CLAUDE.md', 'team/config.json', 'team/repos.json', 'product/brief.md', 'product/vision.md', 'product/users.md', 'product/non-goals.md', '.claude/settings.json'];

/** Owner files and kit config with uncommitted edits: the loop must not build on a change nobody committed. */
export function protectedEdits() {
  try {
    const out = execFileSync('git', ['status', '--porcelain', '--', ...PROTECTED], { cwd: file(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\n').filter(Boolean).map((l) => l.slice(3));
  } catch {
    return [];
  }
}
