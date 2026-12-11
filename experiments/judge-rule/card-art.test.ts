import { describe, expect, it } from 'vitest'
import { colorsUsed, gridToRows } from '../../src/profile/grid.ts'
import { CARDS } from './cards.ts'
import { CARD_H, CARD_W, cardGrid } from './card-art.ts'

describe('card art', () => {
  it('draws every card at 22 x 30 in palette colors only', () => {
    for (const c of Object.values(CARDS)) {
      const g = cardGrid(c)
      expect([g.width, g.height]).toEqual([CARD_W, CARD_H])
      for (const color of colorsUsed(g)) expect(['outline', 'paper', 'secondary']).toContain(color)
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

  it('shows stripes only on striped cards', () => {
    const interiorPaperRows = (id: string) => gridToRows(cardGrid(CARDS[id]!)).slice(6, 16).filter((r) => r.slice(8, 14) === 'pppppp').length
    expect(interiorPaperRows('E')).toBeGreaterThan(0) // striped square
    expect(interiorPaperRows('F')).toBe(0) // plain square
  })
})
