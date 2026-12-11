/**
 * The experiment's section on the statistics page, from its events (its own and the shell's
 * opened / attempt-started / attempt-finished). Return text and tables; the page shows them.
 */
import type { LogEvent } from '../../src/shared/log.ts'
import { type Cell, type StatsBlock, testDays } from '../../src/shared/stats.ts'
import days from './content.server.ts'

export default function stats(events: LogEvent[], dayCount: number): StatsBlock[] {
  const rows: Cell[][] = []
  for (const d of testDays(dayCount)) {
    for (const option of days[d]?.options ?? []) {
      rows.push([d, option, events.filter((e) => e.day === d && e.type === 'option-picked' && e.data?.option === option).length])
    }
  }
  return [{ kind: 'table', caption: 'Picks per option', columns: ['Day', 'Option', 'Picks'], rows }]
}
