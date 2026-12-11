import { describe, expect, it } from 'vitest'
import { colorsUsed, gridToRows } from '../../src/profile/grid.ts'
import { CARDS } from './cards.ts'
import { CARD_H, CARD_W, cardGrid } from './card-art.ts'

describe('card art', () => {
  it('draws every card at 22 x 30 in palette colors only', () => {
    for (const c of Object.values(CARDS)) {
      const g = cardGrid(c)
      expect([g.width, g.height]).toEqual([CARD_W, CARD_H])
      for (const color of colorsUsed(g)) expect(['outline', 'paper', 'primary', 'secondary']).toContain(color)
    }
  })

  it('tells the patterns apart by colour: striped is yellow (primary), plain is solid blue (secondary)', () => {
    for (const c of Object.values(CARDS)) {
      const colors = colorsUsed(cardGrid(c))
      if (c.pattern === 'striped') {
        expect(colors, c.id).toContain('primary')
        expect(colors, c.id).not.toContain('secondary')
      } else {
        expect(colors, c.id).toContain('secondary')
        expect(colors, c.id).not.toContain('primary')
      }
      expect(colors, c.id).not.toContain('success') // never red against green
      expect(colors, c.id).not.toContain('danger')
    }
  })

  it('draws twelve different pictures', () => {
    const pictures = new Set(Object.values(CARDS).map((c) => gridToRows(cardGrid(c)).join('\n')))
    expect(pictures.size).toBe(12)
  })

  it('is symmetric left to right (the shapes and dots are centred)', () => {
    for (const c of Object.values(CARDS)) {
      for (const row of gridToRows(cardGrid(c))) expect(row).toBe([...row].reverse().join(''))
    }
  })

  it('keeps dark stripes and the outline on striped shapes, and plain shapes in one solid colour', () => {
    // The middle of each square, rows 5 to 16: stripes alternate, plain stays one colour.
    const middle = (id: string) => gridToRows(cardGrid(CARDS[id]!)).slice(5, 17).map((r) => r.slice(10, 12))
    const striped = middle('E')
    expect(new Set(striped).size).toBe(2)
    expect(striped[0]).toBe(striped.at(-1)) // a yellow band at the top and the bottom, inside the outline
    expect(striped.filter((r, i) => i > 0 && r !== striped[i - 1]).length).toBeGreaterThanOrEqual(5)
    expect(new Set(middle('F')).size).toBe(1)
  })
})
