/**
 * The Judge's Rule in the statistics: cards asked per puzzle, solve rate, median time per puzzle,
 * the reason buttons, and every theory next to that player's cards and outcome.
 */
import type { LogEvent } from '../../src/shared/log.ts'
import { type Cell, formatMs, mean, median, round1, share, shortId, type StatsBlock, testDays } from '../../src/shared/stats.ts'
import { cardById } from './cards.ts'
import { REASONS, type Reason } from './view.ts'

const REASON_TEXT: Record<Reason, string> = { sure: 'I was sure', 'two-theories': 'I had two theories and picked one', guessed: 'I guessed' }

const cardWords = (id: string) => {
  const c = cardById(id)
  return `${c.pattern} ${c.shape} ${c.dots}`
}

interface Run {
  day: number
  player: string
  asked: Array<{ card: string; yes: boolean }>
  called: boolean
  theory: string | null
  theorySkipped: boolean
  predictions: boolean[] | null
  finished: { solved: boolean; cards: number; ms: number } | null
  reason: Reason | null
}

/** One entry per day puzzle (not the practice), from the log. */
export function puzzleRuns(events: readonly LogEvent[]): Run[] {
  const runs = new Map<string, Run>()
  const get = (e: LogEvent) => {
    const key = `${e.id}|${e.day}`
    let r = runs.get(key)
    if (!r) {
      r = { day: e.day, player: e.id, asked: [], called: false, theory: null, theorySkipped: false, predictions: null, finished: null, reason: null }
      runs.set(key, r)
    }
    return r
  }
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
        break
      case 'theory':
        get(e).theory = typeof d.text === 'string' ? d.text : null
        get(e).theorySkipped = d.skipped === true
        break
      case 'predictions':
        get(e).predictions = Array.isArray(d.answers) ? (d.answers as boolean[]) : null
        break
      case 'puzzle-finished':
        get(e).finished = { solved: d.solved === true, cards: Number(d.cards), ms: Number(d.ms) }
        break
      case 'reason':
        get(e).reason = d.reason as Reason
        break
    }
  }
  return [...runs.values()].sort((a, b) => a.day - b.day || a.player.localeCompare(b.player))
}

export function judgeStats(events: readonly LogEvent[], days: number): StatsBlock[] {
  const runs = puzzleRuns(events)
  const dayList = testDays(days)
  const columns = ['', ...dayList.map((d) => `Day ${d}`), 'Total']
  const per = (fn: (rs: Run[]) => Cell) => [...dayList.map((d) => fn(runs.filter((r) => r.day === d))), fn(runs)]
  const finished = (rs: Run[]) => rs.filter((r) => r.finished)
  const practice = (type: string, d?: number) =>
    events.filter((e) => e.type === type && e.data?.practice !== false && (d === undefined || e.day === d)).length
  const practiceRow = (label: string, type: string): Cell[] => [label, ...dayList.map((d) => practice(type, d)), practice(type)]

  const cards = (rs: Run[]) => finished(rs).map((r) => r.finished!.cards)
  const distribution = (rs: Run[]) => {
    const counts = new Map<number, number>()
    for (const n of cards(rs)) counts.set(n, (counts.get(n) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([n, c]) => `${n}: ${c}`).join(', ') || '-'
  }

  const multiDay = new Map<string, Set<number>>()
  for (const r of runs) multiDay.set(r.player, (multiDay.get(r.player) ?? new Set()).add(r.day))
  const twoOrMore = [...multiDay.values()].filter((s) => s.size >= 2).length

  const blocks: StatsBlock[] = [
    {
      kind: 'table',
      caption: 'Puzzles',
      columns,
      rows: [
        practiceRow('Practice started', 'practice-started'),
        practiceRow('Practice finished', 'practice-finished'),
        ['Puzzles started', ...per((rs) => rs.length)],
        ['Puzzles finished', ...per((rs) => finished(rs).length)],
        ['Solved', ...per((rs) => share(finished(rs).filter((r) => r.finished!.solved).length, finished(rs).length))],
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
      rows: REASONS.map((k): Cell[] => [REASON_TEXT[k], ...per((rs) => rs.filter((r) => r.reason === k).length)]).concat([
        ['Not answered', ...per((rs) => finished(rs).filter((r) => !r.reason).length)],
      ]),
    },
    {
      kind: 'table',
      caption: 'Every theory, with the cards and the outcome',
      columns: ['Day', 'Player', 'Cards asked, in order', 'Called after', 'Theory', 'Predictions', 'Outcome', 'Reason', 'Time'],
      rows: runs
        .filter((r) => r.called)
        .map((r): Cell[] => [
          r.day,
          shortId(r.player),
          r.asked.map((a) => `${cardWords(a.card)}: ${a.yes ? 'YES' : 'NO'}`).join('; ') || '(none)',
          r.asked.length,
          r.theory ?? (r.theorySkipped ? '(skipped)' : '-'),
          r.predictions ? r.predictions.map((p) => (p ? 'YES' : 'NO')).join(' ') : '-',
          r.finished ? (r.finished.solved ? 'Solved' : 'Not solved') : 'Not finished',
          r.reason ? REASON_TEXT[r.reason] : '-',
          r.finished ? formatMs(r.finished.ms) : '-',
        ]),
    },
  ]
  return blocks
}

export default judgeStats
