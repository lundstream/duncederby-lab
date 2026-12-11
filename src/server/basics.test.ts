import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { finish, HttpError, saveState, startOrGet } from './attempts.ts'
import { ConfigError, readConfig } from './config.ts'
import { isPlayerId, newPlayerId, rotate, rotationFor } from './ids.ts'
import { cleanEventData, clipText, RateLimiter } from './limits.ts'
import { Store } from './store.ts'

const dirs: string[] = []
export function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'lab-test-'))
  dirs.push(d)
  return d
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('readConfig', () => {
  const now = new Date('2026-12-11T12:00:00Z')

  it('has defaults: today in Stockholm, 3 days, port 8091, no admin token', () => {
    const c = readConfig({}, now)
    expect(c).toMatchObject({ startDate: '2026-12-11', days: 3, timeZone: 'Europe/Stockholm', port: 8091, adminToken: null })
  })

  it('reads every variable', () => {
    const c = readConfig(
      { LAB_START_DATE: '2026-12-12', LAB_DAYS: '5', LAB_TIMEZONE: 'UTC', LAB_ADMIN_TOKEN: 'x'.repeat(20), PORT: '9000', LAB_DATA_DIR: '/tmp/x' },
      now,
    )
    expect(c).toMatchObject({ startDate: '2026-12-12', days: 5, timeZone: 'UTC', adminToken: 'x'.repeat(20), port: 9000 })
  })

  it.each([
    [{ LAB_START_DATE: '12/12/2026' }, 'LAB_START_DATE'],
    [{ LAB_START_DATE: '2026-02-30' }, 'LAB_START_DATE'],
    [{ LAB_DAYS: '0' }, 'LAB_DAYS'],
    [{ LAB_DAYS: '2.5' }, 'LAB_DAYS'],
    [{ LAB_TIMEZONE: 'Nowhere/Town' }, 'LAB_TIMEZONE'],
    [{ PORT: 'eighty' }, 'PORT'],
    [{ LAB_ADMIN_TOKEN: 'short' }, 'LAB_ADMIN_TOKEN'],
  ])('rejects %o naming %s', (env, name) => {
    expect(() => readConfig(env, now)).toThrowError(ConfigError)
    expect(() => readConfig(env, now)).toThrowError(name)
  })

  it('never puts the admin token in an error message', () => {
    expect(() => readConfig({ LAB_ADMIN_TOKEN: 'secret' }, now)).toThrowError(/^(?!.*secret).*$/)
  })
})

describe('ids', () => {
  it('are 32 random hex characters', () => {
    const a = newPlayerId()
    expect(isPlayerId(a)).toBe(true)
    expect(a).not.toBe(newPlayerId())
    expect(isPlayerId('ABC')).toBe(false)
    expect(isPlayerId(`${a}0`)).toBe(false)
  })

  it('rotate two items by the parity of the id', () => {
    expect(rotationFor('0'.repeat(31) + 'a', 2)).toBe(0)
    expect(rotationFor('0'.repeat(31) + 'b', 2)).toBe(1)
    expect(rotate(['x', 'y'], 1)).toEqual(['y', 'x'])
    expect(rotate(['x', 'y', 'z'], 4)).toEqual(['y', 'z', 'x'])
  })

  it('split random ids about evenly', () => {
    let odd = 0
    for (let i = 0; i < 2000; i++) odd += rotationFor(newPlayerId(), 2)
    expect(odd).toBeGreaterThan(850)
    expect(odd).toBeLessThan(1150)
  })
})

describe('limits', () => {
  it('rate limits per key and refills over time', () => {
    const r = new RateLimiter({ capacity: 3, perSecond: 1 })
    expect([r.take('a', 0), r.take('a', 0), r.take('a', 0), r.take('a', 0)]).toEqual([true, true, true, false])
    expect(r.take('b', 0)).toBe(true)
    expect(r.take('a', 1000)).toBe(true)
    expect(r.take('a', 1000)).toBe(false)
  })

  it('clips text and cleans event data', () => {
    expect(clipText('  a  b\n c ', 10)).toBe('a b c')
    expect(clipText('x'.repeat(500)).length).toBe(300)
    expect(cleanEventData({ text: 'y'.repeat(400), n: Number.NaN, 'bad key': 1, nested: { ok: true } })).toEqual({
      text: 'y'.repeat(300),
      n: null,
      nested: { ok: true },
    })
    expect(cleanEventData('not an object')).toBeUndefined()
    expect(cleanEventData({ many: Array.from({ length: 50 }, () => 'z'.repeat(300)) })).toEqual({ truncated: true })
  })
})

describe('Store', () => {
  it('appends events and attempts and replays them after a restart', () => {
    const dir = tempDir()
    const s1 = new Store(dir)
    s1.live.append({ t: '2026-12-12T08:00:00.000Z', id: 'p1', exp: null, day: 1, type: 'first-visit' })
    s1.live.saveAttempt({
      player: 'p1', exp: 'e', day: 1, status: 'started', state: { n: 1 }, result: null,
      startedAt: 't', finishedAt: null, updatedAt: 't',
    })
    s1.live.saveAttempt({
      player: 'p1', exp: 'e', day: 1, status: 'finished', state: { n: 2 }, result: { ok: true },
      startedAt: 't', finishedAt: 't2', updatedAt: 't2',
    })
    const s2 = new Store(dir)
    expect(s2.live.knows('p1')).toBe(true)
    expect(s2.test.knows('p1')).toBe(false)
    expect(s2.live.attempt('p1', 'e', 1)).toMatchObject({ status: 'finished', state: { n: 2 } })
    expect(s2.live.events()).toHaveLength(1)
    expect(readFileSync(join(dir, 'live', 'attempts.jsonl'), 'utf8').trim().split('\n')).toHaveLength(2)
  })

  it('skips a damaged last line', () => {
    const dir = tempDir()
    new Store(dir)
    writeFileSync(join(dir, 'live', 'events.jsonl'), '{"t":"x","id":"p","exp":null,"day":1,"type":"visit"}\n{"t":"x","id":')
    const s = new Store(dir)
    expect(s.live.skipped).toBe(1)
    expect(s.live.events()).toHaveLength(1)
  })
})

describe('attempts', () => {
  const open = { day: 2, phase: 'open' as const }
  const now = new Date('2026-12-13T09:00:00Z')

  it('allows one attempt per player per experiment per day', () => {
    const p = new Store(tempDir()).live
    const logged: string[] = []
    const log = (_exp: string | null, type: string) => logged.push(type)
    const a = startOrGet(p, 'p1', 'e', open, now, () => ({ step: 0 }), log)
    expect(a.created).toBe(true)
    const again = startOrGet(p, 'p1', 'e', open, now, () => ({ step: 99 }), log)
    expect(again.created).toBe(false)
    expect(again.attempt.state).toEqual({ step: 0 })
    expect(startOrGet(p, 'p1', 'other', open, now, () => ({}), log).created).toBe(true)
    expect(startOrGet(p, 'p1', 'e', { day: 3, phase: 'open' }, now, () => ({}), log).created).toBe(true)
    expect(logged).toEqual(['attempt-started', 'attempt-started', 'attempt-started'])
  })

  it('refuses to start before or after the test', () => {
    const p = new Store(tempDir()).live
    const log = () => {}
    expect(() => startOrGet(p, 'p1', 'e', { day: 0, phase: 'soon' }, now, () => ({}), log)).toThrowError(HttpError)
    expect(() => startOrGet(p, 'p1', 'e', { day: 4, phase: 'over' }, now, () => ({}), log)).toThrowError(HttpError)
  })

  it('finishes once and keeps the result', () => {
    const p = new Store(tempDir()).live
    const logged: Array<[string, unknown]> = []
    const log = (_e: string | null, type: string, data?: unknown) => logged.push([type, data])
    let { attempt } = startOrGet(p, 'p1', 'e', open, now, () => ({ step: 0 }), log)
    attempt = saveState(p, attempt, { step: 1 }, now)
    attempt = finish(p, attempt, { step: 2 }, { score: 3 }, now, log)
    expect(p.attempt('p1', 'e', 2)).toMatchObject({ status: 'finished', result: { score: 3 }, state: { step: 2 } })
    expect(() => finish(p, attempt, {}, {}, now, log)).toThrowError(HttpError)
    expect(logged.at(-1)).toEqual(['attempt-finished', { result: { score: 3 } }])
  })
})
