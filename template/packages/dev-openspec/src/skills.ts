/**
 * The OpenSpec CLI's lifecycle skills, and the comparison that keeps ours equal to them.
 *
 * WHY A BRIDGE. The CLI writes skills to a per-tool directory (`.claude/skills`, `.codex/skills`, ...) and
 * knows nothing about `.agents/skills`. To keep ONE roster in ONE place we generate in a throwaway project
 * and copy the result across. `pnpm sync:openspec-skills` writes; `check.ts` `skill-roster` diffs.
 *
 * A generated skill is never hand-edited: the next sync replaces it. Repo rules live in AGENTS.md and
 * openspec/README.md.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

/** The tool id used for generation. Only the directory the CLI writes to depends on it; we copy the files. */
export const GENERATION_TOOL = 'claude'
const CLI_SKILLS_DIR = join('.claude', 'skills')
export const LIFECYCLE_HOME = join('.agents', 'skills')

/** A skill name mapped to its `SKILL.md` content. */
export type SkillSet = Record<string, string>

/** The CLI entry, found by walking up from the entry the package exports (its `exports` hides package.json). */
function cliEntry(): string {
  const require = createRequire(import.meta.url)
  let dir = dirname(require.resolve('@fission-ai/openspec'))
  while (!existsSync(join(dir, 'package.json'))) {
    const up = dirname(dir)
    if (up === dir) throw new Error('could not find the @fission-ai/openspec package root')
    dir = up
  }
  const manifestPath = join(dir, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { bin?: string | Record<string, string> }
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.openspec
  if (bin === undefined) throw new Error('@fission-ai/openspec declares no `openspec` bin')
  return join(dirname(manifestPath), bin)
}

/** Generate the CLI's lifecycle skills in a scratch project and hand them to `fn` before it is removed. */
export function withGeneratedSkills<T>(fn: (skills: SkillSet, sourceDir: string) => T): T {
  const scratch = mkdtempSync(join(tmpdir(), 'openspec-skills-'))
  try {
    execFileSync(process.execPath, [cliEntry(), 'init', '--tools', GENERATION_TOOL], {
      cwd: scratch,
      env: { ...process.env, OPENSPEC_TELEMETRY: '0' },
      stdio: 'ignore',
    })
    const skillsRoot = join(scratch, CLI_SKILLS_DIR)
    const out: SkillSet = {}
    if (existsSync(skillsRoot)) {
      for (const entry of readdirSync(skillsRoot, { withFileTypes: true })) {
        const file = join(skillsRoot, entry.name, 'SKILL.md')
        if (entry.isDirectory() && existsSync(file)) out[entry.name] = readFileSync(file, 'utf8')
      }
    }
    return fn(out, skillsRoot)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

export function generateLifecycleSkills(): SkillSet {
  return withGeneratedSkills((skills) => skills)
}

/**
 * Compare a fresh generation against the repository's copies. Pure, so the arm that matters (a hand edit
 * is caught) can be tested without running the CLI.
 * @returns one finding per difference; empty means they agree.
 */
export function compareLifecycleSkills(expected: SkillSet, actual: SkillSet): string[] {
  const findings: string[] = []
  for (const [name, content] of Object.entries(expected)) {
    const have = actual[name]
    if (have === undefined)
      findings.push(`${LIFECYCLE_HOME}/${name}/SKILL.md is missing; run pnpm sync:openspec-skills.`)
    else if (have !== content)
      findings.push(
        `${LIFECYCLE_HOME}/${name}/SKILL.md differs from the CLI output; re-run pnpm sync:openspec-skills and move any local rule into AGENTS.md.`,
      )
  }
  return findings
}
