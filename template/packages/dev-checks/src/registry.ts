/**
 * The registry: every repo check, in the order `pnpm check` runs them.
 *
 *   structure/  the shape of the repository — the layer graph, the prefixes, the file and
 *               directory budgets, the thin host, the feature note, and the rule that a file under `scripts/` is a shim
 *   docs/       the notes and records — roadmap format and coverage, GOAL.md, the skill roster, the lessons queue,
 *               vault frontmatter and wikilinks, test naming, and where a source name came from
 *
 * Add a check to its folder and register it here. The order is deliberate: the cheap structural checks first,
 * `friction` last because it counts the warn-mode findings of everything above it.
 */
import type { RepoCheck } from '@{{project}}/dev-core'
import { frictionFindings } from '@{{project}}/dev-tracker'
import { docsLinks, roadmapTracker } from './docs/docs'
import { findingFormat } from './docs/findings'
import { learning } from './docs/learning'
import { blockedBacklog, blockerRoutes, staleBlockers, templateDrift } from './docs/openspec'
import { changeTraceability, goalEntrypoint, roadmapCoverage, roadmapFormat } from './docs/roadmap'
import { skillRoster, skillRouting } from './docs/skills'
import { specValidation } from './docs/spec-validation'
import { scenarioHoldout } from './docs/team'
import { testNaming } from './docs/test-naming'
import { appThin } from './structure/apps'
import { scriptsThin } from './structure/dev'
import { domainAnatomy, domainHasTest, domainPurity } from './structure/domains'
import { featureExports, featureNoteLink } from './structure/features'
import { folderDocs } from './structure/folders'
import { infraPackages, layerBoundaries, packagePrefix } from './structure/layers'
import {
  extensionSlots,
  featureServerThin,
  moduleEnablement,
  pageAdapter,
  pageRegistry,
} from './structure/modules'
import { cliOffline, contractsPurity, infraMonopoly } from './structure/purity'
import { directoryWidth, fileBudget, fileComplexity } from './structure/size'

/** Ratchets what grows with the system. It reads the registry lazily, so it counts every warn-mode check without a list. */
export const friction: RepoCheck = {
  name: 'friction',
  blindSpot:
    "Compares the ratcheted metrics (boot tokens as bytes / 4, process-docs lines, warn-mode findings, skill description tokens) with a committed baseline through the verify manifest's ratchet rules; it cannot tell whether a file is clear or a metric tracks real cost.",
  run: (root) => frictionFindings(root, checks),
}

export const checks: RepoCheck[] = [
  layerBoundaries,
  packagePrefix,
  infraPackages,
  infraMonopoly,
  cliOffline,
  contractsPurity,
  featureNoteLink,
  featureExports,
  appThin,
  testNaming,
  templateDrift,
  specValidation,
  skillRoster,
  skillRouting,
  blockedBacklog,
  blockerRoutes,
  staleBlockers,
  learning,
  friction,
  docsLinks,
  roadmapFormat,
  roadmapCoverage,
  roadmapTracker,
  findingFormat,
  goalEntrypoint,
  changeTraceability,
  scenarioHoldout,
  fileBudget,
  fileComplexity,
  directoryWidth,
  folderDocs,
  domainAnatomy,
  domainPurity,
  domainHasTest,
  pageRegistry,
  pageAdapter,
  moduleEnablement,
  extensionSlots,
  featureServerThin,
  scriptsThin,
]
