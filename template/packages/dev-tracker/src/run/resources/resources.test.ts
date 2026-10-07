import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cleanupLogs, parseMemAvailable, parseMemoryPressure, resourceVerdict } from './resources'

describe('resourceVerdict', () => {
  const GB = 1024 * 1024 * 1024
  it('says ok when there is room for another agent', () => {
    expect(resourceVerdict(16 * GB, 6 * GB, 2048)).toBe('ok')
  })
  it('says tight when free memory is under twice the floor', () => {
    expect(resourceVerdict(16 * GB, 3 * GB, 2048)).toBe('tight')
  })
  it('says critical when free memory is under the floor', () => {
    expect(resourceVerdict(16 * GB, 1 * GB, 2048)).toBe('critical')
  })
})

describe('reading the machine', () => {
  it('reads MemAvailable from procfs', () => {
    expect(parseMemAvailable('MemTotal: 16000000 kB\nMemAvailable: 4194304 kB\n')).toBe(4194304 * 1024)
  })
  it('reads the free percentage from memory_pressure', () => {
    expect(parseMemoryPressure('System-wide memory free percentage: 25%\n', 16 * 1024 ** 3)).toBe(
      4 * 1024 ** 3,
    )
  })
})

describe('cleanupLogs', () => {
  it('deletes logs older than the keep window and leaves the rest', () => {
    const dir = mkdtempSync(join(tmpdir(), '{{project}}-logs-'))
    const old = join(dir, 'a.log')
    const fresh = join(dir, 'b.log')
    writeFileSync(old, 'x')
    writeFileSync(fresh, 'x')
    const long = new Date('2020-01-01T00:00:00Z')
    utimesSync(old, long, long)
    expect(cleanupLogs(dir, new Date('2026-10-07T00:00:00Z'), 3)).toBe(1)
  })
})
