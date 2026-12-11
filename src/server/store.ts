/**
 * Storage: JSONL files on a volume, no database. Two partitions with the same layout:
 *
 *   <dataDir>/live/events.jsonl    the log, one event per line, append only
 *   <dataDir>/live/attempts.jsonl  a snapshot of an attempt each time it changes, append only
 *   <dataDir>/test/...             the same for requests made under the admin day override
 *
 * On start the files are replayed into memory (last snapshot of an attempt wins). Appends are
 * synchronous, so lines are never interleaved and a crash loses at most the line being written;
 * a damaged last line is skipped on replay.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type ActionKind, type LogEvent, SHELL_EVENTS } from '../shared/log.ts'

export type PartitionName = 'live' | 'test'

export interface Attempt {
  player: string
  exp: string
  day: number
  status: 'started' | 'finished'
  /** The experiment's own state, as JSON. */
  state: unknown
  /** The experiment's summary once finished. */
  result: unknown
  startedAt: string
  finishedAt: string | null
  updatedAt: string
}

const attemptKey = (player: string, exp: string, day: number) => `${player}|${exp}|${day}`

function readLines<T>(file: string): { rows: T[]; skipped: number } {
  if (!existsSync(file)) return { rows: [], skipped: 0 }
  const rows: T[] = []
  let skipped = 0
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    try {
      rows.push(JSON.parse(line) as T)
    } catch {
      skipped++
    }
  }
  return { rows, skipped }
}

export class Partition {
  readonly name: PartitionName
  readonly dir: string
  readonly eventsFile: string
  readonly attemptsFile: string
  private readonly players = new Set<string>()
  private readonly attempts = new Map<string, Attempt>()
  /** player|exp|day|action for every "opened" event, so the home screen can show it. */
  private readonly opened = new Set<string>()
  /** Lines that could not be parsed on start (a damaged last line after a crash). */
  readonly skipped: number

  constructor(dataDir: string, name: PartitionName) {
    this.name = name
    this.dir = join(dataDir, name)
    mkdirSync(this.dir, { recursive: true })
    this.eventsFile = join(this.dir, 'events.jsonl')
    this.attemptsFile = join(this.dir, 'attempts.jsonl')
    const events = readLines<LogEvent>(this.eventsFile)
    for (const e of events.rows) if (e && typeof e.id === 'string') this.remember(e)
    const attempts = readLines<Attempt>(this.attemptsFile)
    for (const a of attempts.rows) if (a && typeof a.player === 'string') this.attempts.set(attemptKey(a.player, a.exp, a.day), a)
    this.skipped = events.skipped + attempts.skipped
  }

  knows(player: string): boolean {
    return this.players.has(player)
  }

  append(event: LogEvent): void {
    appendFileSync(this.eventsFile, `${JSON.stringify(event)}\n`)
    this.remember(event)
  }

  private remember(event: LogEvent): void {
    this.players.add(event.id)
    if (event.type === SHELL_EVENTS.opened) this.opened.add(`${event.id}|${event.exp}|${event.day}|${String(event.data?.action)}`)
  }

  /** Whether a player opened an action on a test day. */
  wasOpened(player: string, exp: string, day: number, action: ActionKind): boolean {
    return this.opened.has(`${player}|${exp}|${day}|${action}`)
  }

  /** All events, read from disk (the file is the source of truth). */
  events(): LogEvent[] {
    return readLines<LogEvent>(this.eventsFile).rows
  }

  rawLog(): string {
    return existsSync(this.eventsFile) ? readFileSync(this.eventsFile, 'utf8') : ''
  }

  attempt(player: string, exp: string, day: number): Attempt | undefined {
    return this.attempts.get(attemptKey(player, exp, day))
  }

  /** A player's attempts at one experiment, oldest day first. */
  attemptsOf(player: string, exp: string): Attempt[] {
    return [...this.attempts.values()].filter((a) => a.player === player && a.exp === exp).sort((a, b) => a.day - b.day)
  }

  /** Every attempt at one experiment on one day. */
  attemptsOn(exp: string, day: number): Attempt[] {
    return [...this.attempts.values()].filter((a) => a.exp === exp && a.day === day)
  }

  saveAttempt(attempt: Attempt): void {
    appendFileSync(this.attemptsFile, `${JSON.stringify(attempt)}\n`)
    this.attempts.set(attemptKey(attempt.player, attempt.exp, attempt.day), attempt)
  }
}

export class Store {
  readonly live: Partition
  readonly test: Partition

  constructor(dataDir: string) {
    this.live = new Partition(dataDir, 'live')
    this.test = new Partition(dataDir, 'test')
  }

  partition(name: PartitionName): Partition {
    return name === 'test' ? this.test : this.live
  }
}
