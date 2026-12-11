/**
 * The log: one JSON line per event. Every line has the anonymous id, the experiment (null for the
 * shell's own events), the test day and a timestamp. Statistics are computed from the log alone.
 */

export interface LogEvent {
  /** ISO timestamp, server clock. */
  t: string
  /** Anonymous player id. */
  id: string
  /** Experiment id, or null for shell events such as visits. */
  exp: string | null
  /** Test day (0 or less before the test, above the last day after it). */
  day: number
  type: string
  data?: Record<string, unknown>
}

/** Event types the shell writes itself. Experiments add their own. */
export const SHELL_EVENTS = {
  /** The first request from a new id. data: { order: experiment ids in home-screen order } */
  firstVisit: 'first-visit',
  /** A later page load. data: { order } */
  visit: 'visit',
  /** The player opened an action on the home screen. data: { action: 'play' | 'results', resultsDay? } */
  opened: 'opened',
  /** The day's attempt was created. */
  attemptStarted: 'attempt-started',
  /** The attempt reached its result. data: { result } */
  attemptFinished: 'attempt-finished',
  /** A share line was copied. data: { line } */
  shareCopied: 'share-copied',
} as const

export type ActionKind = 'play' | 'results'
