import { execFileSync } from 'node:child_process'

/*
 * The board gate. {{project}} has no design kit yet, so it is inert: a change that names a board has nothing to shoot or
 * diff. When a design kit lands (`design.config.json` and a `{{project}}-design-system` skill), the refusals come back
 * here and nothing else in the tracker changes.
 */

/** The source hash a board's report must cover; empty because no project has a design gate configured yet. */
export function boardHash(_root: string, _board: string): string {
  return ''
}

/** The boards a change names. Empty until a route map exists. */
export function namedBoards(_brief: string, _flows: string, _known: string[]): string[] {
  return []
}

/** What stops a board-owning change from landing. Nothing, until a design kit exists. */
export function designRefusals(
  _root: string,
  _input: { named: string[]; changed: string[]; verification: string },
): string[] {
  return []
}

/**
 * The files changed since the change started: the uncommitted work and the untracked files. The gate's own diff is
 * read from the repository, so it is never a claim in a note.
 */
export function changedSinceChange(root: string, _change: string): string[] {
  const run = (args: string[]): string[] => {
    try {
      return execFileSync('git', args, { cwd: root, encoding: 'utf8' })
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    } catch {
      return []
    }
  }
  return [
    ...new Set([
      ...run(['diff', '--name-only', 'HEAD']),
      ...run(['ls-files', '--others', '--exclude-standard']),
    ]),
  ]
}
