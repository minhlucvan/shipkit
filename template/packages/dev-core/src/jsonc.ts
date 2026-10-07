import { existsSync, readFileSync } from 'node:fs'

/**
 * A `.jsonc` file as a value, or `undefined` when it is absent.
 *
 * Wrangler configs are JSONC: they carry `//` and block comments and trailing commas, so `JSON.parse` refuses
 * them. The scanner tracks quote state, so a `//` inside a string survives, and `/*` inside a string does not
 * open a block. It is a reader for committed config, not a general JSONC implementation: it accepts what
 * Wrangler accepts and nothing more.
 */
export function readJsonc(path: string): unknown {
  return existsSync(path) ? parseJsonc(readFileSync(path, 'utf8')) : undefined
}

export function parseJsonc(text: string): unknown {
  let out = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i] as string
    const next = text[i + 1]
    if (inString) {
      out += c
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') {
      inString = true
      out += c
      continue
    }
    if (c === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1
      out += '\n'
      continue
    }
    if (c === '/' && next === '*') {
      i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1
      i += 1
      continue
    }
    out += c
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'))
}
