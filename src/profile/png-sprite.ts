/**
 * Turns a finished sprite PNG into a palette-role grid, or explains exactly why it cannot.
 *
 * The lab's sprites are drawn in Chalkboard. Every opaque pixel must be exactly one of its 16
 * colors, and that color names a role. Fully transparent pixels are allowed; partly transparent
 * pixels and any other color are errors, which stop the build.
 */
import { rgbToHex } from './color.ts'
import { CHALKBOARD, ROLES, type Palette } from './palettes.ts'
import { colorIndex, emptyGrid, type PixelGrid } from './grid.ts'

export interface RgbaImage {
  width: number
  height: number
  data: Uint8Array | Uint8ClampedArray
}

export class SpritePaletteError extends Error {
  override name = 'SpritePaletteError'
}

/** How many offending colors or pixels an error message lists at most. */
const MAX_LISTED = 8

export function gridFromPng(file: string, image: RgbaImage, palette: Palette = CHALKBOARD): PixelGrid {
  const lookup = new Map<string, number>(ROLES.map((role) => [palette.colors[role], colorIndex(role)]))
  const grid = emptyGrid(image.width, image.height)
  const badColors = new Map<string, { count: number; first: string }>()
  const partial: string[] = []

  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const o = (y * image.width + x) * 4
      const a = image.data[o + 3] as number
      if (a === 0) continue
      const hex = rgbToHex([image.data[o] as number, image.data[o + 1] as number, image.data[o + 2] as number])
      if (a !== 255) {
        if (partial.length < MAX_LISTED) partial.push(`${x},${y} (${hex}, alpha ${a})`)
        continue
      }
      const index = lookup.get(hex)
      if (index === undefined) {
        const seen = badColors.get(hex)
        if (seen) seen.count++
        else badColors.set(hex, { count: 1, first: `${x},${y}` })
        continue
      }
      grid.data[y * image.width + x] = index
    }
  }

  const problems: string[] = []
  if (badColors.size > 0) {
    const listed = [...badColors.entries()]
      .slice(0, MAX_LISTED)
      .map(([hex, s]) => `${hex} (${s.count} px, first at ${s.first})`)
      .join(', ')
    const more = badColors.size > MAX_LISTED ? ` and ${badColors.size - MAX_LISTED} more` : ''
    problems.push(`colors outside the ${palette.name} palette: ${listed}${more}`)
  }
  if (partial.length > 0) problems.push(`partly transparent pixels (only alpha 0 or 255 is allowed): ${partial.join(', ')}`)
  if (problems.length > 0) throw new SpritePaletteError(`${file}: ${problems.join('; ')}.`)
  return grid
}

/** Sprite file names become ids: lower case letters, digits and dashes. */
export function spriteIdFromFileName(file: string): string {
  const name = file.replace(/\\/g, '/').split('/').pop() ?? file
  const m = /^([a-z0-9-]+)\.png$/.exec(name)
  if (!m) throw new SpritePaletteError(`${file}: sprite files are named <id>.png with lower case letters, digits and dashes.`)
  return m[1] as string
}
