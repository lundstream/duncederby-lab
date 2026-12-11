/**
 * The Judge's Rule on the server: the state of one day's attempt, the actions that change it, and
 * the view the browser may see. Pure functions; the day's puzzle, the clock and the log come in
 * through the shell's context.
 *
 * An attempt holds the practice (only before a player's first puzzle) and the day's puzzle. A run
 * goes investigate -> theory -> predict -> done; a scored puzzle adds 'reason' between predict and
 * done. The attempt is finished when the predictions of the day's puzzle are locked. Nothing
 * derived from them (verdicts, count, rule, the Judge's line) reaches the browser until the reason
 * question is answered or skipped.
 */
import { type ExperimentServer, PlayerError, type ServerContext } from '../../src/shared/contract.ts'
import { consistentRules, shortestProof, usefulCard } from './analysis.server.ts'
import { cardById } from './cards.ts'
import { PRACTICE, type Puzzle } from './puzzles.server.ts'
import { ruleWords, verdict } from './rules.ts'
import { shareLine } from './text.ts'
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
  /** Scored puzzles: whether the player asked for a useful card. */
  usefulShown?: boolean
}

export interface JudgeState {
  stage: 'practice' | 'puzzle'
  practice: Run | null
  puzzle: Run | null
  /** The answer to "Why did you call it when you did?", or 'skipped' for "See result". */
  reason: Reason | 'skipped' | null
}

/** The result stored with a finished attempt. */
export interface JudgeResult {
  solved: boolean
  correct: number
  cards: number
  consistent: number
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
  | { type: 'see-result' }
  | { type: 'useful-card' }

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

/** Starts the day's puzzle; logs first-puzzle-started too when the player never started one before. */
function startPuzzle(ctx: JudgeContext): Run {
  ctx.log('puzzle-started')
  if (!ctx.previous.some((a) => (a.state as JudgeState | null)?.puzzle)) ctx.log('first-puzzle-started')
  return newRun('puzzle', ctx.now)
}

export function start(ctx: JudgeContext): JudgeState {
  if (!practiceDone(ctx.previous)) {
    ctx.log('practice-started')
    return { stage: 'practice', practice: newRun('practice', ctx.now), puzzle: null, reason: null }
  }
  return { stage: 'puzzle', practice: null, puzzle: startPuzzle(ctx), reason: null }
}

const ms = (from: string, to: Date) => Math.max(0, to.getTime() - new Date(from).getTime())
const correctCount = (p: Puzzle, predictions: readonly boolean[]) => p.finals.filter(([, yes], i) => predictions[i] === yes).length
const consistentAtCall = (p: Puzzle, run: Run) => consistentRules(p, run.asked).length

/** Applies one action. `finish` is true when the day's puzzle's predictions have just been locked. */
export function act(ctx: JudgeContext, state: JudgeState, input: unknown): { state: JudgeState; finish?: boolean } {
  const a = parseAction(input)
  const s: JudgeState = structuredClone(state)

  if (a.type === 'continue') {
    if (s.stage !== 'practice' || s.practice?.phase !== 'done') throw new PlayerError('Nothing to continue.')
    s.stage = 'puzzle'
    s.puzzle = startPuzzle(ctx)
    return { state: s }
  }

  if (a.type === 'reason' || a.type === 'see-result') {
    const run = s.puzzle
    if (!run || (run.phase !== 'reason' && run.phase !== 'done')) throw new PlayerError('Not now.')
    if (run.phase === 'done') throw new PlayerError('Already answered.')
    const consistent = consistentAtCall(puzzleFor(run, ctx), run)
    if (a.type === 'reason') {
      s.reason = a.reason
      ctx.log('reason', { reason: a.reason, consistent })
    } else {
      s.reason = 'skipped'
      ctx.log('reason-skipped', { consistent })
    }
    run.phase = 'done'
    return { state: s }
  }

  if (a.type === 'useful-card') {
    const run = s.puzzle
    if (run?.phase !== 'done' || run.predictions === null) throw new PlayerError('Not now.')
    if (run.usefulShown) return { state: s }
    const p = puzzleFor(run, ctx)
    const u = consistentAtCall(p, run) > 1 ? usefulCard(p, run.asked, run.predictions) : null
    if (!u) throw new PlayerError('There is no useful card to show.')
    run.usefulShown = true
    ctx.log('useful-card-shown', { card: u.card, settles: u.settles, consistent: consistentAtCall(p, run) })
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
      ctx.log('call-pressed', {
        practice,
        cards: run.asked.length,
        msSincePrevious: ms(run.lastAt, ctx.now),
        consistent: consistentAtCall(puzzle, run),
        shortestProof: shortestProof(puzzle),
      })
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
      const correct = correctCount(puzzle, a.answers)
      run.solved = correct === puzzle.finals.length
      run.phase = practice ? 'done' : 'reason'
      run.finishedAt = ctx.now.toISOString()
      ctx.log('predictions', { practice, answers: a.answers })
      ctx.log(practice ? 'practice-finished' : 'puzzle-finished', {
        solved: run.solved,
        correct,
        cards: run.asked.length,
        consistent: consistentAtCall(puzzle, run),
        ms: ms(run.startedAt, ctx.now),
      })
      return { state: s, finish: !practice }
    }
  }
}

/** The attempt's result, from the day puzzle once its predictions are locked. */
export function result(state: JudgeState, content: Puzzle): JudgeResult {
  const run = state.puzzle
  if (!run?.predictions || !run.finishedAt) throw new PlayerError('The puzzle is not over yet.')
  return {
    solved: run.solved === true,
    correct: correctCount(content, run.predictions),
    cards: run.asked.length,
    consistent: consistentAtCall(content, run),
    ms: ms(run.startedAt, new Date(run.finishedAt)),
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
    case 'see-result':
    case 'useful-card':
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

export function runView(run: Run, ctx: Pick<JudgeContext, 'content'>): RunView {
  const p = puzzleFor(run, ctx)
  const askedIds = new Set(run.asked.map((x) => x.card))
  const done = run.phase === 'done'
  const locked = run.phase === 'reason' || done
  const consistent = done ? consistentAtCall(p, run) : null
  const useful = done && run.kind === 'puzzle' && consistent !== null && consistent > 1 && run.predictions ? usefulCard(p, run.asked, run.predictions) : null
  return {
    kind: run.kind,
    phase: run.phase,
    yes: cardById(p.yes),
    no: cardById(p.no),
    table: p.investigation.filter((c) => !askedIds.has(c)).map(cardById),
    asked: run.asked.map((x) => ({ card: cardById(x.card), yes: x.yes })),
    theory: run.theory,
    finals: run.phase === 'predict' || locked ? p.finals.map(([c]) => cardById(c)) : null,
    predictions: locked ? run.predictions : null,
    verdicts: done ? p.finals.map(([, yes]) => yes) : null,
    rule: done ? ruleWords(p.rule) : null,
    solved: done ? run.solved : null,
    correct: done && run.predictions ? correctCount(p, run.predictions) : null,
    consistent,
    usefulAvailable: useful !== null,
    useful: useful && run.usefulShown ? { card: cardById(useful.card), yes: useful.yes, rival: useful.rival, settles: useful.settles } : null,
  }
}

export function view(ctx: Pick<JudgeContext, 'content' | 'day'>, state: JudgeState): JudgeView {
  const puzzle = state.puzzle ? runView(state.puzzle, ctx) : null
  return {
    day: ctx.day,
    stage: state.stage,
    practice: state.practice ? runView(state.practice, ctx) : null,
    puzzle,
    share: puzzle?.phase === 'done' && puzzle.correct !== null ? shareLine(ctx.day, puzzle.correct, puzzle.asked.length) : null,
  }
}

const server: ExperimentServer<Puzzle, JudgeState, JudgeResult> = {
  start,
  action: (ctx, state, input) => act(ctx, state, input),
  finish: (ctx, state) => result(state, ctx.content),
  view: (ctx, state) => view(ctx, state),
}

export default server
