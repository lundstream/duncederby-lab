/**
 * HTTP routes for The Judge's Rule, registered with the shell's helpers.
 *   POST /api/judge-rule/open  opens today's puzzle (creating the attempt), returns the view
 *   POST /api/judge-rule/act   applies one action, returns the new view
 */
import type { FastifyInstance } from 'fastify'
import { finish, HttpError, saveState, startOrGet } from '../../src/server/attempts.ts'
import type { ShellHelpers } from '../../src/server/app.ts'
import { act, ActionError, type JudgeState, start, view } from './logic.server.ts'

const EXP = 'judge-rule'

export function judgeRoutes(app: FastifyInstance, shell: ShellHelpers): void {
  app.post('/api/judge-rule/open', async (req) => {
    const ctx = shell.playerContext(req)
    const log = shell.logger(ctx)
    log(EXP, 'opened', { action: 'play' })
    const existing = ctx.partition.attempt(ctx.player, EXP, ctx.today.day)
    if (!existing && ctx.today.phase !== 'open') return { day: ctx.today.day, view: null }
    const previous = ctx.partition.attemptsOf(ctx.player, EXP).filter((a) => a.day < ctx.today.day)
    const jctx = { day: ctx.today.day, now: ctx.now, log: (type: string, data?: Record<string, unknown>) => log(EXP, type, data) }
    const { attempt } = startOrGet(ctx.partition, ctx.player, EXP, ctx.today, ctx.now, () => start(jctx, previous), log)
    return { day: ctx.today.day, view: view(attempt.state as JudgeState, ctx.today.day) }
  })

  app.post('/api/judge-rule/act', async (req) => {
    const ctx = shell.playerContext(req)
    const log = shell.logger(ctx)
    const attempt = ctx.partition.attempt(ctx.player, EXP, ctx.today.day)
    if (!attempt) throw new HttpError(409, 'The day has changed. Go back to the start.')
    const jctx = { day: ctx.today.day, now: ctx.now, log: (type: string, data?: Record<string, unknown>) => log(EXP, type, data) }
    try {
      const r = act(jctx, attempt.state as JudgeState, (req.body as { input?: unknown } | null)?.input)
      const next = r.result ? finish(ctx.partition, attempt, r.state, r.result, ctx.now, log) : saveState(ctx.partition, attempt, r.state, ctx.now)
      return { day: ctx.today.day, view: view(next.state as JudgeState, ctx.today.day) }
    } catch (e) {
      if (e instanceof ActionError) throw new HttpError(400, e.message)
      throw e
    }
  })
}
