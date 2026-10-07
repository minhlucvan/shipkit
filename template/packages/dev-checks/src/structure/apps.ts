import type { RepoCheck } from '@{{project}}/dev-core'
import { isPorted, read, readJsonc, rel, walk, workspaceDirs } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const APP_BUDGET = 400

/** The root scripts a release needs, and the order they run in. */
const DEPLOY_SCRIPTS = [
  'deploy',
  'deploy:api',
  'deploy:web',
  'deploy:ingest',
  'deploy:backfill',
  'deploy:sync',
  'deploy:dry-run',
  'deploy:check',
  'db:migrate:remote',
]
const RELEASE_ORDER = [
  'deploy:check',
  'db:migrate:remote',
  'deploy:api',
  'deploy:ingest',
  'deploy:backfill',
  'deploy:sync',
  'deploy:web',
]

/** An app whose Worker is produced by the OpenNext adapter rather than bundled from its own `src`. */
const OPEN_NEXT_MAIN = /\.open-next\/worker\.js$/

/** A `vars` key that names a credential: those belong in Worker secrets, never in a committed config. */
const SECRET_KEY = /(_SECRET|_TOKEN|_KEY)$/

/** The `deploy` script must migrate the remote database before it deploys the code that needs the new schema. */
function orderFinding(scripts: Record<string, string>): string | null {
  if (RELEASE_ORDER.some((name) => !scripts[name])) return null // the missing-script finding already names it
  const deploy = scripts.deploy ?? ''
  const at = RELEASE_ORDER.map((name) => deploy.indexOf(name))
  const absent = RELEASE_ORDER.filter((_, i) => at[i] === -1)
  if (absent.length)
    return `package.json: the \`deploy\` script does not run ${absent.join(', ')}; it must run deploy:check, then db:migrate:remote, then deploy:api, then deploy:web.`
  const ordered = at.every((value, i) => i === 0 || value > (at[i - 1] ?? -1))
  return ordered
    ? null
    : 'package.json: `deploy` must run deploy:check, then db:migrate:remote, then deploy:api, then deploy:web; it migrates the remote database before the code that needs the new schema.'
}

/**
 * `deploy-ready`: every deployable declares how it is built and deployed, and the root deploy script orders its
 * steps. The rule and its blind spot are documented in docs/engineering/eng-deploy.md. The state that only an
 * account can answer lives in `scripts/deploy-check.ts` instead, because a check that failed on an unprovisioned
 * account would make `main` red.
 */
export const deployReady: RepoCheck = {
  name: 'deploy-ready',
  blindSpot:
    'Reads script names, file existence and each config as text; it cannot tell whether a deploy succeeds, whether the Worker answers, or whether the account holds the resources the config names.',
  run(root) {
    const findings: string[] = []
    for (const dir of workspaceDirs(root, 'apps')) {
      const configPath = join(dir, 'wrangler.jsonc')
      if (!existsSync(configPath)) continue
      const where = rel(root, dir)
      const manifest = readJsonc(join(dir, 'package.json')) as
        | { scripts?: Record<string, string> }
        | undefined
      const scripts = manifest?.scripts ?? {}
      if (!scripts.deploy)
        findings.push(`${where}: has a wrangler.jsonc but no \`deploy\` script in its package.json.`)
      const config = readJsonc(configPath) as Record<string, unknown> | undefined
      if (!config || typeof config !== 'object') {
        findings.push(`${where}/wrangler.jsonc: could not be read as JSONC.`)
        continue
      }
      if (!config.compatibility_date) findings.push(`${where}/wrangler.jsonc: no compatibility_date.`)
      const main = typeof config.main === 'string' ? config.main : ''
      if (OPEN_NEXT_MAIN.test(main)) {
        if (!existsSync(join(dir, 'open-next.config.ts')))
          findings.push(
            `${where}: wrangler main is ${main} but there is no open-next.config.ts; the adapter needs one even when it configures nothing.`,
          )
        if (!scripts.build)
          findings.push(`${where}: wrangler main is ${main} but there is no \`build\` script to produce it.`)
      }
      for (const key of Object.keys((config.vars ?? {}) as Record<string, unknown>))
        if (SECRET_KEY.test(key))
          findings.push(
            `${where}/wrangler.jsonc: vars.${key} looks like a credential; use \`wrangler secret put ${key}\`.`,
          )
    }
    const rootManifest = readJsonc(join(root, 'package.json')) as
      | { scripts?: Record<string, string> }
      | undefined
    const rootScripts = rootManifest?.scripts ?? {}
    for (const name of DEPLOY_SCRIPTS)
      if (!rootScripts[name]) findings.push(`package.json: no \`${name}\` script.`)
    const order = orderFinding(rootScripts)
    if (order) findings.push(order)
    return findings
  },
}

export const appThin: RepoCheck = {
  name: 'app-thin',
  mode: 'warn',
  blindSpot:
    'Counts lines of production source in an app\'s src (tests are exempt, as in file-budget); the budget is a heuristic for "this host is doing work a feature should own", not a correctness test.',
  run(root) {
    const findings: string[] = []
    for (const dir of workspaceDirs(root, 'apps')) {
      if (isPorted(dir)) continue
      let lines = 0
      for (const file of walk(join(dir, 'src')))
        if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) lines += read(file).split('\n').length
      if (lines > APP_BUDGET)
        findings.push(
          `${rel(root, dir)}: src is ${lines} lines, over the ${APP_BUDGET}-line thin-host budget. Move logic into a feature.`,
        )
    }
    return findings
  },
}
