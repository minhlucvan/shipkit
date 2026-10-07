import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { compareLifecycleSkills, LIFECYCLE_HOME, type SkillSet, withGeneratedSkills } from './skills'

/**
 * `pnpm sync:openspec-skills` copies the OpenSpec CLI's lifecycle skills into `<root>/.agents/skills/`.
 * It refuses to copy nothing: a bridge that silently copies zero files would make the drift check pass.
 *
 * `root` is a parameter rather than a path derived from where this file lives, which is what lets
 * `scripts/sync-openspec-skills.ts` stay a shim (`add-dev-openspec-package`).
 */
export function syncOpenspecSkillsMain(root: string, args: string[]): void {
  const dryRun = args.includes('--dry-run')
  withGeneratedSkills((expected, sourceDir) => {
    const names = Object.keys(expected)
    if (names.length === 0) throw new Error('the CLI produced no lifecycle skills. Refusing to continue.')
    const actual: SkillSet = {}
    for (const n of names) {
      const f = join(root, LIFECYCLE_HOME, n, 'SKILL.md')
      if (existsSync(f)) actual[n] = readFileSync(f, 'utf8')
    }
    const stale = compareLifecycleSkills(expected, actual)
    console.log(`sync:openspec-skills: ${names.length} generated, ${stale.length} to write`)
    if (dryRun) return
    for (const n of names) {
      const target = join(root, LIFECYCLE_HOME, n)
      rmSync(target, { recursive: true, force: true }) // replaced, never merged
      mkdirSync(target, { recursive: true })
      cpSync(join(sourceDir, n), target, { recursive: true })
    }
    console.log(`sync:openspec-skills: wrote ${names.length} skills into ${LIFECYCLE_HOME}`)
  })
}
