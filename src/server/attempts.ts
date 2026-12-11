/**
 * Attempts: one per player per experiment per test day, enforced here. An attempt is created on
 * an open test day only, changes while it is started, and is finished exactly once.
 */
import { SHELL_EVENTS } from '../shared/log.ts'
import type { TestDay } from '../shared/day.ts'
import type { Attempt, Partition } from './store.ts'

export class HttpError extends Error {
  override name = 'HttpError'
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface Logger {
  (exp: string | null, type: string, data?: Record<string, unknown>): void
}

/** Returns the day's attempt, creating it (and logging attempt-started) if there is none. */
export function startOrGet(
  partition: Partition,
  player: string,
  exp: string,
  today: TestDay,
  now: Date,
  initialState: () => unknown,
  log: Logger,
): { attempt: Attempt; created: boolean } {
  const existing = partition.attempt(player, exp, today.day)
  if (existing) return { attempt: existing, created: false }
  if (today.phase !== 'open') throw new HttpError(409, 'The test is not open today.')
  const t = now.toISOString()
  const attempt: Attempt = {
    player,
    exp,
    day: today.day,
    status: 'started',
    state: initialState(),
    result: null,
    startedAt: t,
    finishedAt: null,
    updatedAt: t,
  }
  partition.saveAttempt(attempt)
  log(exp, SHELL_EVENTS.attemptStarted)
  return { attempt, created: true }
}

/** Stores a new state for a started or finished attempt. */
export function saveState(partition: Partition, attempt: Attempt, state: unknown, now: Date): Attempt {
  const next: Attempt = { ...attempt, state, updatedAt: now.toISOString() }
  partition.saveAttempt(next)
  return next
}

/** Finishes an attempt once, with its result, and logs attempt-finished. */
export function finish(partition: Partition, attempt: Attempt, state: unknown, result: unknown, now: Date, log: Logger): Attempt {
  if (attempt.status === 'finished') throw new HttpError(409, 'This attempt is already finished.')
  const t = now.toISOString()
  const next: Attempt = { ...attempt, status: 'finished', state, result, finishedAt: t, updatedAt: t }
  partition.saveAttempt(next)
  log(attempt.exp, SHELL_EVENTS.attemptFinished, { result: result as Record<string, unknown> })
  return next
}
