import { describe, expect, it } from 'vitest'
import type { LogEvent } from '../../src/shared/log.ts'
import { judgeStats, puzzleRuns } from './stats.server.ts'

const P1 = '1'.repeat(32)
const P2 = '2'.repeat(32)
const P3 = '3'.repeat(32)
let clock = Date.parse('2026-12-12T08:00:00Z')
const ev = (id: string, day: number, type: string, data?: Record<string, unknown>): LogEvent => {
  clock += 1000
  return { t: new Date(clock).toISOString(), id, exp: 'judge-rule', day, type, ...(data ? { data } : {}) }
}

/**
 * A fixture log: on day 1 three players start the practice, two go on to their first puzzle (one
 * answers the reason question and asks for a useful card, one skips); P1 plays again on day 2.
 */
const LOG: LogEvent[] = [
  ev(P1, 1, 'practice-started'),
  ev(P1, 1, 'card-asked', { practice: true, order: 1, card: 'A', yes: false, msSincePrevious: 1000 }),
  ev(P1, 1, 'call-pressed', { practice: true, cards: 1, consistent: 4, shortestProof: 1 }),
  ev(P1, 1, 'practice-finished', { solved: true, correct: 3, cards: 1, consistent: 4, ms: 30000 }),
  ev(P1, 1, 'puzzle-started'),
  ev(P1, 1, 'first-puzzle-started'),
  ev(P1, 1, 'card-asked', { practice: false, order: 1, card: 'K', yes: true, msSincePrevious: 5000 }),
  ev(P1, 1, 'card-asked', { practice: false, order: 2, card: 'F', yes: false, msSincePrevious: 4000 }),
  ev(P1, 1, 'call-pressed', { practice: false, cards: 2, consistent: 3, shortestProof: 3 }),
  ev(P1, 1, 'theory', { practice: false, text: 'two dots', skipped: false }),
  ev(P1, 1, 'predictions', { practice: false, answers: [false, true, false] }),
  ev(P1, 1, 'puzzle-finished', { solved: true, correct: 3, cards: 2, consistent: 3, ms: 60000 }),
  ev(P1, 1, 'reason', { reason: 'sure', consistent: 3 }),
  ev(P1, 1, 'useful-card-shown', { card: 'B', settles: false, consistent: 3 }),
  ev(P2, 1, 'practice-started'),
  ev(P2, 1, 'practice-finished', { solved: false, correct: 2, cards: 0, consistent: 5, ms: 10000 }),
  ev(P2, 1, 'puzzle-started'),
  ev(P2, 1, 'first-puzzle-started'),
  ev(P2, 1, 'call-pressed', { practice: false, cards: 0, consistent: 8, shortestProof: 3 }),
  ev(P2, 1, 'theory', { practice: false, text: null, skipped: true }),
  ev(P2, 1, 'predictions', { practice: false, answers: [true, true, true] }),
  ev(P2, 1, 'puzzle-finished', { solved: false, correct: 1, cards: 0, consistent: 8, ms: 20000 }),
  ev(P2, 1, 'reason-skipped', { consistent: 8 }),
  ev(P3, 1, 'practice-started'),
  ev(P1, 2, 'puzzle-started'),
  ev(P1, 2, 'card-asked', { practice: false, order: 1, card: 'B', yes: false, msSincePrevious: 9000 }),
  ev(P1, 2, 'call-pressed', { practice: false, cards: 1, consistent: 1, shortestProof: 2 }),
  ev(P1, 2, 'theory', { practice: false, text: 'striped squares', skipped: false }),
  ev(P1, 2, 'predictions', { practice: false, answers: [true, false, false] }),
  ev(P1, 2, 'puzzle-finished', { solved: true, correct: 3, cards: 1, consistent: 1, ms: 90000 }),
  ev(P1, 2, 'reason', { reason: 'two-theories', consistent: 1 }),
]

const table = (caption: string, log = LOG) => {
  const b = judgeStats(log, 3).find((x) => x.kind === 'table' && x.caption === caption)
  if (b?.kind !== 'table') throw new Error(`no table ${caption}`)
  return b
}
const row = (caption: string, label: string) => table(caption).rows.find((r) => r[0] === label)

describe("The Judge's Rule statistics from a fixture log", () => {
  it('rebuilds each day puzzle from the log, ignoring the practice', () => {
    const runs = puzzleRuns(LOG)
    expect(runs.map((r) => [r.day, r.player.slice(0, 1), r.asked.map((a) => a.card).join(''), r.consistent])).toEqual([
      [1, '1', 'KF', 3],
      [1, '2', '', 8],
      [2, '1', 'B', 1],
    ])
  })

  it('shows the practice as a funnel of players: started, finished, first scored puzzle', () => {
    expect(table('The practice, in players').rows).toEqual([
      ['Started the practice', 3, 0, 0, 3],
      ['Finished the practice', 2, 0, 0, 2],
      ['Started their first scored puzzle', 2, 0, 0, 2],
    ])
  })

  it('counts puzzles, outcomes, rules left at the call, the useful card, cards per puzzle and time', () => {
    expect(row('Puzzles', 'Puzzles started')).toEqual(['Puzzles started', 2, 1, 0, 3])
    expect(row('Puzzles', 'Puzzles finished (predictions locked)')).toEqual(['Puzzles finished (predictions locked)', 2, 1, 0, 3])
    expect(row('Puzzles', '3 of 3 correct')).toEqual(['3 of 3 correct', '1 of 2 (50 %)', '1 of 1 (100 %)', '0 of 0', '2 of 3 (67 %)'])
    expect(row('Puzzles', 'Called with one rule left')).toEqual(['Called with one rule left', 0, 1, 0, 1])
    expect(row('Puzzles', 'Called with several rules left')).toEqual(['Called with several rules left', 2, 0, 0, 2])
    expect(row('Puzzles', 'Pressed "Show a useful card" (of those offered it)')).toEqual([
      'Pressed "Show a useful card" (of those offered it)',
      '1 of 2 (50 %)',
      '0 of 0',
      '0 of 0',
      '1 of 2 (50 %)',
    ])
    expect(row('Puzzles', 'Cards asked per puzzle: mean')).toEqual(['Cards asked per puzzle: mean', '1', '1', '-', '1'])
    expect(row('Puzzles', 'Cards asked: how many puzzles (cards: puzzles)')).toEqual(['Cards asked: how many puzzles (cards: puzzles)', '0: 1, 2: 1', '1: 1', '-', '0: 1, 1: 1, 2: 1'])
    expect(row('Puzzles', 'Called without asking')).toEqual(['Called without asking', 1, 0, 0, 1])
    expect(row('Puzzles', 'Median time per puzzle')).toEqual(['Median time per puzzle', '40 s', '1 min 30 s', '-', '1 min 00 s'])
  })

  it('counts the reason answers and the skips', () => {
    expect(table('Why did you call it when you did?').rows).toEqual([
      ['I was sure', 1, 0, 0, 1],
      ['I had two theories and picked one', 0, 1, 0, 1],
      ['I guessed', 0, 0, 0, 0],
      ['Skipped ("See result")', 1, 0, 0, 1],
      ['Left at the question', 0, 0, 0, 0],
    ])
  })

  it('puts the reason answers, skips included, against the rules still fitting at the call, per puzzle', () => {
    const t = table('Why did you call it, by the rules still fitting at the call')
    expect(t.columns).toEqual(['Day', 'Answer', '1 rule left', '2', '3', '4', '5 or more', 'All'])
    expect(t.rows).toHaveLength(15)
    expect(t.rows.filter((r) => r.at(-1) !== 0)).toEqual([
      [1, 'I was sure', 0, 0, 1, 0, 0, 1],
      [1, 'Skipped ("See result")', 0, 0, 0, 0, 1, 1],
      [2, 'I had two theories and picked one', 1, 0, 0, 0, 0, 1],
    ])
  })

  it('lists every theory next to the cards and the outcome', () => {
    expect(table('Every theory, with the cards and the outcome').rows).toEqual([
      [1, '11111111', 'plain triangle 2: YES; plain square 1: NO', 2, 3, 'two dots', 'NO YES NO', '3 of 3', 'I was sure', 'shown', '1 min 00 s'],
      [1, '22222222', '(none)', 0, 8, '(skipped)', 'YES YES YES', '1 of 3', '(skipped)', '-', '20 s'],
      [2, '11111111', 'striped triangle 3: NO', 1, 1, 'striped squares', 'YES NO NO', '3 of 3', 'I had two theories and picked one', '-', '1 min 30 s'],
    ])
  })

  it('counts players who came back for another puzzle', () => {
    expect(judgeStats(LOG, 3)).toContainEqual({ kind: 'text', text: 'Players who started a puzzle on two or more days: 1 of 2.' })
  })

  it('reads events logged before the rules-left counts existed without counting them', () => {
    const old = [
      ev(P3, 3, 'puzzle-started'),
      ev(P3, 3, 'call-pressed', { practice: false, cards: 0 }),
      ev(P3, 3, 'predictions', { practice: false, answers: [true, true, true] }),
      ev(P3, 3, 'puzzle-finished', { solved: false, cards: 0, ms: 5000 }),
    ]
    expect(table('Every theory, with the cards and the outcome', old).rows).toEqual([[3, '33333333', '(none)', 0, '-', '-', 'YES YES YES', 'Not solved', '-', '-', '5 s']])
    expect(table('Puzzles', old).rows.find((r) => r[0] === 'Called with several rules left')).toEqual(['Called with several rules left', 0, 0, 0, 0])
  })
})
