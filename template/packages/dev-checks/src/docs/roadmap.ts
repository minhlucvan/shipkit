import type { RepoCheck } from '@{{project}}/dev-core'
import {
  coverageFindings,
  formatFindings,
  goalFindings,
  traceabilityFindings,
} from '@{{project}}/dev-tracker'

export const roadmapFormat: RepoCheck = {
  name: 'roadmap-format',
  blindSpot:
    'Proves every phase, milestone and roadmap-change note has the fields, values, sections and paths its format requires; it cannot tell whether the content is right or the proof journey exists yet.',
  run: (root) => formatFindings(root),
}

export const roadmapCoverage: RepoCheck = {
  name: 'roadmap-coverage',
  blindSpot:
    'Proves every phase has a milestone, every milestone a change, and every unshipped feature and mockup board is named by a change; it cannot tell whether the change delivers it completely.',
  run: (root) => coverageFindings(root),
}

export const goalEntrypoint: RepoCheck = {
  name: 'goal-entrypoint',
  blindSpot:
    'Proves GOAL.md has its sections, valid commands and links, an honest status and an ordered log; it cannot tell whether the prose instructions are good.',
  run: (root) => goalFindings(root),
}

export const changeTraceability: RepoCheck = {
  name: 'change-traceability',
  blindSpot:
    'Proves every change since the check landed names its roadmap note, a feature, each board and journey, carries an unedited brief, and signs off once archived; it cannot tell whether the brief was read, the flows are good, or the sign-off reflects a real review.',
  run: (root) => traceabilityFindings(root),
}
