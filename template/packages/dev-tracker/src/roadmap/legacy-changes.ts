/**
 * Every OpenSpec change that existed, archived or in flight, when `change-traceability` landed. They predate the
 * brief and the sign-off, so the check exempts them; requiring either would mean inventing evidence. They share one
 * creation date, which is why this is a list and not a date. Never add to it: a new change is traceable from birth.
 * Two changes that did exist when the check landed were left off it and are recorded here, not exempted for the
 * first time: `add-lane-coordination` and `add-release-and-deploy` (`fix-the-red-baseline`).
 */
export const LEGACY_CHANGES: ReadonlySet<string> = new Set([
  'add-billing-and-usage-platform',
  'add-board-snapshots',
  'add-cloudflare-connection',
  'add-design-lint',
  'add-design-tooling',
  'add-file-budget-check',
  'add-gates-releases-deploys',
  'add-github-connection',
  'add-incidents-and-metrics',
  'add-lane-coordination',
  'add-org-pages',
  'add-parallel-waves',
  'add-release-and-deploy',
  'add-reviews-and-trace',
  'add-roadmap-guards',
  'add-roadmap-run-driver',
  'add-roadmap-tracker',
  'add-roadmap-wave-workflow',
  'add-run-roadmap-skill',
  'add-sessions-redesign',
  'add-{{project}}-components',
  'add-specs-and-tasks',
  'add-web-stack',
  'add-web-store-and-auth',
  'add-web-ui-and-web-components-schemas',
  'add-workspace-admin',
  'add-workspace-contracts',
  'add-workspace-home-slice',
  'adopt-drizzle-and-cloudflare-infra',
  'adopt-fastify-on-workers',
  'adopt-hono-on-workers',
  'adopt-{{project}}-paper-tokens',
  'blocked-change-backlog',
  'cover-structure-and-lanes',
  'enforce-package-structure',
  'record-design-evidence',
  'scaffold-agent-chat',
  'scaffold-agent-platform-packages',
  'scaffold-package-inventory',
])
