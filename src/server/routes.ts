/**
 * The shell's routes for every experiment. The experiment only supplies logic; the shell decides
 * the day, keeps one attempt per player per day, stores the state, logs, and keeps next-day results
 * hidden until the day after.
 *
 *   POST /api/exp/:id/open     opens today's attempt (creating it), returns { day, view }
 *   POST /api/exp/:id/act      { input } -> one action, returns { day, view }
 *   POST /api/exp/:id/results  next-day experiments: the results of the day before today
 */
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { type ExperimentDefinition, PlayerError, type ServerContext } from '../shared/contract.ts'
import { SHELL_EVENTS } from '../shared/log.ts'
import type { RequestContext, ShellHelpers } from './app.ts'
import { finish, HttpError, saveState, startOrGet } from './attempts.ts'

export function experimentRoutes(app: FastifyInstance, shell: ShellHelpers, experiments: readonly ExperimentDefinition[]): void {
  const byId = new Map(experiments.map((x) => [x.id, x]))
  const warned = new Set<string>()

  const lookup = (req: FastifyRequest) => {
    const x = byId.get((req.params as { id: string }).id)
    if (!x) throw new HttpError(404, 'No such experiment.')
    return x
  }

  /** The experiment's own logger: declared events only (others are kept, with a warning). */
  const expLog = (x: ExperimentDefinition, ctx: RequestContext & { player: string }) => {
    const log = shell.logger(ctx)
    return (type: string, data?: Record<string, unknown>) => {
      if (!x.events[type] && !warned.has(`${x.id}/${type}`)) {
        warned.add(`${x.id}/${type}`)
        console.warn(`[lab] ${x.id} logged the undeclared event "${type}"; add it to events in index.ts`)
      }
      log(x.id, type, data)
    }
  }

  const serverContext = (x: ExperimentDefinition, ctx: RequestContext & { player: string }): ServerContext<unknown> => ({
    day: ctx.today.day,
    now: ctx.now,
    player: ctx.player,
    content: x.days[ctx.today.day],
    previous: ctx.partition
      .attemptsOf(ctx.player, x.id)
      .filter((a) => a.day < ctx.today.day)
      .map((a) => ({ day: a.day, status: a.status, state: a.state, result: a.result })),
    log: expLog(x, ctx),
  })

  const playerErrors = <T>(fn: () => T): T => {
    try {
      return fn()
    } catch (e) {
      if (e instanceof PlayerError) throw new HttpError(400, e.message)
      throw e
    }
  }

  app.post('/api/exp/:id/open', async (req) => {
    const x = lookup(req)
    const ctx = shell.playerContext(req)
    shell.logger(ctx)(x.id, SHELL_EVENTS.opened, { action: 'play' })
    const existing = ctx.partition.attempt(ctx.player, x.id, ctx.today.day)
    if (!existing && ctx.today.phase !== 'open') return { day: ctx.today.day, view: null }
    const sctx = serverContext(x, ctx)
    const { attempt } = playerErrors(() => startOrGet(ctx.partition, ctx.player, x.id, ctx.today, ctx.now, () => x.server.start(sctx), shell.logger(ctx)))
    return { day: ctx.today.day, view: x.server.view(sctx, attempt.state, attempt.status === 'finished') }
  })

  app.post('/api/exp/:id/act', async (req) => {
    const x = lookup(req)
    const ctx = shell.playerContext(req)
    const attempt = ctx.partition.attempt(ctx.player, x.id, ctx.today.day)
    if (!attempt) throw new HttpError(409, 'The day has changed. Go back to the start.')
    const sctx = serverContext(x, ctx)
    const input = (req.body as { input?: unknown } | null)?.input
    const done = attempt.status === 'finished'
    const r = playerErrors(() => x.server.action(sctx, attempt.state, input, done))
    const next =
      r.finish && !done
        ? finish(ctx.partition, attempt, r.state, playerErrors(() => x.server.finish(sctx, r.state)), ctx.now, shell.logger(ctx))
        : saveState(ctx.partition, attempt, r.state, ctx.now)
    return { day: ctx.today.day, view: x.server.view(sctx, next.state, next.status === 'finished') }
  })

  app.post('/api/exp/:id/results', async (req) => {
    const x = lookup(req)
    if (x.verdict !== 'next-day' || !x.server.results) throw new HttpError(404, 'This experiment has no results page.')
    const ctx = shell.playerContext(req)
    // Never today's or a later day: the answers stay hidden until the day after.
    const day = Math.min(ctx.today.day - 1, shell.config.days)
    if (day < 1) throw new HttpError(404, 'There are no results yet.')
    shell.logger(ctx)(x.id, SHELL_EVENTS.opened, { action: 'results', resultsDay: day })
    const attempts = ctx.partition
      .attemptsOn(x.id, day)
      .filter((a) => a.status === 'finished')
      .map((a) => ({ player: a.player, state: a.state, result: a.result }))
    const view = x.server.results({ day, content: x.days[day], player: ctx.player, attempts })
    return { day, view }
  })
}
