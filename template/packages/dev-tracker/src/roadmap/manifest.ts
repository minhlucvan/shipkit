import { read } from '@{{project}}/dev-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** Board names in the mockup manifest, or null when the repository has none. */
export function manifestBoards(root: string): string[] | null {
  const f = join(root, 'resources/mockups/manifest.json')
  if (!existsSync(f)) return null
  const j = JSON.parse(read(f)) as { boards?: { board?: string }[] }
  return (j.boards ?? []).map((b) => b.board ?? '').filter(Boolean)
}
