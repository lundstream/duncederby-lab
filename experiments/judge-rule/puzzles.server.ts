/**
 * The puzzles: the practice and one per test day. Server only: the browser never receives a rule
 * or a verdict before the Judge gives it.
 *
 * These are verified; do not change cards or order. puzzles.test.ts recomputes every verdict from
 * the rule and the cards, and checks that the investigation cards can tell the true rule from every
 * other rule that fits the two start cards, and that no such rule gives the same three final
 * verdicts.
 */
import type { Rule } from './rules.ts'

export interface Puzzle {
  rule: Rule
  /** The approved start card. */
  yes: string
  /** The rejected start card. */
  no: string
  /** The seven cards the player may ask about, in the order shown. */
  investigation: readonly string[]
  /** The three final cards in order, with the Judge's verdicts. */
  finals: ReadonlyArray<readonly [card: string, yes: boolean]>
}

export const PRACTICE: Puzzle = {
  rule: [{ prop: 'pattern', value: 'striped' }],
  yes: 'E',
  no: 'J',
  investigation: ['A', 'B', 'C', 'D', 'G', 'I', 'K'],
  finals: [
    ['H', true],
    ['L', true],
    ['F', false],
  ],
}

export const DAYS: Readonly<Record<number, Puzzle>> = {
  1: {
    rule: [{ prop: 'dots', value: 'two' }],
    yes: 'A',
    no: 'J',
    investigation: ['B', 'D', 'E', 'F', 'G', 'K', 'L'],
    finals: [
      ['H', false],
      ['I', true],
      ['C', false],
    ],
  },
  2: {
    rule: [
      { prop: 'pattern', value: 'striped' },
      { prop: 'shape', value: 'square' },
    ],
    yes: 'E',
    no: 'A',
    investigation: ['B', 'C', 'D', 'F', 'I', 'K', 'L'],
    finals: [
      ['H', false],
      ['G', true],
      ['J', false],
    ],
  },
  3: {
    rule: [{ prop: 'shape', value: 'triangle' }],
    yes: 'B',
    no: 'F',
    investigation: ['A', 'C', 'D', 'E', 'H', 'I', 'K'],
    finals: [
      ['G', false],
      ['J', true],
      ['L', false],
    ],
  },
}

export default DAYS
