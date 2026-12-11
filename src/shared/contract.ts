/**
 * The experiment contract. Every experiment is a folder `experiments/<id>/` whose entry point
 * `index.ts` default-exports `defineExperiment({...})`. The shell finds the folders by itself (the
 * server reads the directory, the browser build globs it), so adding an experiment never changes
 * the shell. See docs/adding-an-experiment.md.
 *
 * Server-only parts (content, server logic, statistics) live in files named `*.server.ts` and are
 * imported by their default export. The browser build replaces those files with `null`, so rules,
 * answers and other people's data can never reach the browser through the bundle.
 */
import type { AttemptState } from './home.ts'
import type { LogEvent } from './log.ts'
import type { StatsBlock } from './stats.ts'

/** When the player learns the outcome: at once, or the next day from everyone's answers. */
export type Verdict = 'immediate' | 'next-day'

/** Thrown by server logic to refuse an action; the player sees the message (HTTP 400). */
export class PlayerError extends Error {
  override name = 'PlayerError'
}

export interface PastAttempt {
  day: number
  status: 'started' | 'finished'
  state: unknown
  result: unknown
}

/** What the shell gives server logic for one request. */
export interface ServerContext<Content> {
  /** Today's test day. */
  day: number
  now: Date
  /** The anonymous id of the player. */
  player: string
  /** The experiment's content for today. */
  content: Content
  /** The player's attempts at this experiment on earlier days. */
  previous: readonly PastAttempt[]
  /** Logs one of the experiment's declared events (with id, experiment, day and time added). */
  log(type: string, data?: Record<string, unknown>): void
}

/** What the shell gives the results of a next-day experiment. */
export interface ResultsContext<Content> {
  /** The day the results are about (always before today). */
  day: number
  content: Content
  player: string
  /** Every finished attempt of that day, the player's own included. */
  attempts: ReadonlyArray<{ player: string; state: unknown; result: unknown }>
}

export interface ExperimentServer<Content, State, Result> {
  /** The state of a new attempt; called the first time the player opens the experiment on a day. */
  start(ctx: ServerContext<Content>): State
  /**
   * One player action. Return the new state; `finish: true` once the attempt has its outcome.
   * Throw PlayerError to refuse. Called on finished attempts too: refuse what is not allowed then.
   */
  action(ctx: ServerContext<Content>, state: State, input: unknown, finished: boolean): { state: State; finish?: boolean }
  /** The attempt's result, stored and logged with `attempt-finished`. Called once. */
  finish(ctx: ServerContext<Content>, state: State): Result
  /** What the browser may see of the state. Never include what the player must not know yet. */
  view(ctx: ServerContext<Content>, state: State, finished: boolean): unknown
  /** Next-day experiments only: the public results of a past day. */
  results?(ctx: ResultsContext<Content>): unknown
}

/** What the shell gives the play screen. */
export interface PlayContext<View> {
  root: HTMLElement
  day: number
  title: string
  view: View
  /** Sends an action to the server logic and returns the new view. */
  act(input: unknown): Promise<View>
  /** Logs one of the experiment's declared client events. */
  log(type: string, data?: Record<string, unknown>): void
  /** The shell's share box: copies a one-line result and logs share-copied. */
  shareBox(line: string): HTMLElement
  home(): void
}

/** What the shell gives the results screen of a next-day experiment. */
export interface ResultsScreenContext<View> {
  root: HTMLElement
  /** The day the results are about. */
  day: number
  /** The label the home screen used ("Yesterday's scores"). */
  title: string
  view: View
  log(type: string, data?: Record<string, unknown>): void
  home(): void
}

export interface Screens {
  // biome-ignore lint/suspicious/noExplicitAny: each experiment has its own view type
  play(ctx: PlayContext<any>): void
  // biome-ignore lint/suspicious/noExplicitAny: each experiment has its own view type
  results?(ctx: ResultsScreenContext<any>): void
}

export interface EventSpec {
  /** Who logs it: the server logic (ctx.log) or the screens (ctx.log in the browser). */
  from: 'server' | 'client'
  about: string
}

export interface ExperimentDefinition<Content = unknown, State = unknown, Result = unknown> {
  /** Lower case letters, digits and dashes; the same as the folder name. */
  id: string
  title: string
  /** The question the experiment answers. */
  question: string
  /** When to stop it. */
  stopCriterion: string
  verdict: Verdict
  labels: {
    /** "Today's game" */
    play: string
    /** The state of today's attempt in words, for the home screen. */
    states: Record<AttemptState, string>
    /** Next-day only: "Yesterday's scores", and after the test "The last scores". */
    results?: string
    lastResults?: string
  }
  /** Content per test day, 1 to LAB_DAYS. Server only when imported from a `*.server.ts` file. */
  days: Readonly<Record<number, Content>>
  /** Server logic (from a `*.server.ts` file; null in the browser). */
  server: ExperimentServer<Content, State, Result>
  /** The statistics section, from the experiment's events (from a `*.server.ts` file). */
  stats(events: LogEvent[], days: number): StatsBlock[]
  /** The screens, loaded when first opened. */
  screens(): Promise<{ default: Screens }>
  /** Every event the experiment logs. share-copied is the shell's and always allowed. */
  events: Readonly<Record<string, EventSpec>>
}

export function defineExperiment<Content, State, Result>(def: ExperimentDefinition<Content, State, Result>): ExperimentDefinition<Content, State, Result> {
  return def
}

const ID_RE = /^[a-z][a-z0-9-]{1,40}$/

/** Problems with a definition, as sentences; empty when it is complete. `days` is LAB_DAYS. */
export function definitionProblems(def: Partial<ExperimentDefinition> | undefined, folder: string, days: number | null): string[] {
  if (!def || typeof def !== 'object') return [`experiments/${folder}/index.ts must default-export defineExperiment({...})`]
  const p: string[] = []
  const where = `experiments/${folder}`
  if (!def.id || !ID_RE.test(def.id)) p.push(`${where}: id must be lower case letters, digits and dashes`)
  else if (def.id !== folder) p.push(`${where}: id "${def.id}" must equal the folder name`)
  for (const k of ['title', 'question', 'stopCriterion'] as const) if (typeof def[k] !== 'string' || !def[k]) p.push(`${where}: ${k} is missing`)
  if (def.verdict !== 'immediate' && def.verdict !== 'next-day') p.push(`${where}: verdict must be 'immediate' or 'next-day'`)
  if (!def.labels?.play) p.push(`${where}: labels.play is missing`)
  for (const s of ['none', 'started', 'finished'] as const) if (!def.labels?.states?.[s]) p.push(`${where}: labels.states.${s} is missing`)
  if (def.verdict === 'next-day' && (!def.labels?.results || !def.labels?.lastResults)) p.push(`${where}: a next-day experiment needs labels.results and labels.lastResults`)
  if (typeof def.screens !== 'function') p.push(`${where}: screens must be () => import('./screens.ts')`)
  if (!def.events || typeof def.events !== 'object') p.push(`${where}: events are missing`)
  if (days !== null) {
    // Server side only: these parts are null in the browser.
    const s = def.server
    if (!s || typeof s.start !== 'function' || typeof s.action !== 'function' || typeof s.finish !== 'function' || typeof s.view !== 'function') {
      p.push(`${where}: server must have start, action, finish and view`)
    } else if (def.verdict === 'next-day' && typeof s.results !== 'function') p.push(`${where}: a next-day experiment needs server.results`)
    if (typeof def.stats !== 'function') p.push(`${where}: stats is missing`)
    for (let d = 1; d <= days; d++) if (!def.days || def.days[d] === undefined) p.push(`${where}: no content for day ${d} (LAB_DAYS is ${days})`)
  }
  return p
}
