import { argValue } from '@{{project}}/dev-core'
import { gaps } from './gaps'
import { type IdKind, nextId } from './ids'
import { linksTo } from './links'
import { scaffold } from './scaffold'
import { snapshot } from './snapshot'

const USAGE = `usage: pnpm product <command> [--json]
  snapshot                         notes by type and status, features by pillar, milestones, next items
  gaps [--stale-days N]            disconnects between the vault and the roadmap (advisory, exits 0)
  next-id story|adr|queue <m>      the next free id; duplicates beside it
  new <type> <slug> [--title T]    write one note from its template; prints the MOC line to add
  links <slug>                     every note and active change that links the slug`

const counts = (o: Record<string, number>) =>
  Object.entries(o)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ')

function printSnapshot(root: string, json: boolean): void {
  const s = snapshot(root)
  if (json) return console.log(JSON.stringify(s, null, 2))
  console.log('notes by type')
  for (const [t, by] of Object.entries(s.types)) console.log(`  ${t}: ${counts(by)}`)
  console.log('features by pillar')
  for (const [p, by] of Object.entries(s.features)) console.log(`  ${p}: ${counts(by)}`)
  console.log('active milestones')
  for (const m of s.milestones) console.log(`  ${m.title} (${m.status}) ${m.done}/${m.total}`)
  console.log('next')
  for (const n of s.next) console.log(`  ${n.queue} ${n.change} — ${n.delivers}`)
  console.log(`ideas: ${counts(s.ideas)}`)
  console.log(`open questions (${s.questions.length})`)
  for (const q of s.questions) console.log(`  ${q.name} — ${q.title}`)
  console.log(`open risks (${s.risks.length})`)
  for (const r of s.risks)
    console.log(`  ${r.name} — ${r.title} (likelihood ${r.likelihood}, impact ${r.impact})`)
}

/** `pnpm product …` over the vault; returns the exit code its shim under `scripts/` exits with (`add-product-cli`). */
export function productMain(root: string, args: string[]): number {
  const json = args.includes('--json')
  const pos = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.match(/^--(stale-days|title)$/))
  const [cmd, a, b] = pos
  try {
    switch (cmd) {
      case 'snapshot':
        printSnapshot(root, json)
        return 0
      case 'gaps': {
        const found = gaps(root, { staleDays: Number(argValue(args, '--stale-days')) || 30 })
        if (json) console.log(JSON.stringify(found, null, 2))
        else if (found.length === 0) console.log('no gaps')
        else {
          for (const g of found) console.log(`${g.kind}  ${g.note}  ${g.detail}`)
          console.log(`${found.length} gap(s)`)
        }
        return 0
      }
      case 'next-id': {
        if (a !== 'story' && a !== 'adr' && a !== 'queue') break
        const r = nextId(root, a as IdKind, b ?? '')
        if (json) console.log(JSON.stringify(r, null, 2))
        else {
          console.log(r.id ? `${r.next} (id ${r.id})` : r.next)
          if (r.duplicates.length) console.log(`duplicated: ${r.duplicates.join(', ')}`)
        }
        return 0
      }
      case 'new': {
        if (!a || !b) break
        const r = scaffold(root, a, b, { title: argValue(args, '--title') })
        if (json) console.log(JSON.stringify(r, null, 2))
        else console.log(`wrote ${r.path}\nadd to the MOC:\n${r.mocLine}`)
        return 0
      }
      case 'links': {
        if (!a) break
        const r = linksTo(root, a)
        if (json) console.log(JSON.stringify(r, null, 2))
        else console.log(r.length ? r.join('\n') : `nothing links [[${a}]]`)
        return 0
      }
    }
  } catch (e) {
    console.error(`product: ${(e as Error).message}`)
    return 1
  }
  console.error(USAGE)
  return 2
}
