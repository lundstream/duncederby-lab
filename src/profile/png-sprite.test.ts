import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { colorsUsed } from './grid.ts'
import { CHALKBOARD } from './palettes.ts'
import { gridFromPng, SpritePaletteError, spriteIdFromFileName } from './png-sprite.ts'
import { loadSprites } from './vite/profile-plugin.ts'

const root = fileURLToPath(new URL('../..', import.meta.url))

function image(width: number, height: number, pixels: Array<[number, number, number, number]>) {
  const data = new Uint8Array(width * height * 4)
  pixels.forEach((px, i) => {
    data.set(px, i * 4)
  })
  return { width, height, data }
}

const rgb = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
]

describe('gridFromPng', () => {
  it('turns Chalkboard colors into roles and keeps transparency', () => {
    const grid = gridFromPng('t.png', image(2, 1, [[...rgb(CHALKBOARD.colors.outline), 255], [0, 0, 0, 0]]))
    expect([...colorsUsed(grid)]).toEqual(['outline'])
  })

  it('stops with the file, the color and its place for a color outside the palette', () => {
    const img = image(2, 2, [[0, 0, 0, 0], [255, 0, 255, 255], [0, 0, 0, 0], [255, 0, 255, 255]])
    expect(() => gridFromPng('assets/sprites/x.png', img)).toThrowError(SpritePaletteError)
    expect(() => gridFromPng('assets/sprites/x.png', img)).toThrowError(
      'assets/sprites/x.png: colors outside the Chalkboard palette: #ff00ff (2 px, first at 1,0)',
    )
  })

  it('stops for a partly transparent pixel', () => {
    const img = image(1, 1, [[...rgb(CHALKBOARD.colors.ink), 128]])
    expect(() => gridFromPng('y.png', img)).toThrowError(/partly transparent/)
  })

  it('accepts only simple file names', () => {
    expect(spriteIdFromFileName('assets/sprites/judge.png')).toBe('judge')
    expect(() => spriteIdFromFileName('assets/sprites/Judge Big.png')).toThrowError(SpritePaletteError)
  })
})

describe('assets/sprites', () => {
  it('converts the finished Judge (31 x 47) using Chalkboard colors only', () => {
    const { grids } = loadSprites(root)
    const judge = grids.judge
    expect(judge).toBeDefined()
    expect([judge?.width, judge?.height]).toEqual([31, 47])
    // Outline, skin, shading, suit, shirt and paper shade: the colors the artist used.
    expect([...colorsUsed(judge!)].sort()).toEqual(['cake', 'cake-shade', 'ink', 'outline', 'paper', 'paper-shade'])
  })
})
