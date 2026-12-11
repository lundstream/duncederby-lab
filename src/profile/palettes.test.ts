import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contrastRatio, oklabDistance } from './color.ts'
import { ALIASES, CHALKBOARD as p, ROLES, resolveColor, type ColorName } from './palettes.ts'

const AA_TEXT = 4.5
const AA_UI = 3

/** Every foreground/background pairing the lab's UI uses. */
const TEXT_PAIRS: Array<[ColorName, ColorName]> = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text-muted', 'bg'],
  ['text-muted', 'surface'],
  ['on-primary', 'primary'],
  ['on-secondary', 'secondary'],
  ['on-accent', 'accent'],
  ['on-success', 'success'],
  ['on-danger', 'danger'],
  ['outline', 'paper'], // card art and dots on the cream cards
]

describe('Chalkboard', () => {
  it('has exactly 16 distinct #rrggbb colors, one per role', () => {
    expect(Object.keys(p.colors).sort()).toEqual([...ROLES].sort())
    for (const hex of Object.values(p.colors)) expect(hex).toMatch(/^#[0-9a-f]{6}$/)
    expect(new Set(Object.values(p.colors)).size).toBe(16)
  })

  it('maps every alias to one of its roles', () => {
    expect(Object.keys(p.aliases).sort()).toEqual([...ALIASES].sort())
    for (const role of Object.values(p.aliases)) expect(ROLES).toContain(role)
  })

  it.each(TEXT_PAIRS)('meets WCAG AA for %s on %s', (fg, bg) => {
    expect(contrastRatio(resolveColor(fg), resolveColor(bg))).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('has a focus ring with 3:1 against the page and panels', () => {
    for (const bg of ['bg', 'surface'] as const) {
      expect(contrastRatio(resolveColor('focus'), p.colors[bg])).toBeGreaterThanOrEqual(AA_UI)
    }
  })

  it('keeps every pair of colors at least 0.06 apart in OKLab', () => {
    for (let i = 0; i < ROLES.length; i++) {
      for (let j = i + 1; j < ROLES.length; j++) {
        const a = ROLES[i] as (typeof ROLES)[number]
        const b = ROLES[j] as (typeof ROLES)[number]
        expect(oklabDistance(p.colors[a], p.colors[b]), `${a} vs ${b}`).toBeGreaterThanOrEqual(0.06)
      }
    }
  })
})

describe('docs/graphic-profile.md', () => {
  const doc = readFileSync(new URL('../../docs/graphic-profile.md', import.meta.url), 'utf8')

  it.each([...ROLES])('lists the role %s with its hex value', (role) => {
    expect(doc).toContain(`| \`${role}\` | \`${p.colors[role]}\` |`)
  })
})
