import { afterEach, describe, expect, it } from 'vitest'
import { colorsUsed, gridToRows } from '../../src/profile/grid.ts'
import { definitionProblems, PlayerError } from '../../src/shared/contract.ts'
import { testLab } from '../../src/server/testing.ts'
import vote from './index.ts'
import { act, start, tally, view } from './logic.server.ts'
import { PICTURE_DAYS } from './pictures.ts'
import type { TallyView, VoteView } from './view.ts'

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
  const ctx = (day: number) => ({ day, content: PICTURE_DAYS[day]!, log: () => {} })

  it('accepts one vote for a picture of the day, final once cast', () => {
    const log: string[] = []
    const r = act({ ...ctx(1), log: (t: string) => log.push(t) }, start(), { type: 'vote', picture: 'mug' })
    expect(r).toEqual({ state: { pick: 'mug' }, finish: true })
    expect(log).toEqual(['vote-cast'])
    expect(() => act(ctx(1), r.state, { type: 'vote', picture: 'lamp' })).toThrowError(PlayerError)
    expect(() => act(ctx(1), start(), { type: 'vote', picture: 'cat' })).toThrowError(PlayerError) // a day 3 picture
    expect(view(ctx(1), r.state)).toMatchObject({ day: 1, pick: 'mug' })
    expect(view(ctx(2), start()).pictures.map((p) => p.id)).toContain('kettle')
  })
})

describe('tally', () => {
  const t = (day: number, votes: Array<[string, string]>, player: string) =>
    tally({ day, content: PICTURE_DAYS[day]!, player, attempts: votes.map(([p, picture]) => ({ player: p, state: { pick: picture }, result: { picture } })) })

  it('counts votes, marks the winner and the player own pick', () => {
    const r = t(1, [['a', 'mug'], ['b', 'mug'], ['c', 'lamp']], 'c')
    expect([r.total, r.winners, r.own]).toEqual([3, ['mug'], 'lamp'])
    expect(r.pictures.find((p) => p.id === 'mug')?.votes).toBe(2)
    expect(r.pictures).toHaveLength(9)
  })

  it('lets ties share the win', () => {
    expect(t(1, [['a', 'mug'], ['b', 'lamp']], 'b').winners.sort()).toEqual(['lamp', 'mug'])
  })

  it('works for a player who did not vote and for a day nobody voted', () => {
    expect(t(2, [['a', 'pan']], 'z').own).toBeNull()
    expect(t(3, [], 'z')).toMatchObject({ total: 0, winners: [], own: null })
  })
})

describe('through the shell: hidden collection, next-day tally', () => {
  const labs: Array<ReturnType<typeof testLab>> = []
  afterEach(() => {
    for (const l of labs.splice(0)) l.cleanup()
  })
  const lab = () => {
    const l = testLab([vote])
    labs.push(l)
    return l
  }

  it('is a complete definition', () => {
    expect(definitionProblems(vote, 'think-alike', 3)).toEqual([])
  })

  it('hides the votes on the day and shows the tally the next day, also to non-voters', async () => {
    const l = lab()
    const [a, b, c] = [l.player('a'), l.player('b'), l.player('c')]
    for (const [p, pic] of [[a, 'mug'], [b, 'mug'], [c, 'lamp']] as const) {
      await p.open('think-alike')
      const r = await p.act<VoteView>('think-alike', { type: 'vote', picture: pic })
      expect(r.body.view.pick).toBe(pic)
      expect(JSON.stringify(r.body)).not.toMatch(/votes|total|winners/)
    }
    expect((await a.act('think-alike', { type: 'vote', picture: 'lamp' })).body.error).toBe('Your vote is final.')
    expect((await a.results('think-alike')).status).toBe(404) // no tally on day 1
    l.setNow('2026-12-13T09:00:00Z')
    expect((await l.player('d').results<TallyView>('think-alike')).body.view).toMatchObject({ day: 1, total: 3, winners: ['mug'], own: null })
    expect((await c.results<TallyView>('think-alike')).body.view.own).toBe('lamp')
    await b.open('think-alike')
    await b.act('think-alike', { type: 'vote', picture: 'pan' })
    expect((await b.results<TallyView>('think-alike')).body.view.day).toBe(1) // day 2 stays hidden on day 2
  })

  it('keeps the last tally after the test', async () => {
    const l = lab()
    l.setNow('2026-12-14T09:00:00Z') // day 3
    await l.player('a').open('think-alike')
    await l.player('a').act('think-alike', { type: 'vote', picture: 'owl' })
    l.setNow('2026-12-20T09:00:00Z')
    expect((await l.player('b').results<TallyView>('think-alike')).body.view).toMatchObject({ day: 3, winners: ['owl'] })
  })
})
