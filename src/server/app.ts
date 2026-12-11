/**
 * The Fastify app: health, visits and the per-request context (player id, test day, partition).
 *
 * Request headers from the client:
 *   X-Lab-Player  the anonymous id from browser storage
 *   X-Lab-Admin   the admin token (only with the day override and on the statistics page)
 *   X-Lab-Day     a test day to show instead of today; honoured only with a valid admin token,
 *                 and then everything is read from and written to the test partition
 *
 * Nothing about the request itself (address, user agent, headers) is logged or stored.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import { overriddenDay, testDay, type TestDay } from '../shared/day.ts'
import { type LogEvent, SHELL_EVENTS } from '../shared/log.ts'
import { HttpError, type Logger } from './attempts.ts'
import type { LabConfig } from './config.ts'
import type { ExperimentDefinition } from '../shared/contract.ts'
import { experimentOrder, type HomeEntry, homeView } from './home.ts'
import { buildReport, type StatsEntry } from './report.ts'
import { experimentRoutes } from './routes.ts'
import { isPlayerId, newPlayerId } from './ids.ts'
import { cleanEventData, RateLimiter } from './limits.ts'
import type { Partition, Store } from './store.ts'

export interface AppDeps {
  config: LabConfig
  store: Store
  /** The clock; tests pass a fixed one. */
  now?: () => Date
  /** The built client (dist/). Served when it exists. */
  clientDir?: string | null
  /** The experiments, as loaded from experiments/ (see experiments.ts). */
  experiments?: readonly ExperimentDefinition[]
}

/** What the home screen needs from each experiment's definition. */
export function homeEntries(experiments: readonly ExperimentDefinition[]): HomeEntry[] {
  return experiments.map((x) => ({
    id: x.id,
    playLabel: x.labels.play,
    states: x.labels.states,
    results: x.verdict === 'next-day' ? { label: x.labels.results ?? '', lastLabel: x.labels.lastResults ?? '' } : undefined,
  }))
}

/** What the statistics page needs from each experiment's definition. */
export function statsEntries(experiments: readonly ExperimentDefinition[]): StatsEntry[] {
  return experiments.map((x) => ({
    id: x.id,
    title: x.title,
    question: x.question,
    stopCriterion: x.stopCriterion,
    actions: x.verdict === 'next-day' ? { play: x.labels.play, results: x.labels.results } : { play: x.labels.play },
    events: x.events,
    compute: (events, days) => x.stats(events, days),
  }))
}

export interface RequestContext {
  partition: Partition
  /** The player id from the request, if well formed. */
  player: string | null
  today: TestDay
  override: boolean
  now: Date
}

export interface ShellHelpers {
  config: LabConfig
  store: Store
  context(req: FastifyRequest): RequestContext
  /** The context of a request that must come from a known player. */
  playerContext(req: FastifyRequest): RequestContext & { player: string }
  logger(ctx: RequestContext & { player: string }): Logger
  isAdmin(req: FastifyRequest): boolean
}

const hash = (s: string) => createHash('sha256').update(s).digest()

export function tokenMatches(given: string | undefined, expected: string | null): boolean {
  if (!expected || !given) return false
  return timingSafeEqual(hash(given), hash(expected))
}

const header = (req: FastifyRequest, name: string): string | undefined => {
  const v = req.headers[name]
  return typeof v === 'string' ? v : undefined
}

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export function buildApp(deps: AppDeps): FastifyInstance {
  const { config, store } = deps
  const now = deps.now ?? (() => new Date())
  const experiments = deps.experiments ?? []
  const home = homeEntries(experiments)
  const stats = statsEntries(experiments)
  // No request logging: Fastify's default would write addresses and user agents to the console.
  const app = Fastify({ logger: false, bodyLimit: 16 * 1024, trustProxy: false })

  const perPlayer = new RateLimiter({ capacity: 120, perSecond: 2 })
  const newIds = new RateLimiter({ capacity: 60, perSecond: 1 })

  const isAdmin = (req: FastifyRequest) => tokenMatches(header(req, 'x-lab-admin'), config.adminToken)

  const context = (req: FastifyRequest): RequestContext => {
    const t = now()
    const dayHeader = header(req, 'x-lab-day')
    const wantsOverride = dayHeader !== undefined && /^-?\d{1,3}$/.test(dayHeader)
    const override = wantsOverride && isAdmin(req)
    const player = header(req, 'x-lab-player')
    return {
      partition: store.partition(override ? 'test' : 'live'),
      player: isPlayerId(player) ? player : null,
      today: override ? overriddenDay(Number(dayHeader), config) : testDay(t, config),
      override,
      now: t,
    }
  }

  const logger =
    (ctx: RequestContext & { player: string }): Logger =>
    (exp, type, data) => {
      const event: LogEvent = { t: ctx.now.toISOString(), id: ctx.player, exp, day: ctx.today.day, type }
      const clean = cleanEventData(data)
      if (clean) event.data = clean
      ctx.partition.append(event)
    }

  const playerContext = (req: FastifyRequest) => {
    const ctx = context(req)
    if (!ctx.player) throw new HttpError(400, 'Missing player id.')
    return ctx as RequestContext & { player: string }
  }

  const shell: ShellHelpers = { config, store, context, playerContext, logger, isAdmin }

  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/')) return
    const key = header(req, 'x-lab-player') ?? 'anonymous'
    if (!perPlayer.take(isPlayerId(key) ? key : 'anonymous', Date.now())) {
      reply.code(429).send({ error: 'Too many requests. Wait a moment.' })
    }
  })

  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('Content-Security-Policy', CSP)
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('X-Frame-Options', 'DENY')
    reply.header('Referrer-Policy', 'no-referrer')
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()')
    reply.header('Cross-Origin-Opener-Policy', 'same-origin')
    const path = req.url.split('?')[0] ?? ''
    if (path.startsWith('/api/') || path === '/healthz') reply.header('Cache-Control', 'no-store')
    else if (path.startsWith('/assets/')) reply.header('Cache-Control', 'public, max-age=31536000, immutable')
    else reply.header('Cache-Control', 'no-cache')
    return payload
  })

  app.setErrorHandler((err: Error & { statusCode?: number }, _req: FastifyRequest, reply: FastifyReply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message })
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message })
    console.error(`[lab] ${err.name}: ${err.message}`)
    return reply.code(500).send({ error: 'Something went wrong.' })
  })

  app.get('/healthz', async (_req, reply) => reply.type('text/plain').send('ok'))

  /** A page load. Creates an id for a new browser; logs first-visit or visit. */
  app.post('/api/visit', async (req) => {
    const ctx = context(req)
    let id = ctx.player
    let first = false
    if (!id || !ctx.partition.knows(id)) {
      if (!id) {
        if (!newIds.take('new', Date.now())) throw new HttpError(429, 'Too many new visitors. Try again in a minute.')
        id = newPlayerId()
      }
      first = true
    }
    const log = logger({ ...ctx, player: id })
    const order = experimentOrder(
      home.map((e) => e.id),
      id,
    )
    log(null, first ? SHELL_EVENTS.firstVisit : SHELL_EVENTS.visit, { order })
    return { id, day: ctx.today.day, phase: ctx.today.phase, days: config.days, override: ctx.override }
  })

  /** The home screen: today's actions and yesterday's results, each with its state. */
  app.post('/api/home', async (req) => {
    const ctx = playerContext(req)
    return homeView(home, ctx.partition, ctx.player, ctx.today, config.days)
  })

  const requireAdmin = (req: FastifyRequest) => {
    if (!config.adminToken) throw new HttpError(403, 'Statistics are off: LAB_ADMIN_TOKEN is not set.')
    const bearer = header(req, 'authorization')?.replace(/^Bearer\s+/i, '')
    if (!tokenMatches(header(req, 'x-lab-admin') ?? bearer, config.adminToken)) throw new HttpError(401, 'Wrong admin token.')
    const q = req.query as { partition?: string }
    return store.partition(q.partition === 'test' ? 'test' : 'live')
  }

  /** The statistics, computed from the log of one partition. Admin token required. */
  app.get('/api/admin/stats', async (req) => {
    const partition = requireAdmin(req)
    return buildReport(partition.events(), partition.name, config, testDay(now(), config).day, stats, now())
  })

  /** The raw log of one partition, as a download. Admin token required. */
  app.get('/api/admin/log', async (req, reply) => {
    const partition = requireAdmin(req)
    reply.header('Content-Disposition', `attachment; filename="lab-${partition.name}-events.jsonl"`)
    return reply.type('application/x-ndjson; charset=utf-8').send(partition.rawLog())
  })

  /** An event sent by an experiment's screen. Only declared types are accepted. */
  app.post('/api/event', async (req) => {
    const ctx = playerContext(req)
    const body = (req.body ?? {}) as { exp?: unknown; type?: unknown; data?: unknown }
    const x = experiments.find((e) => e.id === body.exp)
    if (!x) throw new HttpError(400, 'Unknown experiment.')
    const type = typeof body.type === 'string' ? body.type : ''
    if (type !== SHELL_EVENTS.shareCopied && x.events[type]?.from !== 'client') throw new HttpError(400, 'Unknown event.')
    logger(ctx)(x.id, type, body.data as Record<string, unknown> | undefined)
    return { ok: true }
  })

  experimentRoutes(app, shell, experiments)

  if (deps.clientDir && existsSync(deps.clientDir)) {
    app.register(fastifyStatic, { root: deps.clientDir, index: ['index.html'], wildcard: true })
  }

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found.' })
    return reply.code(404).type('text/plain').send('Not found')
  })

  return app
}
