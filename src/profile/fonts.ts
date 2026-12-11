/**
 * The font and the type scale. Copied from the landing page's graphic profile; the lab uses
 * Jersey 10 only.
 *
 * A pixel font is only crisp when one font pixel lands on a whole number of CSS pixels, so every
 * size is a whole multiple of the native size (the size at which one font pixel is one CSS pixel).
 * Line heights are whole numbers of font pixels. Only weight 400 is loaded and `font-synthesis:
 * none` is set, because synthetic bold smears pixel glyphs.
 *
 * Jersey 10's native size was measured from the outlines: unitsPerEm 1400 / 75-unit grid = 56/3 px.
 */

export const TYPE_STEPS = ['small', 'body', 'lead', 'h3', 'h2', 'h1', 'display'] as const
export type TypeStep = (typeof TYPE_STEPS)[number]

/** Multiple of the native size below and above the wide breakpoint, and line height in font pixels. */
export interface StepSpec {
  narrow: number
  wide: number
  line: number
}

export interface FontDef {
  name: string
  /** CSS font-family name as registered by @fontsource. */
  family: string
  /** Size in CSS px at which one font pixel is one CSS pixel. */
  nativePx: number
  /** Cap height in font pixels. */
  capHeight: number
  license: string
  steps: Record<TypeStep, StepSpec>
}

/** Viewport width in CSS px from which the `wide` multiples apply. */
export const WIDE_BREAKPOINT = 720

export const JERSEY_10: FontDef = {
  name: 'Jersey 10',
  family: 'Jersey 10',
  nativePx: 56 / 3,
  capHeight: 10,
  license: 'OFL-1.1, Copyright 2023 The Soft Type Project Authors (@fontsource/jersey-10)',
  steps: {
    small: { narrow: 1, wide: 1, line: 24 },
    body: { narrow: 1, wide: 1, line: 25 },
    lead: { narrow: 1, wide: 2, line: 24 },
    h3: { narrow: 1, wide: 2, line: 20 },
    h2: { narrow: 2, wide: 3, line: 20 },
    h1: { narrow: 2, wide: 3, line: 19 },
    display: { narrow: 3, wide: 4, line: 19 },
  },
}

/** Font size and line height in CSS px for a step. */
export function stepSize(font: FontDef, step: TypeStep, wide: boolean): { size: number; line: number; multiple: number } {
  const spec = font.steps[step]
  const multiple = wide ? spec.wide : spec.narrow
  return { size: font.nativePx * multiple, line: spec.line * multiple, multiple }
}

/** Pixel values with at most four decimals, without trailing zeros. */
export function formatPx(value: number): string {
  return `${Number(value.toFixed(4))}px`
}
