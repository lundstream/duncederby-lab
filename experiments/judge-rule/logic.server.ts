/**
 * The Judge's Rule on the server: the state of one day's attempt, the actions that change it, and
 * the view the browser may see. Pure functions; the clock and the log come in through `ctx`.
 *
 * An attempt holds the practice (only before a player's first puzzle) and the day's puzzle. A
 * puzzle run goes investigate -> theory -> predict -> done. The attempt is finished when the day's
 * puzzle is done; the reason question and the share line come after that.
 */
import { cardById } from './cards.ts'
import { DAYS, PRACTICE, type Puzzle } from './puzzles.server.ts'
import { ruleWords, verdict } from './rules.ts'
import { type JudgeView, REASONS, type Reason, type RunPhase, type RunView } from './view.ts'

export interface Run {
  kind: 'practice' | 'puzzle'
  startedAt: string
  /** Time of the last action, for "time since the previous action". */
  lastAt: string
  asked: Array<{ card: string; yes: boolean }>
  phase: RunPhase
  theory: string | null
  predictions: boolean[] | null
  solved: boolean | null
  finishedAt: string | null
}

export interface JudgeState {
  stage: 'practice' | 'puzzle'
  practice: Run | null
  puzzle: Run | null
  reason: Reason | null
}

export interface JudgeContext {
  day: number
  now: Date
  log: (type: string, data?: Record<string, unknown>) => void
}

export class ActionError extends Error {
  override name = 'ActionError'
}

export type Action =
  | { type: 'ask'; card: string }
  | { type: 'call' }
  | { type: 'theory'; text: string | null }
  | { type: 'predict'; answers: boolean[] }
  | { type: 'continue' }
  | { type: 'reason'; reason: Reason }

export function puzzleFor(run: Pick<Run, 'kind'>, day: number): Puzzle {
  if (run.kind === 'practice') return PRACTICE
  const p = DAYS[day]
  if (!p) throw new ActionError(`No puzzle for day ${day}`)
  return p
}

const newRun = (kind: Run['kind'], now: Date): Run => ({
  kind,
  startedAt: now.toISOString(),
  lastAt: now.toISOString(),
  asked: [],
  phase: 'investigate',
  theory: null,
  predictions: null,
  solved: null,
  finishedAt: null,
})

/** Whether a player has finished the practice in an earlier attempt. */
export function practiceDone(previous: ReadonlyArray<{ state: unknown }>): boolean {
  return previous.some((a) => (a.state as JudgeState | null)?.practice?.phase === 'done')
}

export function start(ctx: JudgeContext, previousAttempts: ReadonlyArray<{ state: unknown }>): JudgeState {
  if (!practiceDone(previousAttempts)) {
    ctx.log('practice-started')
    return { stage: 'practice', practice: newRun('practice', ctx.now), puzzle: null, reason: null }
  }
  ctx.log('puzzle-started')
  return { stage: 'puzzle', practice: null, puzzle: newRun('puzzle', ctx.now), reason: null }
}

const ms = (from: string, to: Date) => Math.max(0, to.getTime() - new Date(from).getTime())

/** The result stored with a finished attempt and shown in the statistics. */
export interface JudgeResult {
  solved: boolean
  cards: number
  ms: number
}

/**
 * Applies one action. Returns the new state and, when the day's puzzle has just been decided,
 * the attempt's result.
 */
export function act(ctx: JudgeContext, state: JudgeState, input: unknown): { state: JudgeState; result?: JudgeResult } {
  const a = parseAction(input)
  const s: JudgeState = structuredClone(state)

  if (a.type === 'continue') {
    if (s.stage !== 'practice' || s.practice?.phase !== 'done') throw new ActionError('Nothing to continue.')
    s.stage = 'puzzle'
    s.puzzle = newRun('puzzle', ctx.now)
    ctx.log('puzzle-started')
    return { state: s }
  }

  if (a.type === 'reason') {
    if (s.puzzle?.phase !== 'done') throw new ActionError('The puzzle is not over yet.')
    if (s.reason) throw new ActionError('Already answered.')
    s.reason = a.reason
    ctx.log('reason', { reason: a.reason })
    return { state: s }
  }

  const run = s.stage === 'practice' ? s.practice : s.puzzle
  if (!run) throw new ActionError('No puzzle in progress.')
  const puzzle = puzzleFor(run, ctx.day)
  const practice = run.kind === 'practice'

  switch (a.type) {
    case 'ask': {
      if (run.phase !== 'investigate') throw new ActionError('The cards are closed.')
      if (!puzzle.investigation.includes(a.card)) throw new ActionError('That card is not on the table.')
      if (run.asked.some((x) => x.card === a.card)) throw new ActionError('The Judge has ruled on that card.')
      const yes = verdict(puzzle.rule, cardById(a.card))
      run.asked.push({ card: a.card, yes })
      ctx.log('card-asked', { practice, order: run.asked.length, card: a.card, yes, msSincePrevious: ms(run.lastAt, ctx.now) })
      run.lastAt = ctx.now.toISOString()
      return { state: s }
    }
    case 'call': {
      if (run.phase !== 'investigate') throw new ActionError('Already called.')
      run.phase = 'theory'
      ctx.log('call-pressed', { practice, cards: run.asked.length, msSincePrevious: ms(run.lastAt, ctx.now) })
      run.lastAt = ctx.now.toISOString()
      return { state: s }
    }
    case 'theory': {
      if (run.phase !== 'theory') throw new ActionError('Not now.')
      run.theory = a.text
      run.phase = 'predict'
      ctx.log('theory', { practice, text: a.text, skipped: a.text === null })
      run.lastAt = ctx.now.toISOString()
      return { state: s }
    }
    case 'predict': {
      if (run.phase !== 'predict') throw new ActionError('Not now.')
      if (a.answers.length !== puzzle.finals.length) throw new ActionError('Answer all three cards.')
      run.predictions = a.answers
      run.solved = puzzle.finals.every(([, yes], i) => a.answers[i] === yes)
      run.phase = 'done'
      run.finishedAt = ctx.now.toISOString()
      const took = ms(run.startedAt, ctx.now)
      ctx.log('predictions', { practice, answers: a.answers })
      ctx.log(practice ? 'practice-finished' : 'puzzle-finished', { solved: run.solved, cards: run.asked.length, ms: took })
      if (practice) return { state: s }
      return { state: s, result: { solved: run.solved, cards: run.asked.length, ms: took } }
    }
  }
}

function parseAction(input: unknown): Action {
  const o = (input ?? {}) as Record<string, unknown>
  switch (o.type) {
    case 'ask':
      if (typeof o.card !== 'string') break
      return { type: 'ask', card: o.card }
    case 'call':
    case 'continue':
      return { type: o.type }
    case 'theory': {
      if (o.text !== null && typeof o.text !== 'string') break
      const text = typeof o.text === 'string' ? [...o.text.replace(/\s+/g, ' ').trim()].slice(0, 300).join('') : null
      return { type: 'theory', text: text || null }
    }
    case 'predict':
      if (!Array.isArray(o.answers) || !o.answers.every((x) => typeof x === 'boolean')) break
      return { type: 'predict', answers: o.answers as boolean[] }
    case 'reason':
      if (!REASONS.includes(o.reason as Reason)) break
      return { type: 'reason', reason: o.reason as Reason }
  }
  throw new ActionError('Unknown action.')
}

/* ---------- What the browser sees (types in view.ts) ---------- */

function runView(run: Run, day: number): RunView {
  const p = puzzleFor(run, day)
  const askedIds = new Set(run.asked.map((x) => x.card))
  const done = run.phase === 'done'
  return {
    kind: run.kind,
    phase: run.phase,
    yes: cardById(p.yes),
    no: cardById(p.no),
    table: p.investigation.filter((c) => !askedIds.has(c)).map(cardById),
    asked: run.asked.map((x) => ({ card: cardById(x.card), yes: x.yes })),
    theory: run.theory,
    finals: run.phase === 'predict' || done ? p.finals.map(([c]) => cardById(c)) : null,
    predictions: run.predictions,
    verdicts: done ? p.finals.map(([, yes]) => yes) : null,
    rule: done ? ruleWords(p.rule) : null,
    solved: done ? run.solved : null,
  }
}

export function view(state: JudgeState, day: number): JudgeView {
  const puzzle = state.puzzle ? runView(state.puzzle, day) : null
  return {
    day,
    stage: state.stage,
    practice: state.practice ? runView(state.practice, day) : null,
    puzzle,
    reason: state.reason,
    share: puzzle?.phase === 'done' ? shareLine(day, puzzle.solved === true, puzzle.asked.length) : null,
  }
}

/** "The Judge's Rule, day 2: called it after 2 cards." Built from the outcome only. */
export function shareLine(day: number, solved: boolean, cards: number): string {
  const n = `${cards} ${cards === 1 ? 'card' : 'cards'}`
  return solved ? `The Judge's Rule, day ${day}: called it after ${n}.` : `The Judge's Rule, day ${day}: wrong call after ${n}.`
}
