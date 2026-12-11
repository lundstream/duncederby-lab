/**
 * Think Like Everyone Else in the statistics: votes per picture per day, and from day 2 how many
 * players opened the tally, how many of those voted again, and how many did only one of the two.
 */
import type { LogEvent } from '../../src/shared/log.ts'
import { type Cell, type StatsBlock, testDays } from '../../src/shared/stats.ts'
import { PICTURE_DAYS } from './pictures.ts'

export function voteStats(events: readonly LogEvent[], days: number): StatsBlock[] {
  const dayList = testDays(days)
  const votes = events.filter((e) => e.type === 'vote-cast')
  const tallyOpened = events.filter((e) => e.type === 'opened' && e.data?.action === 'results')

  const votesTable: Cell[][] = []
  for (const d of dayList) {
    const pictures = PICTURE_DAYS[d] ?? []
    const counts = pictures.map((p) => ({ label: p.label, n: votes.filter((v) => v.day === d && v.data?.picture === p.id).length }))
    for (const c of counts.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))) votesTable.push([d, c.label, c.n])
  }

  const returnRows: Cell[][] = dayList
    .filter((d) => d >= 2)
    .map((d) => {
      const opened = new Set(tallyOpened.filter((e) => e.day === d).map((e) => e.id))
      const voted = new Set(votes.filter((e) => e.day === d).map((e) => e.id))
      const both = [...opened].filter((id) => voted.has(id)).length
      return [d, opened.size, both, opened.size - both, voted.size - both]
    })

  return [
    {
      kind: 'table',
      caption: 'Votes per picture',
      columns: ['Day', 'Picture', 'Votes'],
      rows: votesTable,
    },
    {
      kind: 'table',
      caption: 'Tally and voting again (from day 2)',
      columns: ['Day', 'Opened the tally', 'Of those, voted that day', 'Opened the tally only', 'Voted only'],
      rows: returnRows,
    },
  ]
}

export default voteStats
