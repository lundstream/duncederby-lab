/**
 * The Judge's Rule in the statistics: the practice funnel, cards asked per puzzle, how many rules
 * still fitted at the call, the reason answers against that, the useful card, median time per
 * puzzle, and every theory next to that player's cards and outcome.
 */
import type { LogEvent } from '../../src/shared/log.ts'
import { type Cell, formatMs, mean, median, round1, share, shortId, type StatsBlock, testDays } from '../../src/shared/stats.ts'
import { cardById } from './cards.ts'
import { REASONS, type Reason } from './view.ts'

const REASON_TEXT: Record<Reason, string> = { sure: 'I was sure', 'two-theories': 'I had two theories and picked one', guessed: 'I guessed' }
const ANSWERS = [...REASONS, 'skipped', 'none'] as const
type Answer = (typeof ANSWERS)[number]
const ANSWER_TEXT: Record<Answer, string> = { ...REASON_TEXT, skipped: 'Skipped ("See result")', none: 'Left at the question' }

const cardWords = (id: string) => {
  const c = cardById(id)
  return `${c.pattern} ${c.shape} ${c.dots}`
}

interface Run {
  day: number
  player: string
  asked: Array<{ card: string; yes: boolean }>
  called: boolean
  /** Rules still fitting at the call (logged since the changes before the first player). */
  consistent: number | null
  theory: string | null
  theorySkipped: boolean
  predictions: boolean[] | null
  finished: { solved: boolean; correct: number | null; cards: number; ms: number } | null
  reason: Reason | null
  reasonSkipped: boolean
  usefulShown: boolean
}

/** One entry per day puzzle (not the practice), from the log. */
export function puzzleRuns(events: readonly LogEvent[]): Run[] {
  const runs = new Map<string, Run>()
  const get = (e: LogEvent) => {
    const key = `${e.id}|${e.day}`
    let r = runs.get(key)
    if (!r) {
      r = {
        day: e.day,
        player: e.id,
        asked: [],
        called: false,
        consistent: null,
        theory: null,
        theorySkipped: false,
        predictions: null,
        finished: null,
        reason: null,
        reasonSkipped: false,
        usefulShown: false,
      }
      runs.set(key, r)
    }
    return r
  }
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
  for (const e of [...events].sort((a, b) => a.t.localeCompare(b.t))) {
    const d = e.data ?? {}
    if (d.practice === true) continue
    switch (e.type) {
      case 'puzzle-started':
        get(e)
        break
      case 'card-asked':
        get(e).asked.push({ card: String(d.card), yes: d.yes === true })
        break
      case 'call-pressed':
        get(e).called = true
        get(e).consistent = num(d.consistent)
        break
      case 'theory':
        get(e).theory = typeof d.text === 'string' ? d.text : null
        get(e).theorySkipped = d.skipped === true
        break
      case 'predictions':
        get(e).predictions = Array.isArray(d.answers) ? (d.answers as boolean[]) : null
        break
      case 'puzzle-finished':
        get(e).finished = { solved: d.solved === true, correct: num(d.correct), cards: Number(d.cards), ms: Number(d.ms) }
        break
      case 'reason':
        get(e).reason = d.reason as Reason
        break
      case 'reason-skipped':
        get(e).reasonSkipped = true
        break
      case 'useful-card-shown':
        get(e).usefulShown = true
        break
    }
  }
  return [...runs.values()].sort((a, b) => a.day - b.day || a.player.localeCompare(b.player))
}

const answerOf = (r: Run): Answer => r.reason ?? (r.reasonSkipped ? 'skipped' : 'none')

/** Columns of rules still fitting at the call. */
const LEFT = [
  { label: '1 rule left', has: (n: number) => n === 1 },
  { label: '2', has: (n: number) => n === 2 },
  { label: '3', has: (n: number) => n === 3 },
  { label: '4', has: (n: number) => n === 4 },
  { label: '5 or more', has: (n: number) => n >= 5 },
]

export function judgeStats(events: readonly LogEvent[], days: number): StatsBlock[] {
  const runs = puzzleRuns(events)
  const dayList = testDays(days)
  const columns = ['', ...dayList.map((d) => `Day ${d}`), 'Total']
  const per = (fn: (rs: Run[]) => Cell) => [...dayList.map((d) => fn(runs.filter((r) => r.day === d))), fn(runs)]
  const finished = (rs: Run[]) => rs.filter((r) => r.finished)
  /** Finished, with the number of rules left logged at the call. */
  const measured = (rs: Run[]) => finished(rs).filter((r) => r.consistent !== null)
  /** Saw the result: answered or skipped the reason question. */
  const sawResult = (rs: Run[]) => finished(rs).filter((r) => r.reason || r.reasonSkipped)

  const players = (type: string, d?: number) => new Set(events.filter((e) => e.type === type && (d === undefined || e.day === d)).map((e) => e.id)).size
  const funnelRow = (label: string, type: string): Cell[] => [label, ...dayList.map((d) => players(type, d)), players(type)]

  const cards = (rs: Run[]) => finished(rs).map((r) => r.finished!.cards)
  const distribution = (rs: Run[]) => {
    const counts = new Map<number, number>()
    for (const n of cards(rs)) counts.set(n, (counts.get(n) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([n, c]) => `${n}: ${c}`).join(', ') || '-'
  }

  const multiDay = new Map<string, Set<number>>()
  for (const r of runs) multiDay.set(r.player, (multiDay.get(r.player) ?? new Set()).add(r.day))
  const twoOrMore = [...multiDay.values()].filter((s) => s.size >= 2).length

  const reasonRows: Cell[][] = []
  for (const d of dayList) {
    const rs = measured(runs.filter((r) => r.day === d))
    for (const a of ANSWERS) {
      const mine = rs.filter((r) => answerOf(r) === a)
      reasonRows.push([d, ANSWER_TEXT[a], ...LEFT.map((c) => mine.filter((r) => c.has(r.consistent!)).length), mine.length])
    }
  }

  const blocks: StatsBlock[] = [
    {
      kind: 'table',
      caption: 'The practice, in players',
      columns,
      rows: [
        funnelRow('Started the practice', 'practice-started'),
        funnelRow('Finished the practice', 'practice-finished'),
        funnelRow('Started their first scored puzzle', 'first-puzzle-started'),
      ],
    },
    {
      kind: 'table',
      caption: 'Puzzles',
      columns,
      rows: [
        ['Puzzles started', ...per((rs) => rs.length)],
        ['Puzzles finished (predictions locked)', ...per((rs) => finished(rs).length)],
        ['3 of 3 correct', ...per((rs) => share(finished(rs).filter((r) => r.finished!.solved).length, finished(rs).length))],
        ['Called with one rule left', ...per((rs) => measured(rs).filter((r) => r.consistent === 1).length)],
        ['Called with several rules left', ...per((rs) => measured(rs).filter((r) => r.consistent! > 1).length)],
        ['Pressed "Show a useful card" (of those offered it)', ...per((rs) => share(rs.filter((r) => r.usefulShown).length, sawResult(measured(rs)).filter((r) => r.consistent! > 1).length))],
        ['Cards asked per puzzle: mean', ...per((rs) => round1(mean(cards(rs))))],
        ['Cards asked per puzzle: median', ...per((rs) => round1(median(cards(rs))))],
        ['Cards asked: how many puzzles (cards: puzzles)', ...per(distribution)],
        ['Called without asking', ...per((rs) => finished(rs).filter((r) => r.finished!.cards === 0).length)],
        ['Median time per puzzle', ...per((rs) => formatMs(median(finished(rs).map((r) => r.finished!.ms))))],
      ],
    },
    { kind: 'text', text: `Players who started a puzzle on two or more days: ${twoOrMore} of ${multiDay.size}.` },
    {
      kind: 'table',
      caption: 'Why did you call it when you did?',
      columns,
      rows: ANSWERS.map((a): Cell[] => [ANSWER_TEXT[a], ...per((rs) => finished(rs).filter((r) => answerOf(r) === a).length)]),
    },
    {
      kind: 'table',
      caption: 'Why did you call it, by the rules still fitting at the call',
      columns: ['Day', 'Answer', ...LEFT.map((c) => c.label), 'All'],
      rows: reasonRows,
    },
    {
      kind: 'table',
      caption: 'Every theory, with the cards and the outcome',
      columns: ['Day', 'Player', 'Cards asked, in order', 'Called after', 'Rules left', 'Theory', 'Predictions', 'Outcome', 'Reason', 'Useful card', 'Time'],
      rows: runs
        .filter((r) => r.called)
        .map((r): Cell[] => [
          r.day,
          shortId(r.player),
          r.asked.map((a) => `${cardWords(a.card)}: ${a.yes ? 'YES' : 'NO'}`).join('; ') || '(none)',
          r.asked.length,
          r.consistent ?? '-',
          r.theory ?? (r.theorySkipped ? '(skipped)' : '-'),
          r.predictions ? r.predictions.map((p) => (p ? 'YES' : 'NO')).join(' ') : '-',
          r.finished ? (r.finished.correct !== null ? `${r.finished.correct} of 3` : r.finished.solved ? 'Solved' : 'Not solved') : 'Not finished',
          r.finished ? (r.reason ? REASON_TEXT[r.reason] : r.reasonSkipped ? '(skipped)' : '-') : '-',
          r.usefulShown ? 'shown' : '-',
          r.finished ? formatMs(r.finished.ms) : '-',
        ]),
    },
  ]
  return blocks
}

export default judgeStats
