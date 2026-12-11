import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { colorsUsed, gridToRows } from '../../src/profile/grid.ts'
import { buildApp } from '../../src/server/app.ts'
import { readConfig } from '../../src/server/config.ts'
import { Store } from '../../src/server/store.ts'
import { act, start, tally, VoteError, view } from './logic.server.ts'
import { PICTURE_DAYS } from './pictures.ts'
import { voteRoutes } from './routes.server.ts'

describe('the pictures', () => {
  const all = Object.values(PICTURE_DAYS).flat()

  it('are nine per day for three days, 27 different ids, labels of one word', () => {
    expect(Object.keys(PICTURE_DAYS)).toEqual(['1', '2', '3'])
    for (const list of Object.values(PICTURE_DAYS)) expect(list).toHaveLength(9)
    expect(new Set(all.map((p) => p.id)).size).toBe(27)
    for (const p of all) expect(p.label).toMatch(/^[A-Z][a-z]+$/)
  })

  it('are 24 x 24, all different, drawn with an outline and palette roles only', () => {
    expect(new Set(all.map((p) => gridToRows(p.grid).join('\n'))).size).toBe(27)
    for (const p of all) {
      expect([p.grid.width, p.grid.height], p.id).toEqual([24, 24])
      expect(colorsUsed(p.grid).has('outline'), p.id).toBe(true)
      expect(colorsUsed(p.grid).size, `${p.id} uses at least three colors`).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('voting', () => {
  it('accepts one vote for a picture of the day, final once cast', () => {
    const log: string[] = []
    const r = act(1, start(), { type: 'vote', picture: 'mug' }, (t) => log.push(t))
    expect(r.result).toEqual({ picture: 'mug' })
    expect(log).toEqual(['vote-cast'])
    expect(() => act(1, r.state, { type: 'vote', picture: 'lamp' }, () => {})).toThrowError(VoteError)
    expect(() => act(1, start(), { type: 'vote', picture: 'cat' }, () => {})).toThrowError(VoteError) // a day 3 picture
    expect(view(1, r.state)).toMatchObject({ day: 1, pick: 'mug' })
    expect(view(2, start()).pictures.map((p) => p.id)).toContain('kettle')
  })
})

describe('tally', () => {
  const votes = (pairs: Array<[string, string]>) => pairs.map(([player, picture]) => ({ player, picture }))

  it('counts votes, marks the winner and the player own pick', () => {
    const t = tally(1, votes([['a', 'mug'], ['b', 'mug'], ['c', 'lamp']]), 'c')
    expect(t.total).toBe(3)
    expect(t.winners).toEqual(['mug'])
    expect(t.own).toBe('lamp')
    expect(t.pictures.find((p) => p.id === 'mug')?.votes).toBe(2)
    expect(t.pictures).toHaveLength(9)
  })

  it('lets ties share the win', () => {
    expect(tally(1, votes([['a', 'mug'], ['b', 'lamp']]), 'b').winners.sort()).toEqual(['lamp', 'mug'])
  })

  it('works for a player who did not vote and for a day nobody voted', () => {
    expect(tally(2, votes([['a', 'pan']]), 'z').own).toBeNull()
    expect(tally(3, [], null)).toMatchObject({ total: 0, winners: [], own: null })
  })
})

describe('routes: hidden collection, next-day tally', () => {
  const dirs: string[] = []
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  })

  function setup() {
    const dataDir = mkdtempSync(join(tmpdir(), 'lab-vote-'))
    dirs.push(dataDir)
    let now = new Date('2026-12-12T09:00:00Z')
    const app = buildApp({ config: readConfig({ LAB_START_DATE: '2026-12-12', LAB_DATA_DIR: dataDir }), store: new Store(dataDir), now: () => now, routes: [voteRoutes] })
    const as = (player: string) => async (url: string, input?: unknown) => {
      const r = await app.inject({ method: 'POST', url, payload: { input }, headers: { 'x-lab-player': player.repeat(32) } })
      return { status: r.statusCode, body: r.json() }
    }
    return { as, setNow: (iso: string) => (now = new Date(iso)) }
  }

  it('hides the votes on the day and shows the tally the next day, also to non-voters', async () => {
    const { as, setNow } = setup()
    const [a, b, c] = [as('a'), as('b'), as('c')]
    for (const [p, pic] of [[a, 'mug'], [b, 'mug'], [c, 'lamp']] as const) {
      await p('/api/think-alike/open')
      const r = await p('/api/think-alike/act', { type: 'vote', picture: pic })
      expect(r.body.view.pick).toBe(pic)
      expect(JSON.stringify(r.body)).not.toMatch(/votes|total|winners/)
    }
    expect((await a('/api/think-alike/act', { type: 'vote', picture: 'lamp' })).status).toBe(409)
    expect((await a('/api/think-alike/results')).status).toBe(404) // no tally on day 1
    setNow('2026-12-13T09:00:00Z')
    const t = (await as('d')('/api/think-alike/results')).body.view
    expect(t).toMatchObject({ day: 1, total: 3, winners: ['mug'], own: null })
    expect((await c('/api/think-alike/results')).body.view.own).toBe('lamp')
    // Day 2 votes stay hidden while it is day 2.
    await b('/api/think-alike/open')
    await b('/api/think-alike/act', { type: 'vote', picture: 'pan' })
    expect((await b('/api/think-alike/results')).body.view.day).toBe(1)
  })

  it('keeps the last tally after the test', async () => {
    const { as, setNow } = setup()
    setNow('2026-12-14T09:00:00Z') // day 3
    await as('a')('/api/think-alike/open')
    await as('a')('/api/think-alike/act', { type: 'vote', picture: 'owl' })
    setNow('2026-12-20T09:00:00Z') // long after the test
    expect((await as('b')('/api/think-alike/results')).body.view).toMatchObject({ day: 3, winners: ['owl'] })
  })
})
