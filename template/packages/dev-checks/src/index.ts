/**
 * The repository's invariants: the shape and the record this repository promises, as checks that fail the gate when
 * it drifts. `pnpm check` runs them in the order `registry.ts` lists.
 *
 * This barrel is the public surface: the registry, every check by name, the helpers the folder CLIs read, and the two
 * command entry points. The two folders behind it are internal.
 */

/** `pnpm check` and `pnpm friction`; the shims under `scripts/` pass the root in. */
export { checkMain } from './check-cli'
export { docsLinks, roadmapTracker } from './docs/docs'
export { findingFormat } from './docs/findings'
export { learning } from './docs/learning'
export { blockedBacklog, blockerRoutes, staleBlockers, templateDrift } from './docs/openspec'
export {
  changeTraceability,
  goalEntrypoint,
  roadmapCoverage,
  roadmapFormat,
} from './docs/roadmap'
export { skillRoster, skillRouting } from './docs/skills'
export { specValidation } from './docs/spec-validation'
export { scenarioHoldout } from './docs/team'
export { testNaming } from './docs/test-naming'
export { frictionMain } from './friction-cli'
export { checks, friction } from './registry'
export { appThin, deployReady } from './structure/apps'
export { scriptsThin } from './structure/dev'
export { domainAnatomy, domainHasTest, domainPurity } from './structure/domains'
export { featureExports, featureNoteLink } from './structure/features'
export { FOLDER_DOCS_MARKER, type FoldersConfig, folderDocs, readFoldersConfig } from './structure/folders'
export { runFoldersCli } from './structure/folders-cli'
export { infraPackages, layerBoundaries, packagePrefix } from './structure/layers'
export {
  extensionSlots,
  featureServerThin,
  type ModuleReport,
  moduleEnablement,
  moduleReports,
  pageAdapter,
  pageRegistry,
} from './structure/modules'
export { runModulesCli } from './structure/modules-cli'
export { cliOffline, contractsPurity, infraMonopoly } from './structure/purity'
export type { Pkg } from './structure/shared'
export { directoryWidth, fileBudget, fileComplexity } from './structure/size'
