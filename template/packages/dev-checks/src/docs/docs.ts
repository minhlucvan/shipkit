import type { RepoCheck } from '@{{project}}/dev-core'
import { frontmatter, read, rel, walk } from '@{{project}}/dev-core'
import { trackerFindings } from '@{{project}}/dev-tracker'
import { basename, join } from 'node:path'

const REQUIRED = ['type', 'title', 'status', 'created', 'updated']

/**
 * Vendored, generated or editor material: it is library, not a vault note, and it carries no repository
 * front-matter. The PM skill library under docs/.agents is vendored upstream and refreshed wholesale.
 */
/** The notes that carry the repository's frontmatter; research and PRDs keep their own header block. */
const VAULT = /^docs\/(product|engineering|procedures)\//

const LIBRARY = ['/.agents/', '/.dsh/', '/.claude/', '/.obsidian/', '/_templates/', '/_bases/', '/journal/']

function stripCode(text: string): string {
  return text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')
}

export const docsLinks: RepoCheck = {
  name: 'docs-links',
  blindSpot:
    'Checks that a link resolves to a note and that frontmatter has the common fields; it cannot tell whether the note says anything true.',
  run(root) {
    const findings: string[] = []
    const docs = join(root, 'docs')
    const files = walk(docs).filter((f) => f.endsWith('.md') && !LIBRARY.some((p) => f.includes(p)))
    const names = new Set(files.map((f) => basename(f, '.md')))
    for (const file of files) {
      const text = read(file)
      const r = rel(root, file)
      if (VAULT.test(r)) {
        const fm = frontmatter(text)
        if (!fm) findings.push(r + ': no frontmatter.')
        else for (const k of REQUIRED) if (!fm[k]) findings.push(r + ': frontmatter missing ' + k + '.')
      }
      for (const m of stripCode(text).matchAll(/\[\[([^\]|#]+)/g)) {
        const target = m[1]?.trim()
        if (target && !names.has(target)) findings.push(`${r}: broken link [[${target}]].`)
      }
    }
    return findings
  },
}

export const roadmapTracker: RepoCheck = {
  name: 'roadmap-tracker',
  blindSpot:
    'Proves the roadmap notes, the OpenSpec directories and the committed tracker agree; it cannot tell whether a note describes the right work or whether a proof actually exercises the behaviour.',
  run: (root) => trackerFindings(root),
}
