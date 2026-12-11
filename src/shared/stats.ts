/**
 * The statistics report: sections made of plain blocks (text and tables), so the statistics page
 * can show any experiment's section without knowing anything about it. Plus small helpers that
 * every section uses.
 */

export type Cell = string | number
export type StatsBlock =
  | { kind: 'text'; text: string }
  | { kind: 'table'; caption?: string; columns: string[]; rows: Cell[][] }

export interface StatsSection {
  id: string
  title: string
  /** For experiments: the question the experiment answers and when to stop it. */
  question?: string
  stopCriterion?: string
  blocks: StatsBlock[]
}

export interface StatsReport {
  partition: 'live' | 'test'
  generatedAt: string
  startDate: string
  timeZone: string
  days: number
  today: number
  events: number
  sections: StatsSection[]
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

export function mean(values: readonly number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}

/** "1 min 05 s", "42 s", "-" */
export function formatMs(ms: number | null): string {
  if (ms === null) return '-'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
}

/** "3 of 4 (75 %)", "0 of 0" */
export function share(part: number, whole: number): string {
  return whole === 0 ? '0 of 0' : `${part} of ${whole} (${Math.round((part / whole) * 100)} %)`
}

export function round1(n: number | null): string {
  return n === null ? '-' : String(Math.round(n * 10) / 10)
}

/** The first eight characters of an id: enough to tell players apart in a table. */
export const shortId = (id: string) => id.slice(0, 8)

export const testDays = (days: number) => Array.from({ length: days }, (_, i) => i + 1)
