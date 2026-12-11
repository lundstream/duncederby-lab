import { describe, expect, it } from 'vitest'
import type { LogEvent } from '../../src/shared/log.ts'
import { judgeStats, puzzleRuns } from './stats.server.ts'

const P1 = '1'.repeat(32)
const P2 = '2'.repeat(32)
let clock = Date.parse('2026-12-12T08:00:00Z')
const ev = (id: string, day: number, type: string, data?: Record<string, unknown>): LogEvent => {
  clock += 1000
  return { t: new Date(clock).toISOString(), id, exp: 'judge-rule', day, type, ...(data ? { data } : {}) }
}

/** A fixture log: two players on day 1, one of them again on day 2. */
const LOG: LogEvent[] = [
  ev(P1, 1, 'practice-started'),
  ev(P1, 1, 'card-asked', { practice: true, order: 1, card: 'A', yes: false, msSincePrevious: 1000 }),
  ev(P1, 1, 'practice-finished', { solved: true, cards: 1, ms: 30000 }),
  ev(P1, 1, 'puzzle-started'),
  ev(P1, 1, 'card-asked', { practice: false, order: 1, card: 'K', yes: true, msSincePrevious: 5000 }),
  ev(P1, 1, 'card-asked', { practice: false, order: 2, card: 'F', yes: false, msSincePrevious: 4000 }),
  ev(P1, 1, 'call-pressed', { practice: false, cards: 2 }),
  ev(P1, 1, 'theory', { practice: false, text: 'two dots', skipped: false }),
  ev(P1, 1, 'predictions', { practice: false, answers: [false, true, false] }),
  ev(P1, 1, 'puzzle-finished', { solved: true, cards: 2, ms: 60000 }),
  ev(P1, 1, 'reason', { reason: 'sure' }),
  ev(P2, 1, 'puzzle-started'),
  ev(P2, 1, 'call-pressed', { practice: false, cards: 0 }),
  ev(P2, 1, 'theory', { practice: false, text: null, skipped: true }),
  ev(P2, 1, 'predictions', { practice: false, answers: [true, true, true] }),
  ev(P2, 1, 'puzzle-finished', { solved: false, cards: 0, ms: 20000 }),
  ev(P1, 2, 'puzzle-started'),
  ev(P1, 2, 'card-asked', { practice: false, order: 1, card: 'B', yes: false, msSincePrevious: 9000 }),
  ev(P1, 2, 'call-pressed', { practice: false, cards: 1 }),
  ev(P1, 2, 'theory', { practice: false, text: 'striped squares', skipped: false }),
  ev(P1, 2, 'predictions', { practice: false, answers: [false, true, false] }),
  ev(P1, 2, 'puzzle-finished', { solved: true, cards: 1, ms: 90000 }),
  ev(P1, 2, 'reason', { reason: 'two-theories' }),
]

const table = (caption: string) => {
  const b = judgeStats(LOG, 3).find((x) => x.kind === 'table' && x.caption === caption)
  if (b?.kind !== 'table') throw new Error(`no table ${caption}`)
  return b
}
const row = (caption: string, label: string) => table(caption).rows.find((r) => r[0] === label)

describe("The Judge's Rule statistics from a fixture log", () => {
  it('rebuilds each day puzzle from the log, ignoring the practice', () => {
    const runs = puzzleRuns(LOG)
    expect(runs.map((r) => [r.day, r.player.slice(0, 1), r.asked.map((a) => a.card).join('')])).toEqual([
      [1, '1', 'KF'],
      [1, '2', ''],
      [2, '1', 'B'],
    ])
  })

  it('counts puzzles, solve rate, cards per puzzle and median time per day and in total', () => {
    expect(row('Puzzles', 'Practice started')).toEqual(['Practice started', 1, 0, 0, 1])
    expect(row('Puzzles', 'Practice finished')).toEqual(['Practice finished', 1, 0, 0, 1])
    expect(row('Puzzles', 'Puzzles started')).toEqual(['Puzzles started', 2, 1, 0, 3])
    expect(row('Puzzles', 'Puzzles finished')).toEqual(['Puzzles finished', 2, 1, 0, 3])
    expect(row('Puzzles', 'Solved')).toEqual(['Solved', '1 of 2 (50 %)', '1 of 1 (100 %)', '0 of 0', '2 of 3 (67 %)'])
    expect(row('Puzzles', 'Cards asked per puzzle: mean')).toEqual(['Cards asked per puzzle: mean', '1', '1', '-', '1'])
    expect(row('Puzzles', 'Cards asked: how many puzzles (cards: puzzles)')).toEqual(['Cards asked: how many puzzles (cards: puzzles)', '0: 1, 2: 1', '1: 1', '-', '0: 1, 1: 1, 2: 1'])
    expect(row('Puzzles', 'Called without asking')).toEqual(['Called without asking', 1, 0, 0, 1])
    expect(row('Puzzles', 'Median time per puzzle')).toEqual(['Median time per puzzle', '40 s', '1 min 30 s', '-', '1 min 00 s'])
  })

  it('counts the reason buttons', () => {
    expect(table('Why did you call it when you did?').rows).toEqual([
      ['I was sure', 1, 0, 0, 1],
      ['I had two theories and picked one', 0, 1, 0, 1],
      ['I guessed', 0, 0, 0, 0],
      ['Not answered', 1, 0, 0, 1],
    ])
  })

  it('lists every theory next to the cards and the outcome', () => {
    expect(table('Every theory, with the cards and the outcome').rows).toEqual([
      [1, '11111111', 'plain triangle 2: YES; plain square 1: NO', 2, 'two dots', 'NO YES NO', 'Solved', 'I was sure', '1 min 00 s'],
      [1, '22222222', '(none)', 0, '(skipped)', 'YES YES YES', 'Not solved', '-', '20 s'],
      [2, '11111111', 'striped triangle 3: NO', 1, 'striped squares', 'NO YES NO', 'Solved', 'I had two theories and picked one', '1 min 30 s'],
    ])
  })

  it('counts players who came back for another puzzle', () => {
    expect(judgeStats(LOG, 3)).toContainEqual({ kind: 'text', text: 'Players who started a puzzle on two or more days: 1 of 2.' })
  })
})
