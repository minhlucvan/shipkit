import { read } from '@{{project}}/dev-core'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { LEGACY_CHANGES } from './legacy-changes'

export interface ChangeEvidence {
  location: 'active' | 'archived' | 'none'
  done: number
  total: number
  open: string[]
  blocked: boolean
  gaps: string[]
}

function archivedDir(root: string, change: string): string | null {
  const base = join(root, 'openspec/changes/archive')
  if (!existsSync(base)) return null
  const hit = readdirSync(base).find((n) => /^\d{4}-\d{2}-\d{2}-/.test(n) && n.slice(11) === change)
  return hit ? join(base, hit) : null
}

/** Cut a task's text to `max` characters without leaving a code span open, which a check would read as a script name. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return (cut.match(/`/g) ?? []).length % 2 ? `${cut.slice(0, cut.lastIndexOf('`')).trimEnd()} …` : cut
}

/** The body after `## <heading>`, ending at the next `## ` heading that is not inside a fenced block. */
function section(text: string, heading: string): string {
  const start = new RegExp(`^## ${heading}\\b[^\\n]*\\n`, 'm').exec(text)
  if (!start) return ''
  const body: string[] = []
  let fenced = false
  for (const line of text.slice(start.index + start[0].length).split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    else if (!fenced && /^## /.test(line)) break
    body.push(line)
  }
  return body.join('\n')
}

/** A heading counts as pasted only when its section holds a fenced block that is not the template placeholder. */
function pasted(text: string, heading: string): boolean {
  const body = /```[^\n]*\n([\s\S]*?)```/.exec(section(text, heading))?.[1] ?? ''
  return body.trim() !== '' && !body.includes('<pasted')
}

/** A value after `**<label>:**` in the sign-off that is filled in, not the template's `<placeholder>`. */
const filled = (text: string, label: string): boolean => {
  const v = new RegExp(`\\*\\*${label}:\\*\\*\\s*(.*)`).exec(text)?.[1]?.trim() ?? ''
  return v !== '' && !v.startsWith('<')
}

/** The reviewer signed: the `## Sign-off` section names who signed and at which commit. */
export function signedOff(verification: string): boolean {
  const s = section(verification, 'Sign-off')
  return filled(s, 'Signed by') && filled(s, 'Commit')
}

export function changeEvidence(root: string, change: string): ChangeEvidence {
  const archived = archivedDir(root, change)
  const dir = archived ?? join(root, 'openspec/changes', change)
  if (!existsSync(dir)) return { location: 'none', done: 0, total: 0, open: [], blocked: false, gaps: [] }
  const open: string[] = []
  let done = 0
  let total = 0
  const tasksFile = join(dir, 'tasks.md')
  const lines = existsSync(tasksFile) ? read(tasksFile).split('\n') : []
  for (const line of lines) {
    const m = /^\s*- \[([ xX])\]\s*(.*)$/.exec(line)
    if (!m) continue
    total++
    if (m[1] === ' ') open.push(clip((m[2] ?? '').replace(/\s+/g, ' ').trim(), 90))
    else done++
  }
  const gaps: string[] = []
  const v = existsSync(join(dir, 'verification.md')) ? read(join(dir, 'verification.md')) : ''
  if (!pasted(v, 'RED')) gaps.push('verification.md has no pasted RED')
  if (!pasted(v, 'GREEN')) gaps.push('verification.md has no pasted GREEN')
  if (!LEGACY_CHANGES.has(change) && !signedOff(v)) gaps.push('verification.md has no sign-off')
  return {
    location: archived ? 'archived' : 'active',
    done,
    total,
    open,
    blocked: existsSync(join(dir, 'blocked.md')),
    gaps,
  }
}

/**
 * What stops a change that owns or touches a board from landing. {{project}} has no design kit yet, so it is empty;
 * when one lands the gate lives in design-gate.ts. changed is the files the change diff touches.
 */
export function designGaps(_root: string, _change: string, _changed: string[]): string[] {
  return []
}
