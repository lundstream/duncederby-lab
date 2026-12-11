import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { LogEvent } from '../shared/log.ts'
import { formatMs, median, share } from '../shared/stats.ts'
import { computeShellStats, shellSection, shortLabel, type StatsExperiment } from './stats.ts'

const events = readFileSync(new URL('./fixtures/shell-log.jsonl', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l) as LogEvent)

const EXPERIMENTS: StatsExperiment[] = [
  { id: 'exp-a', title: 'Alpha', actions: { play: "Today's alpha" } },
  { id: 'exp-b', title: 'Beta', actions: { play: "Today's beta", results: "Yesterday's beta results" } },
]
const p = (n: number) => String(n).repeat(32)

describe('shell statistics from the fixture log', () => {
  const s = computeShellStats(events, 3, EXPERIMENTS)

  it('counts players who visited per day and in total, and those seen only outside the test', () => {
    expect(s.visitors).toEqual({ 1: 3, 2: 3, 3: 2 })
    expect(s.visitorsTotal).toBe(4)
    expect([s.visitorsBefore, s.visitorsAfter]).toEqual([1, 1])
  })

  it('counts started and finished attempts per experiment per day and in total', () => {
    expect(s.attempts).toEqual([
      { exp: 'exp-a', perDay: { 1: { started: 1, finished: 1 }, 2: { started: 3, finished: 2 }, 3: { started: 0, finished: 0 } }, total: { started: 4, finished: 3 } },
      { exp: 'exp-b', perDay: { 1: { started: 2, finished: 1 }, 2: { started: 0, finished: 0 }, 3: { started: 1, finished: 1 } }, total: { started: 3, finished: 2 } },
    ])
  })

  it('shows what returning players opened on later days, and in which order', () => {
    expect(s.returning.map((r) => r.day)).toEqual([2, 3])
    const [d2, d3] = s.returning
    expect(d2!.players).toBe(2) // the player who is new on day 2 does not count
    expect(d2!.actions.map((a) => [a.label, a.players])).toEqual([
      ["Today's alpha", 2],
      ["Today's beta", 0],
      ["Yesterday's beta results", 1],
    ])
    expect(d2!.orders).toEqual([
      { sequence: ['Alpha'], players: 1 },
      { sequence: ['Beta results', 'Alpha'], players: 1 },
    ])
    expect(d2!.openedNothing).toBe(0)
    expect(d3!.players).toBe(2)
    expect(d3!.orders).toEqual([{ sequence: ['Beta results', 'Beta'], players: 1 }])
    expect(d3!.openedNothing).toBe(1)
  })

  it('has one row per player with what they did each day', () => {
    expect(s.players.map((x) => x.id)).toEqual([p(1), p(2), p(3), p(5)])
    expect(s.players[0]).toEqual({
      id: p(1),
      firstListed: 'exp-a',
      days: { 1: ['Alpha: finished', 'Beta: finished'], 2: ['Alpha: finished', 'Beta results: opened'], 3: [] },
    })
    expect(s.players[1]!.days).toEqual({ 1: ['Beta: started'], 2: ['Alpha: started'], 3: ['Beta: finished', 'Beta results: opened'] })
    expect(s.players[1]!.firstListed).toBe('exp-b')
    expect(s.players[2]!.days).toEqual({ 1: ['visited only'], 2: [], 3: ['visited only'] })
  })

  it('turns into tables for the page', () => {
    const section = shellSection(s, EXPERIMENTS)
    const first = section.blocks[0]
    expect(first).toMatchObject({ kind: 'table', columns: ['', 'Day 1', 'Day 2', 'Day 3', 'Total'] })
    if (first?.kind === 'table') {
      expect(first.rows[0]).toEqual(['Players who visited', 3, 3, 2, 4])
      expect(first.rows[1]).toEqual(['Alpha: started', 1, 3, 0, 4])
    }
    const last = section.blocks.at(-1)
    if (last?.kind === 'table') expect(last.rows[0]).toEqual(['11111111', 'Alpha', 'Alpha: finished; Beta: finished', 'Alpha: finished; Beta results: opened', '-'])
  })
})

describe('helpers', () => {
  it('compute medians, durations and shares', () => {
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeNull()
    expect(formatMs(42_400)).toBe('42 s')
    expect(formatMs(65_000)).toBe('1 min 05 s')
    expect(share(3, 4)).toBe('3 of 4 (75 %)')
    expect(shortLabel("Today's Judge puzzle")).toBe('Judge puzzle')
    expect(shortLabel('The last tally')).toBe('Tally')
  })
})
