import type { RepoCheck } from '@{{project}}/dev-core'
import { frontmatter, read, rel, walk } from '@{{project}}/dev-core'
import { compareLifecycleSkills, generateLifecycleSkills, type SkillSet } from '@{{project}}/dev-openspec'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const SKILLS = '.agents/skills'

/**
 * A skill that names a `docs/procedures/*.md` path the tree does not have is invisible to every check we run: three
 * live skills kept pointing at a deleted procedure after the commit that removed it (`b88ee63a`). Reports each
 * dangling reference, or nothing.
 */
function procedureReferences(root: string, name: string, text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/docs\/procedures\/[a-z0-9-]+\.md/g))
    if (!existsSync(join(root, m[0])))
      out.push(`${SKILLS}/${name}/SKILL.md: names \`${m[0]}\`, which no longer exists.`)
  return out
}

export const skillRoster: RepoCheck = {
  name: 'skill-roster',
  blindSpot:
    'Checks that skills exist, are described, route to real neighbours, name only `docs/procedures/*.md` paths that exist, and match the CLI. It reads the skill text, so a path assembled at runtime is invisible, and it cannot tell whether a description makes an agent load the right skill; try it in a fresh session (proc-add-skill).',
  run(root, opts) {
    const findings: string[] = []
    const dir = join(root, SKILLS)
    const names = existsSync(dir) ? readdirSync(dir).filter((n) => existsSync(join(dir, n, 'SKILL.md'))) : []
    for (const n of names) {
      const text = read(join(dir, n, 'SKILL.md'))
      const fm = frontmatter(text)
      if (!fm?.name || fm.name !== n)
        findings.push(`${SKILLS}/${n}/SKILL.md: front-matter name must equal the directory (${n}).`)
      if (!fm?.description) findings.push(`${SKILLS}/${n}/SKILL.md: needs a description; agents route by it.`)
      findings.push(...procedureReferences(root, n, text))
    }
    const router = names.includes('{{project}}-router')
      ? read(join(dir, '{{project}}-router/SKILL.md'))
      : null
    if (router === null)
      findings.push(`${SKILLS}/{{project}}-router/SKILL.md is missing; the router is the entry point.`)
    else {
      for (const m of router.matchAll(/`((?:{{project}}|openspec)-[a-z-]+)`/g)) {
        if (m[1] && !names.includes(m[1]))
          findings.push(`{{project}}-router names \`${m[1]}\` but no such skill exists.`)
      }
    }
    for (const file of walk(join(root, 'docs/procedures'))) {
      const skill = frontmatter(read(file))?.skill
      if (skill && !names.includes(skill))
        findings.push(`${rel(root, file)}: names skill \`${skill}\` which does not exist.`)
    }
    if (opts.generate && names.some((n) => n.startsWith('openspec-'))) {
      const expected = generateLifecycleSkills()
      const actual: SkillSet = {}
      for (const n of Object.keys(expected)) {
        const f = join(dir, n, 'SKILL.md')
        if (existsSync(f)) actual[n] = read(f)
      }
      findings.push(...compareLifecycleSkills(expected, actual))
    }
    return findings
  },
}

export const skillRouting: RepoCheck = {
  name: 'skill-routing',
  blindSpot:
    'Reads the router file as text for each skill name; a skill mentioned in prose but with no route counts as named, and the router itself is exempt.',
  run(root) {
    const findings: string[] = []
    const dir = join(root, SKILLS)
    if (!existsSync(dir)) return findings
    const routerPath = join(dir, '{{project}}-router/SKILL.md')
    if (!existsSync(routerPath)) return findings
    const router = read(routerPath)
    for (const n of readdirSync(dir)) {
      if (!n.startsWith('{{project}}-') || n === '{{project}}-router') continue
      if (!existsSync(join(dir, n, 'SKILL.md'))) continue
      const named = new RegExp(`(^|[^a-z0-9-])${n}([^a-z0-9-]|$)`).test(router)
      if (!named) findings.push(`${SKILLS}/${n}/SKILL.md is not named in the router; nothing routes to it.`)
    }
    return findings
  },
}
