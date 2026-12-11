import { afterEach, describe, expect, it } from 'vitest'
import { definitionProblems } from '../shared/contract.ts'
import { fakeExperiment } from './fixtures/fake.ts'
import { testLab } from './testing.ts'

const labs: Array<ReturnType<typeof testLab>> = []
const lab = (...args: Parameters<typeof testLab>) => {
  const l = testLab(...args)
  labs.push(l)
  return l
}
afterEach(() => {
  for (const l of labs.splice(0)) l.cleanup()
})

describe('the shell routes for any experiment', () => {
  it('opens one attempt per player per day, logs opened and attempt-started, and finishes once', async () => {
    const l = lab([fakeExperiment('exp-a')])
    const p = l.player('a')
    const open = await p.open('exp-a')
    expect(open.body).toEqual({ day: 1, view: { day: 1, options: ['x', 'y'], pick: null, finished: false } })
    await p.open('exp-a')
    expect((await p.act('exp-a', { pick: 'z' })).status).toBe(400)
    const done = await p.act('exp-a', { pick: 'y' })
    expect(done.body.view).toMatchObject({ pick: 'y', finished: true })
    expect((await p.act('exp-a', { pick: 'x' })).body.error).toBe('Already picked.')
    expect(l.store.live.events().map((e) => e.type)).toEqual(['opened', 'attempt-started', 'fake-started', 'opened', 'fake-picked', 'attempt-finished'])
    expect(l.store.live.events().at(-1)?.data).toEqual({ result: { pick: 'y' } })
  })

  it('gives server logic the content of the day and the player earlier attempts', async () => {
    const l = lab([fakeExperiment('exp-a')])
    const p = l.player('a')
    await p.open('exp-a')
    l.setNow('2026-12-13T09:00:00Z')
    await p.open('exp-a')
    const started = l.store.live.events().filter((e) => e.type === 'fake-started')
    expect(started.map((e) => [e.day, e.data?.previous])).toEqual([
      [1, 0],
      [2, 1],
    ])
  })

  it('does not open before or after the test, and refuses actions without an attempt', async () => {
    const l = lab([fakeExperiment('exp-a')], { now: '2026-12-11T09:00:00Z' })
    const p = l.player('a')
    expect((await p.open('exp-a')).body).toEqual({ day: 0, view: null })
    expect((await p.act('exp-a', { pick: 'x' })).status).toBe(409)
    l.setNow('2026-12-20T09:00:00Z')
    expect((await p.open('exp-a')).body.view).toBeNull()
    expect((await p.open('nothing')).status).toBe(404)
  })

  it('keeps next-day results hidden until the day after, and keeps the last ones after the test', async () => {
    const l = lab([fakeExperiment('exp-b', 'next-day'), fakeExperiment('exp-a')])
    const [a, b] = [l.player('a'), l.player('b')]
    for (const [p, pick] of [[a, 'x'], [b, 'y']] as const) {
      await p.open('exp-b')
      await p.act('exp-b', { pick })
    }
    expect((await a.results('exp-b')).status).toBe(404)
    expect((await a.results('exp-a')).status).toBe(404) // an immediate experiment has no results page
    l.setNow('2026-12-13T09:00:00Z')
    expect((await l.player('c').results('exp-b')).body).toEqual({ day: 1, view: { day: 1, picks: ['x', 'y'], mine: null } })
    expect((await a.results('exp-b')).body.view).toMatchObject({ mine: { pick: 'x' } })
    l.setNow('2026-12-30T09:00:00Z')
    expect((await a.results('exp-b')).body.day).toBe(3)
  })

  it('accepts declared client events only', async () => {
    const l = lab([fakeExperiment('exp-a')])
    const p = l.player('a')
    expect((await p.event('exp-a', 'fake-seen')).status).toBe(200)
    expect((await p.event('exp-a', 'share-copied', { line: 'x' })).status).toBe(200)
    expect((await p.event('exp-a', 'fake-picked')).status).toBe(400) // a server event
    expect((await p.event('exp-a', 'made-up')).status).toBe(400)
    expect((await p.event('nothing', 'fake-seen')).status).toBe(400)
  })

  it('puts every experiment on the home screen and in the statistics', async () => {
    const l = lab([fakeExperiment('exp-b', 'next-day'), fakeExperiment('exp-a')])
    l.setNow('2026-12-13T09:00:00Z')
    const home = (await l.player('a').home()).body
    expect(home.actions.map((a) => `${a.kind}:${a.exp}`)).toEqual(['play:exp-a', 'play:exp-b', 'results:exp-b'])
    const stats = (await l.stats()).body as { sections: Array<{ id: string; blocks: Array<{ kind: string; caption?: string }> }> }
    expect(stats.sections.map((s) => s.id)).toEqual(['shell', 'exp-b', 'exp-a'])
    expect(stats.sections[1]?.blocks.at(-1)?.caption).toBe('Events this experiment logs')
  })
})

describe('definition checks', () => {
  it('accept a complete definition', () => {
    expect(definitionProblems(fakeExperiment('exp-a'), 'exp-a', 3)).toEqual([])
    expect(definitionProblems(fakeExperiment('exp-b', 'next-day'), 'exp-b', 3)).toEqual([])
  })

  it('say what is missing', () => {
    const x = fakeExperiment('exp-a')
    expect(definitionProblems(x, 'other', 3)).toEqual(['experiments/other: id "exp-a" must equal the folder name'])
    expect(definitionProblems(x, 'exp-a', 4)).toEqual(['experiments/exp-a: no content for day 4 (LAB_DAYS is 4)'])
    expect(definitionProblems({ ...x, verdict: 'next-day' }, 'exp-a', 3)).toEqual([
      'experiments/exp-a: a next-day experiment needs labels.results and labels.lastResults',
      'experiments/exp-a: a next-day experiment needs server.results',
    ])
    expect(definitionProblems(undefined, 'exp-a', 3)).toEqual(['experiments/exp-a/index.ts must default-export defineExperiment({...})'])
    // In the browser the server parts are null and not checked.
    expect(definitionProblems({ ...x, server: null as never, stats: null as never, days: null as never }, 'exp-a', null)).toEqual([])
  })
})
