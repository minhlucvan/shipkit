import type { RepoCheck } from '@{{project}}/dev-core'
import { FINDINGS, findingFindings } from '@{{project}}/dev-tracker'
import { join } from 'node:path'

/** Every finding the product team writes is triageable: its fields, its evidence, its sections and its decision (`add-finding-notes`). */
export const findingFormat: RepoCheck = {
  name: 'finding-format',
  blindSpot:
    'Proves each finding has a lens, severity, surface, evidence, the four sections and a decision that names what it decided; it cannot tell whether the evidence is true or the finding matters.',
  run: (root) => findingFindings(root).map((f) => `${join(FINDINGS, `${f.split(':')[0]}.md`)}: ${f}`),
}
