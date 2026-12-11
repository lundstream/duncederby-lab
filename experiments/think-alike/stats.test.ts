import { describe, expect, it } from 'vitest'
import type { LogEvent } from '../../src/shared/log.ts'
import { voteStats } from './stats.server.ts'

const [A, B, C, D] = ['a', 'b', 'c', 'd'].map((x) => x.repeat(32)) as [string, string, string, string]
let clock = Date.parse('2026-12-12T08:00:00Z')
const ev = (id: string, day: number, type: string, data?: Record<string, unknown>): LogEvent => {
  clock += 1000
  return { t: new Date(clock).toISOString(), id, exp: 'think-alike', day, type, ...(data ? { data } : {}) }
}
const vote = (id: string, day: number, picture: string) => ev(id, day, 'vote-cast', { picture })
const tally = (id: string, day: number) => ev(id, day, 'opened', { action: 'results', resultsDay: day - 1 })

/** A fixture log over three days. */
const LOG: LogEvent[] = [
  vote(A, 1, 'mug'),
  vote(B, 1, 'mug'),
  vote(C, 1, 'lamp'),
  tally(A, 2),
  vote(A, 2, 'pan'),
  tally(B, 2),
  tally(B, 2), // opening twice counts once
  vote(D, 2, 'kettle'),
  tally(C, 3),
  vote(C, 3, 'cat'),
  vote(A, 3, 'cat'),
  ev(B, 3, 'vote-screen-opened'),
]

describe('Think Like Everyone Else statistics from a fixture log', () => {
  const [votes, back] = voteStats(LOG, 3)

  it('counts votes per picture per day, all nine pictures listed', () => {
    if (votes?.kind !== 'table') throw new Error('no table')
    const day1 = votes.rows.filter((r) => r[0] === 1)
    expect(day1).toHaveLength(9)
    expect(day1.slice(0, 3)).toEqual([
      [1, 'Mug', 2],
      [1, 'Lamp', 1],
      [1, 'Book', 0],
    ])
    expect(votes.rows.filter((r) => r[0] === 3 && r[2] !== 0)).toEqual([[3, 'Cat', 2]])
  })

  it('counts tally openers, those who voted again and those who did only one of the two', () => {
    if (back?.kind !== 'table') throw new Error('no table')
    expect(back.columns).toEqual(['Day', 'Opened the tally', 'Of those, voted that day', 'Opened the tally only', 'Voted only'])
    expect(back.rows).toEqual([
      [2, 2, 1, 1, 1],
      [3, 1, 1, 0, 1],
    ])
  })
})
