/**
 * The OpenSpec lifecycle-skill bridge: generate the CLI's skills in a scratch project, compare them with ours,
 * and the command that copies them into `.agents/skills/` (`add-dev-openspec-package`).
 */

export type { SkillSet } from './skills'
/** The generated skills, and the comparison that keeps ours equal to them. */
export {
  compareLifecycleSkills,
  GENERATION_TOOL,
  generateLifecycleSkills,
  LIFECYCLE_HOME,
  withGeneratedSkills,
} from './skills'

/** `pnpm sync:openspec-skills`; the shim under `scripts/` passes the root in. */
export { syncOpenspecSkillsMain } from './sync-cli'
