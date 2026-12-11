/**
 * HTTP routes for Think Like Everyone Else, registered with the shell's helpers.
 *   POST /api/think-alike/open     opens today's vote (creating the attempt), returns the view
 *   POST /api/think-alike/act      casts the vote, returns the view
 *   POST /api/think-alike/results  the tally of the day before today (never today's)
 */
import type { FastifyInstance } from 'fastify'
import { finish, HttpError, startOrGet } from '../../src/server/attempts.ts'
import type { ShellHelpers } from '../../src/server/app.ts'
import { act, start, tally, type VoteResult, type VoteState, VoteError, view } from './logic.server.ts'

const EXP = 'think-alike'

export function voteRoutes(app: FastifyInstance, shell: ShellHelpers): void {
  app.post('/api/think-alike/open', async (req) => {
    const ctx = shell.playerContext(req)
    const log = shell.logger(ctx)
    log(EXP, 'opened', { action: 'play' })
    const existing = ctx.partition.attempt(ctx.player, EXP, ctx.today.day)
    if (!existing && ctx.today.phase !== 'open') return { day: ctx.today.day, view: null }
    const { attempt } = startOrGet(ctx.partition, ctx.player, EXP, ctx.today, ctx.now, start, log)
    return { day: ctx.today.day, view: view(ctx.today.day, attempt.state as VoteState) }
  })

  app.post('/api/think-alike/act', async (req) => {
    const ctx = shell.playerContext(req)
    const log = shell.logger(ctx)
    const attempt = ctx.partition.attempt(ctx.player, EXP, ctx.today.day)
    if (!attempt) throw new HttpError(409, 'The day has changed. Go back to the start.')
    if (attempt.status === 'finished') throw new HttpError(409, 'Your vote is final.')
    try {
      const r = act(ctx.today.day, attempt.state as VoteState, (req.body as { input?: unknown } | null)?.input, (type, data) => log(EXP, type, data))
      const next = finish(ctx.partition, attempt, r.state, r.result, ctx.now, log)
      return { day: ctx.today.day, view: view(ctx.today.day, next.state as VoteState) }
    } catch (e) {
      if (e instanceof VoteError) throw new HttpError(400, e.message)
      throw e
    }
  })

  app.post('/api/think-alike/results', async (req) => {
    const ctx = shell.playerContext(req)
    const day = Math.min(ctx.today.day - 1, shell.config.days)
    if (day < 1) throw new HttpError(404, 'There is no tally yet.')
    shell.logger(ctx)(EXP, 'opened', { action: 'results', resultsDay: day })
    const votes = ctx.partition
      .attemptsOn(EXP, day)
      .filter((a) => a.status === 'finished')
      .map((a) => ({ player: a.player, picture: (a.result as VoteResult).picture }))
    return { day, view: tally(day, votes, ctx.player) }
  })
}
