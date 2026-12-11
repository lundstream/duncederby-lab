import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from './app.ts'
import { readConfig } from './config.ts'
import { Store } from './store.ts'

const TOKEN = 'test-admin-token-0123456789'
const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

function setup(nowIso = '2026-12-13T09:00:00Z') {
  const dataDir = mkdtempSync(join(tmpdir(), 'lab-app-'))
  dirs.push(dataDir)
  const config = readConfig({ LAB_START_DATE: '2026-12-12', LAB_ADMIN_TOKEN: TOKEN, LAB_DATA_DIR: dataDir })
  const store = new Store(dataDir)
  const app = buildApp({ config, store, now: () => new Date(nowIso) })
  return { app, store, dataDir }
}

describe('app', () => {
  it('answers the health check', async () => {
    const { app } = setup()
    const r = await app.inject({ method: 'GET', url: '/healthz' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toBe('ok')
    expect(r.headers['content-security-policy']).toContain("default-src 'self'")
  })

  it('creates an anonymous id on the first visit and logs later visits', async () => {
    const { app, store } = setup()
    const first = await app.inject({ method: 'POST', url: '/api/visit' })
    const { id, day, phase } = first.json()
    expect(id).toMatch(/^[0-9a-f]{32}$/)
    expect([day, phase]).toEqual([2, 'open'])
    const again = await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-player': id } })
    expect(again.json().id).toBe(id)
    expect(store.live.events().map((e) => [e.type, e.id, e.day])).toEqual([
      ['first-visit', id, 2],
      ['visit', id, 2],
    ])
  })

  it('stores nothing about the request: no address, no user agent, no headers', async () => {
    const { app, dataDir } = setup()
    // Documentation-range addresses, built at run time: no address literal lives in the repository.
    const forwarded = [203, 0, 113, 9].join('.')
    const remote = [198, 51, 100, 7].join('.')
    await app.inject({
      method: 'POST',
      url: '/api/visit',
      headers: { 'user-agent': 'Probe/1.0 UniqueAgentString', 'x-forwarded-for': forwarded },
      remoteAddress: remote,
    })
    const log = readFileSync(join(dataDir, 'live', 'events.jsonl'), 'utf8')
    for (const s of ['UniqueAgentString', forwarded, remote]) expect(log).not.toContain(s)
    expect(Object.keys(JSON.parse(log.trim()))).toEqual(['t', 'id', 'exp', 'day', 'type', 'data'])
    expect(JSON.parse(log.trim()).data).toEqual({ order: [] })
  })

  it('treats a well-formed unknown id as a first visit and replaces a malformed one', async () => {
    const { app, store } = setup()
    const known = 'a'.repeat(32)
    expect((await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-player': known } })).json().id).toBe(known)
    const bad = (await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-player': 'nope' } })).json().id
    expect(bad).not.toBe('nope')
    expect(store.live.events().map((e) => e.type)).toEqual(['first-visit', 'first-visit'])
  })

  it('honours the day override only with the admin token, and then uses the test partition', async () => {
    const { app, store } = setup()
    const withoutToken = await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-day': '3' } })
    expect(withoutToken.json()).toMatchObject({ day: 2, override: false })
    const wrongToken = await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-day': '3', 'x-lab-admin': 'wrong' } })
    expect(wrongToken.json()).toMatchObject({ day: 2, override: false })
    const ok = await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-day': '3', 'x-lab-admin': TOKEN } })
    expect(ok.json()).toMatchObject({ day: 3, phase: 'open', override: true })
    const over = await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-day': '4', 'x-lab-admin': TOKEN } })
    expect(over.json()).toMatchObject({ day: 4, phase: 'over' })
    expect(store.live.events()).toHaveLength(2)
    expect(store.test.events()).toHaveLength(2)
  })

  it('shows "soon" before day 1', async () => {
    const { app } = setup('2026-12-11T20:00:00Z')
    expect((await app.inject({ method: 'POST', url: '/api/visit' })).json()).toMatchObject({ day: 0, phase: 'soon' })
  })

  it('limits the request rate per id', async () => {
    const { app } = setup()
    const id = 'b'.repeat(32)
    let limited = 0
    for (let i = 0; i < 130; i++) {
      const r = await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-player': id } })
      if (r.statusCode === 429) limited++
    }
    expect(limited).toBeGreaterThan(0)
  })

  it('protects the statistics and the log with the admin token', async () => {
    const { app } = setup()
    await app.inject({ method: 'POST', url: '/api/visit' })
    expect((await app.inject({ method: 'GET', url: '/api/admin/stats' })).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/api/admin/stats', headers: { 'x-lab-admin': 'wrong-token-of-length' } })).statusCode).toBe(401)
    const ok = await app.inject({ method: 'GET', url: '/api/admin/stats', headers: { authorization: `Bearer ${TOKEN}` } })
    expect(ok.statusCode).toBe(200)
    expect(ok.json()).toMatchObject({ partition: 'live', days: 3, today: 2, events: 1, sections: [{ id: 'shell' }] })
    const log = await app.inject({ method: 'GET', url: '/api/admin/log?partition=live', headers: { 'x-lab-admin': TOKEN } })
    expect(log.headers['content-disposition']).toContain('lab-live-events.jsonl')
    expect(log.body.trim().split('\n')).toHaveLength(1)
    const test = await app.inject({ method: 'GET', url: '/api/admin/stats?partition=test', headers: { 'x-lab-admin': TOKEN } })
    expect(test.json()).toMatchObject({ partition: 'test', events: 0 })
  })

  it('switches the statistics off without an admin token', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'lab-app-'))
    dirs.push(dataDir)
    const app = buildApp({ config: readConfig({ LAB_DATA_DIR: dataDir }), store: new Store(dataDir) })
    expect((await app.inject({ method: 'GET', url: '/api/admin/stats', headers: { 'x-lab-admin': 'anything-at-all-here' } })).statusCode).toBe(403)
  })

  it('answers unknown API paths with 404 JSON', async () => {
    const { app } = setup()
    const r = await app.inject({ method: 'GET', url: '/api/nothing' })
    expect(r.statusCode).toBe(404)
    expect(r.json()).toEqual({ error: 'Not found.' })
  })
})
