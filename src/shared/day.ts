/**
 * Test days. Day 1 is LAB_START_DATE; a day starts at midnight in LAB_TIMEZONE. Pure functions,
 * shared by the server and the tests: the server is the only place that decides which day it is.
 */

export interface DayConfig {
  /** Day 1, YYYY-MM-DD, in timeZone. */
  startDate: string
  /** Number of test days. */
  days: number
  /** IANA time zone. */
  timeZone: string
}

/** Before day 1, during the test, after the last day. */
export type Phase = 'soon' | 'open' | 'over'

export interface TestDay {
  /** 1 on the start date; 0 or less before it, above `days` after the test. */
  day: number
  phase: Phase
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Whether a string is a real calendar date in YYYY-MM-DD form. */
export function isIsoDate(value: string): boolean {
  const m = DATE_RE.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = new Date(Date.UTC(y, mo - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d
}

/** Whether the runtime knows an IANA time zone. */
export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function localDate(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Whole calendar days from date `a` to date `b` (both YYYY-MM-DD). */
export function daysBetween(a: string, b: string): number {
  const ms = (s: string) => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number]
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((ms(b) - ms(a)) / 86_400_000)
}

export function phaseOf(day: number, days: number): Phase {
  if (day < 1) return 'soon'
  if (day > days) return 'over'
  return 'open'
}

/** The test day at an instant. */
export function testDay(now: Date, config: DayConfig): TestDay {
  const day = daysBetween(config.startDate, localDate(now, config.timeZone)) + 1
  return { day, phase: phaseOf(day, config.days) }
}

/** A day forced for verification (only ever applied with the admin token). */
export function overriddenDay(day: number, config: DayConfig): TestDay {
  return { day, phase: phaseOf(day, config.days) }
}
