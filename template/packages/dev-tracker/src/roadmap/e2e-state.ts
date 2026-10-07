import { read } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** `met` when the proof file exists, `open` when it is tagged @known-issue, `missing` when absent. */
export function proofState(root: string, proof: string): string {
  const m = /^e2e:(.+)$/.exec(proof)
  if (!m?.[1]) return proof === 'manual' ? 'manual' : 'unverified'
  const file = join(root, m[1])
  if (!existsSync(file)) return 'missing'
  return /^\s*@.*@known-issue\b/m.test(read(file)) ? 'open' : 'met'
}
