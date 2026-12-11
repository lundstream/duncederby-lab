/**
 * Builds the design-token stylesheet from palettes.ts and fonts.ts. The Vite plugin serves it as
 * `virtual:profile/tokens.css`, so the CSS can never drift from the TypeScript.
 *
 *   :root { --u; --c-<role>: #hex; --c-<alias>: var(--c-<role>); --font-family; --fs-<step>; --lh-<step> }
 */
import { formatPx, JERSEY_10, stepSize, TYPE_STEPS, WIDE_BREAKPOINT, type FontDef } from './fonts.ts'
import { ALIASES, CHALKBOARD, ROLES, type Palette } from './palettes.ts'

/** The UI pixel unit. Borders, shadows and spacing of the UI primitives are multiples of it. */
export const UI_UNIT_PX = 2

function paletteLines(p: Palette): string[] {
  const lines = [`  color-scheme: ${p.colorScheme};`]
  for (const role of ROLES) lines.push(`  --c-${role}: ${p.colors[role]};`)
  for (const alias of ALIASES) lines.push(`  --c-${alias}: var(--c-${p.aliases[alias]});`)
  return lines
}

function fontLines(f: FontDef, wide: boolean): string[] {
  const lines: string[] = []
  if (!wide) {
    lines.push(`  --font-family: "${f.family}", monospace;`)
    lines.push(`  --font-native: ${formatPx(f.nativePx)};`)
  }
  for (const step of TYPE_STEPS) {
    const s = stepSize(f, step, wide)
    lines.push(`  --fs-${step}: ${formatPx(s.size)};`)
    lines.push(`  --lh-${step}: ${formatPx(s.line)};`)
  }
  return lines
}

export function buildTokensCss(): string {
  const root = [`  --u: ${UI_UNIT_PX}px;`, ...paletteLines(CHALKBOARD), ...fontLines(JERSEY_10, false)]
  const wide = fontLines(JERSEY_10, true).map((l) => `  ${l}`)
  return [
    '/* Generated from src/profile/palettes.ts and fonts.ts. Do not edit. */',
    `:root {\n${root.join('\n')}\n}`,
    `@media (min-width: ${WIDE_BREAKPOINT}px) {\n  :root {\n${wide.join('\n')}\n  }\n}`,
    '',
  ].join('\n\n')
}
