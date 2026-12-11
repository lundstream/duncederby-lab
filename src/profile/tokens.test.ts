import { describe, expect, it } from 'vitest'
import { JERSEY_10, stepSize, TYPE_STEPS } from './fonts.ts'
import { ALIASES, CHALKBOARD, ROLES } from './palettes.ts'
import { buildTokensCss } from './tokens.ts'

describe('tokens', () => {
  const css = buildTokensCss()

  it('defines every role and alias', () => {
    for (const role of ROLES) expect(css).toContain(`--c-${role}: ${CHALKBOARD.colors[role]};`)
    for (const alias of ALIASES) expect(css).toContain(`--c-${alias}: var(--c-${CHALKBOARD.aliases[alias]});`)
  })

  it.each([...TYPE_STEPS])('renders %s at whole multiples of the native size, on whole font pixels', (step) => {
    for (const wide of [false, true]) {
      const s = stepSize(JERSEY_10, step, wide)
      expect(Number.isInteger(s.multiple)).toBe(true)
      expect(s.size / JERSEY_10.nativePx).toBeCloseTo(s.multiple, 9)
      expect(Number.isInteger(JERSEY_10.steps[step].line)).toBe(true)
      expect(s.size).toBeGreaterThanOrEqual(JERSEY_10.nativePx)
    }
  })
})
