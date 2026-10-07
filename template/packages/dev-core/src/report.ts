import type { StepResult } from './step'

export interface CheckRow {
  name: string
  mode?: 'block' | 'warn' | undefined
  findings: string[]
  blindSpot: string
}

/** Quiet when a session asks for it (`{{PROJECT}}_QUIET=1`) and `--verbose` was not given. */
export function isQuiet(env: Record<string, string | undefined>, args: string[]): boolean {
  return env['{{PROJECT}}_QUIET'] === '1' && !args.includes('--verbose')
}

const failing = (r: CheckRow) => r.findings.length > 0 && r.mode !== 'warn'

function checkBlock(r: CheckRow, label: string): string[] {
  return [
    `${label}  ${r.name}`,
    ...r.findings.map((f) => `      - ${f}`),
    `      does not prove: ${r.blindSpot}`,
  ]
}

/** `pnpm check`'s output: every check with its blind spot, or in quiet mode a summary and the failures only. */
export function formatChecks(rows: CheckRow[], quiet: boolean): string {
  const failed = rows.filter(failing)
  const passed = `${rows.length - failed.length}/${rows.length} checks passed`
  if (!quiet) {
    const out = rows.flatMap((r) =>
      checkBlock(r, r.findings.length === 0 ? 'PASS' : r.mode === 'warn' ? 'WARN' : 'FAIL'),
    )
    return [...out, '', passed].join('\n')
  }
  const warnings = rows.filter((r) => r.findings.length > 0 && r.mode === 'warn').length
  const note = warnings ? `, ${warnings} warning${warnings === 1 ? '' : 's'} (pnpm check --verbose)` : ''
  return [...failed.flatMap((r) => checkBlock(r, 'FAIL')), `${passed}${note}`].join('\n')
}

/** The gate runner's output: each step's output then a line per step, or in quiet mode a line per step and a failing step's output only. */
export function formatSteps(results: StepResult[], quiet: boolean): string {
  const out: string[] = []
  for (const r of results) {
    const line = `  ${r.code === 0 ? 'ok  ' : 'FAIL'} ${r.name}  ${r.secs}s`
    const body = r.output.trimEnd()
    if (quiet) out.push(line, ...(r.code !== 0 && body ? [body] : []))
    else out.push(...(body ? [body] : []), line)
  }
  return out.join('\n')
}
