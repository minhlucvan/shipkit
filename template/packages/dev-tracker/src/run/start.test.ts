import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { startChange } from './start'

const root = (archived?: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'wave-start-'))
  mkdirSync(join(dir, 'openspec/changes'), { recursive: true })
  if (archived) mkdirSync(join(dir, 'openspec/changes/archive', archived), { recursive: true })
  return dir
}

describe('wave:start refuses what would break the chain', () => {
  // The trap this guards: an archived change is finished, and --refresh re-created its directory as a ghost holding a
  // brief and no deltas, which spec-validation and change-traceability then refused.
  it('refuses a change the archive already holds, even with --refresh', () => {
    const dir = root('2026-10-06-demo')
    const create = vi.fn()
    const result = startChange(dir, 'demo', 'core', { create, refresh: true, noRoadmap: true })
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/is archived as openspec\/changes\/archive\/2026-10-06-demo/)
    expect(create).not.toHaveBeenCalled()
  })

  it('refuses an existing brief without --refresh', () => {
    const dir = root()
    const create = vi.fn()
    mkdirSync(join(dir, 'openspec/changes/demo'), { recursive: true })
    writeFileSync(join(dir, 'openspec/changes/demo/brief.md'), 'old')
    const result = startChange(dir, 'demo', 'core', { create, noRoadmap: true })
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/already has brief\.md; pass --refresh/)
  })
})
