import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { freemem, totalmem } from 'node:os'
import { join } from 'node:path'

/**
 * What the driver does about the machine it runs on. A 16 GB box with a 1 GB swap ran out of memory under concurrent
 * agents, so the driver checks before it spawns another and reaps what a wave leaves behind.
 */

/** Free memory under twice the floor is tight; under the floor is critical. */
export function resourceVerdict(
  totalBytes: number,
  freeBytes: number,
  minFreeMb: number,
): 'ok' | 'tight' | 'critical' {
  const floor = minFreeMb * 1024 * 1024
  if (freeBytes < floor) return 'critical'
  if (freeBytes < floor * 2) return 'tight'
  return 'ok'
}

/** MemAvailable from procfs, in bytes, or null when it is not there (a Mac). */
export function parseMemAvailable(meminfo: string): number | null {
  const m = /^MemAvailable:\s*(\d+) kB/m.exec(meminfo)
  return m ? Number(m[1]) * 1024 : null
}

/** macOS memory_pressure's free percentage as bytes, or null when the line is not there. */
export function parseMemoryPressure(out: string, totalBytes: number): number | null {
  const m = /memory free percentage:\s*(\d+)/i.exec(out)
  return m ? Math.round((Number(m[1]) / 100) * totalBytes) : null
}

/**
 * The memory a new agent can actually use. macOS's os.freemem() counts only free pages, so it reads about 200 MB on a
 * healthy Mac; memory_pressure and Linux's MemAvailable are the honest numbers.
 */
export function availableMemBytes(): number {
  const total = totalmem()
  if (process.platform === 'darwin') {
    const r = spawnSync('memory_pressure', [], { encoding: 'utf8' })
    const fromPressure = parseMemoryPressure(r.stdout ?? '', total)
    if (fromPressure !== null) return fromPressure
  } else {
    try {
      const fromProc = parseMemAvailable(readFileSync('/proc/meminfo', 'utf8'))
      if (fromProc !== null) return fromProc
    } catch {
      /* no procfs: fall through */
    }
  }
  return freemem()
}

/** Delete driver logs older than keepDays; returns how many were removed. */
export function cleanupLogs(dir: string, now: Date, keepDays: number): number {
  let names: string[] = []
  try {
    names = readdirSync(dir)
  } catch {
    return 0
  }
  const cutoff = now.getTime() - keepDays * 24 * 60 * 60 * 1000
  let removed = 0
  for (const name of names) {
    if (!name.endsWith('.log')) continue
    const file = join(dir, name)
    try {
      if (statSync(file).mtimeMs < cutoff) {
        rmSync(file, { force: true })
        removed++
      }
    } catch {
      /* a log that vanished under us is already gone */
    }
  }
  return removed
}

/** The dev servers a design run leaves behind: next dev and next-server. */
export function strayServers(): number[] {
  const r = spawnSync('pgrep', ['-f', 'next dev|next-server'], { encoding: 'utf8' })
  return (r.stdout ?? '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .map(Number)
}

/** Reap the stray dev servers; returns how many were signalled. */
export function reapServers(): number {
  const pids = strayServers()
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGTERM')
    } catch {
      /* already gone */
    }
  }
  return pids.length
}

/** Drop worktree registrations whose directory is gone, so a long run does not accumulate them. */
export function pruneWorktrees(root: string): void {
  spawnSync('git', ['worktree', 'prune'], { cwd: root, encoding: 'utf8' })
}
