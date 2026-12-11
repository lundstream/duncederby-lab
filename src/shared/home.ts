/** The home screen's data: shared by the server (which builds it) and the client (which shows it). */
import type { Phase } from './day.ts'
import type { ActionKind } from './log.ts'

export type AttemptState = 'none' | 'started' | 'finished'
export type ResultsState = 'unopened' | 'opened'

export interface HomeAction {
  exp: string
  kind: ActionKind
  label: string
  /** Machine-readable state, for tests and the browser checks. */
  state: AttemptState | ResultsState
  /** The state in words, as shown. */
  stateLabel: string
  /** For results: the day the results are about. */
  resultsDay?: number
}

export interface HomeView {
  day: number
  phase: Phase
  days: number
  /** Experiment ids in this player's order. */
  order: string[]
  actions: HomeAction[]
}
