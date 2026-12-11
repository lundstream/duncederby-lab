import { afterEach, describe, expect, it } from 'vitest'
import { definitionProblems } from '../../src/shared/contract.ts'
import { testLab } from '../../src/server/testing.ts'
import judge from './index.ts'
import type { JudgeView } from './view.ts'

const labs: Array<ReturnType<typeof testLab>> = []
afterEach(() => {
  for (const l of labs.splice(0)) l.cleanup()
})
const lab = () => {
  const l = testLab([judge])
  labs.push(l)
  return l
}

describe("The Judge's Rule through the shell", () => {
  it('is a complete definition', () => {
    expect(definitionProblems(judge, 'judge-rule', 3)).toEqual([])
  })

  it('plays the practice, then the day puzzle, and keeps the result on revisits', async () => {
    const l = lab()
    const p = l.player('c')
    const act = (input: unknown) => p.act<JudgeView>('judge-rule', input)
    expect((await p.open<JudgeView>('judge-rule')).body.view.stage).toBe('practice')
    await act({ type: 'ask', card: 'A' })
    await act({ type: 'call' })
    await act({ type: 'theory', text: null })
    await act({ type: 'predict', answers: [true, true, false] })
    expect((await act({ type: 'continue' })).body.view.stage).toBe('puzzle')
    await act({ type: 'ask', card: 'K' })
    await act({ type: 'call' })
    await act({ type: 'theory', text: 'two dots' })
    const locked = await act({ type: 'predict', answers: [false, true, false] })
    // Locked and finished, but nothing revealed before the reason question, also after a reload.
    expect(locked.body.view.puzzle).toMatchObject({ phase: 'reason', verdicts: null, rule: null, solved: null, correct: null, consistent: null })
    expect(locked.body.view.share).toBeNull()
    expect(l.store.live.attempt(p.id, 'judge-rule', 1)).toMatchObject({ status: 'finished', result: { solved: true, correct: 3, cards: 1, consistent: 4 } })
    expect((await p.open<JudgeView>('judge-rule')).body.view.puzzle?.phase).toBe('reason')
    const done = await act({ type: 'reason', reason: 'sure' })
    expect(done.body.view.puzzle).toMatchObject({ phase: 'done', solved: true, correct: 3, consistent: 4, usefulAvailable: true, useful: null })
    expect(done.body.view.share).toBe("The Judge's Rule, day 1: 3 of 3 after 1 card.")
    const useful = await act({ type: 'useful-card' })
    expect(useful.body.view.puzzle?.useful?.card.id).toBeTruthy()
    expect((await p.open<JudgeView>('judge-rule')).body.view.puzzle).toMatchObject({ phase: 'done', useful: { card: { id: useful.body.view.puzzle?.useful?.card.id } } })
    const types = l.store.live.events().map((e) => e.type)
    expect(types.filter((t) => t === 'attempt-started')).toHaveLength(1)
    expect(types.filter((t) => t === 'attempt-finished')).toHaveLength(1)
    // Every event the experiment logged is declared in its entry point.
    for (const e of l.store.live.events().filter((x) => x.exp === 'judge-rule')) {
      if (!['opened', 'attempt-started', 'attempt-finished'].includes(e.type)) expect(Object.keys(judge.events)).toContain(e.type)
    }
  })

  it('goes straight to the puzzle on the next day, and refuses bad actions', async () => {
    const l = lab()
    const p = l.player('d')
    await p.open('judge-rule')
    await p.act('judge-rule', { type: 'call' })
    await p.act('judge-rule', { type: 'theory', text: null })
    await p.act('judge-rule', { type: 'predict', answers: [true, true, true] })
    l.setNow('2026-12-13T09:00:00Z')
    expect((await p.act('judge-rule', { type: 'call' })).status).toBe(409)
    expect((await p.open<JudgeView>('judge-rule')).body.view.stage).toBe('puzzle')
    expect((await p.act('judge-rule', { type: 'ask', card: 'Z' })).status).toBe(400)
  })
})
