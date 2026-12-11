/**
 * The palette rule in the source: no color literal anywhere except src/profile/palettes.ts.
 * CSS may use var(--c-*), transparent and currentColor only; TypeScript and HTML may not contain
 * a quoted hex color.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../..', import.meta.url))
const ALLOWED = new Set(['src/profile/palettes.ts', 'src/profile/palettes.test.ts', 'src/profile/png-sprite.test.ts'])

function files(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) files(path, out)
    else if (/\.(ts|css|html|mjs)$/.test(name)) out.push(path)
  }
  return out
}

const sources = [...files(join(root, 'src')), ...files(join(root, 'experiments')), join(root, 'index.html')].map((f) => ({
  rel: relative(root, f).replace(/\\/g, '/'),
  text: readFileSync(f, 'utf8'),
}))

const CSS_NAMED = /:\s*[^;{}]*\b(white|black|red|green|blue|yellow|gray|grey|orange|purple|pink)\b/i

describe('no color literals outside the palette', () => {
  it.each(sources.filter((s) => s.rel.endsWith('.css')).map((s) => [s.rel, s.text]))('%s uses palette tokens only', (_rel, text) => {
    const withoutComments = text.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(withoutComments).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(withoutComments).not.toMatch(/\b(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(/i)
    expect(withoutComments).not.toMatch(CSS_NAMED)
  })

  it.each(sources.filter((s) => !s.rel.endsWith('.css') && !ALLOWED.has(s.rel)).map((s) => [s.rel, s.text]))(
    '%s contains no quoted hex color',
    (_rel, text) => {
      expect(text).not.toMatch(/(['"`])#[0-9a-f]{3,8}\1/i)
      expect(text).not.toMatch(/(['"`])\s*(rgba?|hsla?)\(/i)
    },
  )
})
