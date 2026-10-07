import type { RepoCheck } from '@{{project}}/dev-core'
import { rel } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { loadPackages } from './shared'

export const featureNoteLink: RepoCheck = {
  name: 'feature-note-link',
  blindSpot:
    'Checks the manifest note and that the note file exists; it does not read the descriptor in src/descriptor.ts and cannot tell whether the feature still implements that note.',
  run(root) {
    const findings: string[] = []
    for (const p of loadPackages(root, [])) {
      if (p.layer !== 'L4') continue
      const manifest = `${rel(root, p.dir)}/package.json`
      if (!p.note) {
        findings.push(
          `${manifest}: needs "shipkit.note": "feat-*" so the descriptor can link the product note.`,
        )
        continue
      }
      if (!/^feat-[a-z0-9-]+$/.test(p.note)) {
        findings.push(`${manifest}: shipkit.note ${p.note} is not a feat-* slug.`)
        continue
      }
      if (!existsSync(join(root, 'docs/product/features', `${p.note}.md`)))
        findings.push(`${manifest}: shipkit.note ${p.note} has no docs/product/features/${p.note}.md.`)
    }
    return findings
  },
}

const FEATURE_ENTRIES = ['./server', './web']

export const featureExports: RepoCheck = {
  name: 'feature-exports',
  blindSpot:
    'Reads the "exports" map in package.json; a deep import that bypasses it, or a file the map does not cover, is invisible to it.',
  run(root) {
    const findings: string[] = []
    for (const p of loadPackages(root, [])) {
      if (p.layer !== 'L4') continue
      const manifest = `${rel(root, p.dir)}/package.json`
      const keys = Object.keys(p.exports ?? {})
      for (const entry of FEATURE_ENTRIES) {
        if (!keys.includes(entry)) findings.push(`${manifest}: a feature must export "${entry}".`)
      }
      for (const key of keys) {
        if (!FEATURE_ENTRIES.includes(key))
          findings.push(
            `${manifest}: "${key}" is not a feature entry point; a feature exports ./server and ./web only.`,
          )
      }
    }
    return findings
  },
}
