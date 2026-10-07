import { execFileSync } from 'node:child_process'

export interface Reverted {
  sha: string
  reason: string
}

const START = '<!-- protected:start -->'
const END = '<!-- protected:end -->'
const INSTRUCTIONS = /^(AGENTS\.md|\.agents\/skills\/{{project}}-[a-z-]+\/SKILL\.md)$/
const TEST_OR_CHECK = /(\.test\.ts$|\.feature$|^scripts\/lib\/checks\/)/
const CURATE = /^chore\(learn\): curate/

const git = (root: string, ...a: string[]) =>
  execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })

/** 1-based inclusive line ranges of each protected region, markers included. */
function regions(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let from = 0
  text.split('\n').forEach((line, n) => {
    if (line.includes(START)) from = n + 1
    else if (line.includes(END) && from) {
      out.push([from, n + 1])
      from = 0
    }
  })
  return out
}

/** Old-side line ranges a commit changed in one file; a pure insertion is the line it follows. */
function touched(root: string, sha: string, file: string): Array<[number, number, boolean]> {
  const diff = git(root, 'show', '-U0', '--format=', sha, '--', file)
  return [...diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+/gm)].map((m) => {
    const at = Number(m[1])
    const n = m[2] === undefined ? 1 : Number(m[2])
    return [at, n === 0 ? at : at + n - 1, n === 0]
  })
}

function hitsProtected(root: string, sha: string, file: string): boolean {
  const before = git(root, 'show', `${sha}^:${file}`)
  const spans = regions(before)
  return touched(root, sha, file).some(([a, b, insert]) =>
    spans.some(([s, e]) => (insert ? a >= s && a < e : a <= e && b >= s)),
  )
}

/** Why a learn commit must not stand, or '' when it may. */
function verdict(root: string, sha: string, subject: string): string {
  const changes = git(root, 'show', '--name-status', '--format=', sha)
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t') as [string, string])
  for (const [status, file] of changes) {
    if (status === 'D' && TEST_OR_CHECK.test(file)) return `deletes ${file}, a test or check`
    if (status === 'M' && file.startsWith('scripts/lib/checks/')) return `edits the existing check ${file}`
    if ((status === 'M' || status === 'D') && hitsProtected(root, sha, file))
      return `touches a protected region in ${file}`
  }
  if (CURATE.test(subject)) {
    const net = git(root, 'show', '--numstat', '--format=', sha)
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split('\t') as [string, string, string])
      .filter(([, , file]) => INSTRUCTIONS.test(file))
      .reduce((sum, [added, deleted]) => sum + Number(added) - Number(deleted), 0)
    if (net > 0) return `a curate commit made the instruction files ${net} lines longer`
  }
  return ''
}

/** Reverts each `chore(learn)` commit since `since` that weakens a guardrail or grows the instruction files on curate. */
export function guardLearn(root: string, since: string): Reverted[] {
  const commits = git(root, 'log', '--format=%H%x09%s', `${since}..HEAD`)
    .split('\n')
    .filter((l) => l.includes('\tchore(learn)'))
    .map((l) => l.split('\t') as [string, string])
  const out: Reverted[] = []
  for (const [sha, subject] of commits) {
    const reason = verdict(root, sha, subject)
    if (!reason) continue
    try {
      git(root, 'revert', '--no-edit', sha)
      out.push({ sha, reason })
    } catch {
      git(root, 'revert', '--abort')
      out.push({ sha, reason: `${reason} (the revert conflicted; left in place for the owner)` })
    }
  }
  return out
}
