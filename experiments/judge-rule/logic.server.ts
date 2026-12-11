/**
 * The Judge's Rule on the server: the state of one day's attempt, the actions that change it, and
 * the view the browser may see. Pure functions; the day's puzzle, the clock and the log come in
 * through the shell's context.
 *
 * An attempt holds the practice (only before a player's first puzzle) and the day's puzzle. A
 * puzzle run goes investigate -> theory -> predict -> done. The attempt is finished when the day's
 * puzzle is done; the reason question and the share line come after that.
 */
import { type ExperimentServer, PlayerError, type ServerContext } from '../../src/shared/contract.ts'
import { cardById } from './cards.ts'
import { PRACTICE, type Puzzle } from './puzzles.server.ts'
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

/** The result stored with a finished attempt. */
export interface JudgeResult {
  solved: boolean
  cards: number
  ms: number
}

export type JudgeContext = ServerContext<Puzzle>

export type Action =
  | { type: 'ask'; card: string }
  | { type: 'call' }
  | { type: 'theory'; text: string | null }
  | { type: 'predict'; answers: boolean[] }
  | { type: 'continue' }
  | { type: 'reason'; reason: Reason }

/** The practice puzzle, or the day's puzzle from the shell's content. */
export function puzzleFor(run: Pick<Run, 'kind'>, ctx: Pick<JudgeContext, 'content'>): Puzzle {
  if (run.kind === 'practice') return PRACTICE
  if (!ctx.content) throw new PlayerError('There is no puzzle today.')
  return ctx.content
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

export function start(ctx: JudgeContext): JudgeState {
  if (!practiceDone(ctx.previous)) {
    ctx.log('practice-started')
    return { stage: 'practice', practice: newRun('practice', ctx.now), puzzle: null, reason: null }
  }
  ctx.log('puzzle-started')
  return { stage: 'puzzle', practice: null, puzzle: newRun('puzzle', ctx.now), reason: null }
}

const ms = (from: string, to: Date) => Math.max(0, to.getTime() - new Date(from).getTime())

/** Applies one action. `finish` is true when the day's puzzle has just been decided. */
export function act(ctx: JudgeContext, state: JudgeState, input: unknown): { state: JudgeState; finish?: boolean } {
  const a = parseAction(input)
  const s: JudgeState = structuredClone(state)

  if (a.type === 'continue') {
    if (s.stage !== 'practice' || s.practice?.phase !== 'done') throw new PlayerError('Nothing to continue.')
    s.stage = 'puzzle'
    s.puzzle = newRun('puzzle', ctx.now)
    ctx.log('puzzle-started')
    return { state: s }
  }

  if (a.type === 'reason') {
    if (s.puzzle?.phase !== 'done') throw new PlayerError('The puzzle is not over yet.')
    if (s.reason) throw new PlayerError('Already answered.')
    s.reason = a.reason
    ctx.log('reason', { reason: a.reason })
    return { state: s }
  }

  const run = s.stage === 'practice' ? s.practice : s.puzzle
  if (!run) throw new PlayerError('No puzzle in progress.')
  const puzzle = puzzleFor(run, ctx)
  const practice = run.kind === 'practice'

  switch (a.type) {
    case 'ask': {
      if (run.phase !== 'investigate') throw new PlayerError('The cards are closed.')
      if (!puzzle.investigation.includes(a.card)) throw new PlayerError('That card is not on the table.')
      if (run.asked.some((x) => x.card === a.card)) throw new PlayerError('The Judge has ruled on that card.')
      const yes = verdict(puzzle.rule, cardById(a.card))
      run.asked.push({ card: a.card, yes })
      ctx.log('card-asked', { practice, order: run.asked.length, card: a.card, yes, msSincePrevious: ms(run.lastAt, ctx.now) })
      run.lastAt = ctx.now.toISOString()
      return { state: s }
    }
    case 'call': {
      if (run.phase !== 'investigate') throw new PlayerError('Already called.')
      run.phase = 'theory'
      ctx.log('call-pressed', { practice, cards: run.asked.length, msSincePrevious: ms(run.lastAt, ctx.now) })
      run.lastAt = ctx.now.toISOString()
      return { state: s }
    }
    case 'theory': {
      if (run.phase !== 'theory') throw new PlayerError('Not now.')
      run.theory = a.text
      run.phase = 'predict'
      ctx.log('theory', { practice, text: a.text, skipped: a.text === null })
      run.lastAt = ctx.now.toISOString()
      return { state: s }
    }
    case 'predict': {
      if (run.phase !== 'predict') throw new PlayerError('Not now.')
      if (a.answers.length !== puzzle.finals.length) throw new PlayerError('Answer all three cards.')
      run.predictions = a.answers
      run.solved = puzzle.finals.every(([, yes], i) => a.answers[i] === yes)
      run.phase = 'done'
      run.finishedAt = ctx.now.toISOString()
      ctx.log('predictions', { practice, answers: a.answers })
      ctx.log(practice ? 'practice-finished' : 'puzzle-finished', { solved: run.solved, cards: run.asked.length, ms: ms(run.startedAt, ctx.now) })
      return { state: s, finish: !practice }
    }
  }
}

/** The attempt's result, from the finished day puzzle. */
export function result(state: JudgeState): JudgeResult {
  const run = state.puzzle
  if (run?.phase !== 'done' || !run.finishedAt) throw new PlayerError('The puzzle is not over yet.')
  return { solved: run.solved === true, cards: run.asked.length, ms: ms(run.startedAt, new Date(run.finishedAt)) }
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
  throw new PlayerError('Unknown action.')
}

/* ---------- What the browser sees (types in view.ts) ---------- */

function runView(run: Run, ctx: Pick<JudgeContext, 'content'>): RunView {
  const p = puzzleFor(run, ctx)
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

export function view(ctx: Pick<JudgeContext, 'content' | 'day'>, state: JudgeState): JudgeView {
  const puzzle = state.puzzle ? runView(state.puzzle, ctx) : null
  return {
    day: ctx.day,
    stage: state.stage,
    practice: state.practice ? runView(state.practice, ctx) : null,
    puzzle,
    reason: state.reason,
    share: puzzle?.phase === 'done' ? shareLine(ctx.day, puzzle.solved === true, puzzle.asked.length) : null,
  }
}

/** "The Judge's Rule, day 2: called it after 2 cards." Built from the outcome only. */
export function shareLine(day: number, solved: boolean, cards: number): string {
  const n = `${cards} ${cards === 1 ? 'card' : 'cards'}`
  return solved ? `The Judge's Rule, day ${day}: called it after ${n}.` : `The Judge's Rule, day ${day}: wrong call after ${n}.`
}

const server: ExperimentServer<Puzzle, JudgeState, JudgeResult> = {
  start,
  action: (ctx, state, input) => act(ctx, state, input),
  finish: (_ctx, state) => result(state),
  view: (ctx, state) => view(ctx, state),
}

export default server
