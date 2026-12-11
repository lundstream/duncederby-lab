/** What the browser sees of The Judge's Rule: shared by the server logic and the screens. */
import type { Card } from './cards.ts'

export const REASONS = ['sure', 'two-theories', 'guessed'] as const
export type Reason = (typeof REASONS)[number]

/**
 * A run goes investigate -> theory -> predict -> done. A scored puzzle has one more step between
 * predict and done: 'reason', after the predictions are locked and before anything is revealed.
 */
export type RunPhase = 'investigate' | 'theory' | 'predict' | 'reason' | 'done'

export interface UsefulView {
  card: Card
  /** The Judge's verdict on the card. */
  yes: boolean
  /** A rule that still fit at the call and disagrees with the true rule on this card. */
  rival: string
  /** Whether the card's verdict would have left exactly one rule. */
  settles: boolean
}

export interface RunView {
  kind: 'practice' | 'puzzle'
  phase: RunPhase
  yes: Card
  no: Card
  /** Cards not asked about yet, in table order. */
  table: Card[]
  asked: Array<{ card: Card; yes: boolean }>
  theory: string | null
  /** Only from the predict phase on. */
  finals: Card[] | null
  /** The player's own answers, once locked. */
  predictions: boolean[] | null
  /** Only when done: everything derived from the answers. */
  verdicts: boolean[] | null
  rule: string | null
  solved: boolean | null
  correct: number | null
  /** How many rules were consistent at the call. */
  consistent: number | null
  /** Scored puzzles, when done: whether "Show a useful card" is offered, and the card once asked for. */
  usefulAvailable: boolean
  useful: UsefulView | null
}

export interface JudgeView {
  day: number
  stage: 'practice' | 'puzzle'
  practice: RunView | null
  puzzle: RunView | null
  /** Only when the day's puzzle is done. Never contains the answer. */
  share: string | null
}
