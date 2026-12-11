/** What the browser sees of The Judge's Rule: shared by the server logic and the screens. */
import type { Card } from './cards.ts'

export const REASONS = ['sure', 'two-theories', 'guessed'] as const
export type Reason = (typeof REASONS)[number]

export type RunPhase = 'investigate' | 'theory' | 'predict' | 'done'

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
  predictions: boolean[] | null
  /** Only when done. */
  verdicts: boolean[] | null
  rule: string | null
  solved: boolean | null
}

export interface JudgeView {
  day: number
  stage: 'practice' | 'puzzle'
  practice: RunView | null
  puzzle: RunView | null
  reason: Reason | null
  /** Only when the day's puzzle is done. Never contains the answer. */
  share: string | null
}
