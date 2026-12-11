import { describe, expect, it } from 'vitest'
import { deviceScale } from './pixels.ts'

describe('deviceScale', () => {
  it('keeps the CSS scale on 1x and 2x screens', () => {
    expect(deviceScale(2, 1)).toBe(2)
    expect(deviceScale(3, 2)).toBe(6)
  })

  it('rounds to whole device pixels on fractional ratios', () => {
    expect(deviceScale(2, 1.5)).toBe(3)
    expect(deviceScale(2, 2.625)).toBe(5)
  })

  it('never goes below one CSS pixel per virtual pixel', () => {
    expect(deviceScale(1, 2.625)).toBe(3)
    expect(deviceScale(1, 1.25)).toBe(2)
  })
})
