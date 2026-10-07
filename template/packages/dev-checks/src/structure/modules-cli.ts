import { moduleReports } from './modules'

const dash = (value: string | undefined): string => value ?? '—'

/**
 * `pnpm modules [id] [--json]`: what a module declares — its pages, the key that enables it, the ports it
 * needs, the slots it opens and fills — with its tests and the guard findings that name it. The entry point
 * when a bug lands in a slice: it says what the module owns without reading the app (M25 MA2).
 */
export function runModulesCli(argv: string[], root = process.cwd()): number {
  const reports = moduleReports(root)
  const wanted = argv.find((arg) => !arg.startsWith('-'))
  const picked = wanted
    ? reports.filter((report) => report.id === wanted || report.id.includes(wanted))
    : reports
  if (argv.includes('--json')) {
    console.log(JSON.stringify(picked, null, 2))
    return picked.length > 0 ? 0 : 1
  }
  if (picked.length === 0) {
    console.error(`modules: no module matches "${wanted}"`)
    return 1
  }
  for (const report of picked) {
    console.log(`${report.id}  (${report.note})`)
    console.log(`  mounts    ${report.mounts.join(', ') || '—'}`)
    console.log(
      `  pages     ${report.pages.map((page) => `${page.path} — ${page.title}`).join('; ') || 'none'}`,
    )
    console.log(`  enabled   ${dash(report.enabledBy)}`)
    console.log(`  ports     ${report.requires.join(', ') || '—'}`)
    console.log(`  opens     ${report.provides.join(', ') || '—'}`)
    console.log(`  fills     ${report.contributes.join(', ') || '—'}`)
    console.log(`  tests     ${report.tests.length} file(s)`)
    console.log(`  guards    ${report.guards.length === 0 ? 'clean' : report.guards.join('; ')}`)
  }
  return 0
}
