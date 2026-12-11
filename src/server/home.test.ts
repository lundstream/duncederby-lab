import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { HomeView } from '../shared/home.ts'
import { buildApp } from './app.ts'
import { readConfig } from './config.ts'
import { fakeExperiment } from './fixtures/fake.ts'
import { experimentOrder } from './home.ts'
import { Store } from './store.ts'

const EXPERIMENTS = [
  fakeExperiment('exp-b', 'immediate', { play: 'Play B', states: { none: 'B new', started: 'B going', finished: 'B done' } }),
  fakeExperiment('exp-a', 'next-day', { play: 'Play A', states: { none: 'A new', started: 'A going', finished: 'A done' }, results: "Yesterday's A", lastResults: 'Last A' }),
]
const EVEN = `${'0'.repeat(31)}2`
const ODD = `${'0'.repeat(31)}3`

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

function setup() {
  const dataDir = mkdtempSync(join(tmpdir(), 'lab-home-'))
  dirs.push(dataDir)
  let now = new Date('2026-12-12T09:00:00Z')
  const store = new Store(dataDir)
  const app = buildApp({ config: readConfig({ LAB_START_DATE: '2026-12-12', LAB_DATA_DIR: dataDir }), store, now: () => now, experiments: EXPERIMENTS })
  const home = async (player: string) =>
    (await app.inject({ method: 'POST', url: '/api/home', headers: { 'x-lab-player': player } })).json() as HomeView
  return { app, store, home, setNow: (iso: string) => (now = new Date(iso)) }
}

describe('order of experiments', () => {
  it('alternates by the parity of the id and never changes for a player', () => {
    expect(experimentOrder(['exp-b', 'exp-a'], EVEN)).toEqual(['exp-a', 'exp-b'])
    expect(experimentOrder(['exp-b', 'exp-a'], ODD)).toEqual(['exp-b', 'exp-a'])
    expect(experimentOrder(['exp-a', 'exp-b'], ODD)).toEqual(experimentOrder(['exp-b', 'exp-a'], ODD))
  })

  it('is recorded with the first visit', async () => {
    const { app, store } = setup()
    await app.inject({ method: 'POST', url: '/api/visit', headers: { 'x-lab-player': ODD } })
    expect(store.live.events()[0]).toMatchObject({ type: 'first-visit', data: { order: ['exp-b', 'exp-a'] } })
  })
})

describe('home screen', () => {
  it('lists one action per thing to do today, in the player order, with states', async () => {
    const { home, store } = setup()
    let h = await home(EVEN)
    expect(h).toMatchObject({ day: 1, phase: 'open', order: ['exp-a', 'exp-b'] })
    expect(h.actions.map((a) => [a.kind, a.exp, a.label, a.stateLabel])).toEqual([
      ['play', 'exp-a', 'Play A', 'A new'],
      ['play', 'exp-b', 'Play B', 'B new'],
    ])
    store.live.saveAttempt({ player: EVEN, exp: 'exp-b', day: 1, status: 'started', state: {}, result: null, startedAt: '', finishedAt: null, updatedAt: '' })
    store.live.saveAttempt({ player: EVEN, exp: 'exp-a', day: 1, status: 'finished', state: {}, result: {}, startedAt: '', finishedAt: '', updatedAt: '' })
    h = await home(EVEN)
    expect(h.actions.map((a) => a.state)).toEqual(['finished', 'started'])
    expect((await home(ODD)).actions.map((a) => a.exp)).toEqual(['exp-b', 'exp-a'])
  })

  it('adds the results of yesterday from day 2, for next-day experiments only, with their own state', async () => {
    const { home, setNow, store } = setup()
    setNow('2026-12-13T09:00:00Z')
    let h = await home(EVEN)
    expect(h.actions.map((a) => [a.kind, a.exp])).toEqual([
      ['play', 'exp-a'],
      ['play', 'exp-b'],
      ['results', 'exp-a'],
    ])
    expect(h.actions[2]).toMatchObject({ label: "Yesterday's A", state: 'unopened', resultsDay: 1 })
    store.live.append({ t: '', id: EVEN, exp: 'exp-a', day: 2, type: 'opened', data: { action: 'results' } })
    h = await home(EVEN)
    expect(h.actions[2]).toMatchObject({ state: 'opened', stateLabel: 'Opened' })
  })

  it('shows nothing to do before the test and only the last results after it', async () => {
    const { home, setNow } = setup()
    setNow('2026-12-11T09:00:00Z')
    expect(await home(EVEN)).toMatchObject({ phase: 'soon', actions: [] })
    setNow('2026-12-20T09:00:00Z')
    const h = await home(EVEN)
    expect(h.phase).toBe('over')
    expect(h.actions).toEqual([expect.objectContaining({ kind: 'results', exp: 'exp-a', label: 'Last A', resultsDay: 3 })])
  })
})
