import { describe, expect, it } from 'vitest'
import { act, ActionError, type JudgeContext, type JudgeState, practiceDone, shareLine, start, view } from './logic.server.ts'
import { DAYS, PRACTICE } from './puzzles.server.ts'
import { ruleWords } from './rules.ts'

function harness(day = 2, startMs = Date.parse('2026-12-13T09:00:00Z')) {
  let t = startMs
  const events: Array<{ type: string; data?: Record<string, unknown> }> = []
  const ctx = (): JudgeContext => ({ day, now: new Date(t), log: (type, data) => events.push({ type, data }) })
  return {
    events,
    ctx,
    tick(ms: number) {
      t += ms
    },
  }
}

function playRun(h: ReturnType<typeof harness>, state: JudgeState, cards: string[], answers: boolean[], theory: string | null = 'my guess') {
  for (const card of cards) {
    h.tick(1000)
    state = act(h.ctx(), state, { type: 'ask', card }).state
  }
  h.tick(500)
  state = act(h.ctx(), state, { type: 'call' }).state
  state = act(h.ctx(), state, { type: 'theory', text: theory }).state
  return act(h.ctx(), state, { type: 'predict', answers })
}

describe("The Judge's Rule logic", () => {
  it('starts with the practice before a first puzzle, then the day puzzle', () => {
    const h = harness()
    let s = start(h.ctx(), [])
    expect(s.stage).toBe('practice')
    const practiceAnswers = PRACTICE.finals.map(([, yes]) => yes)
    const r = playRun(h, s, ['A', 'B'], practiceAnswers)
    expect(r.result).toBeUndefined() // the practice never finishes the attempt
    s = r.state
    expect(s.practice?.solved).toBe(true)
    s = act(h.ctx(), s, { type: 'continue' }).state
    expect(s.stage).toBe('puzzle')
    const answers = DAYS[2]!.finals.map(([, yes]) => yes)
    const done = playRun(h, s, ['B', 'L'], answers)
    expect(done.result).toMatchObject({ solved: true, cards: 2 })
    expect(h.events.map((e) => e.type)).toEqual([
      'practice-started',
      'card-asked',
      'card-asked',
      'call-pressed',
      'theory',
      'predictions',
      'practice-finished',
      'puzzle-started',
      'card-asked',
      'card-asked',
      'call-pressed',
      'theory',
      'predictions',
      'puzzle-finished',
    ])
  })

  it('skips the practice once it has been done on an earlier day', () => {
    const h = harness(3)
    const earlier: JudgeState = { stage: 'puzzle', practice: { phase: 'done' } as never, puzzle: null, reason: null }
    expect(practiceDone([{ state: earlier }])).toBe(true)
    expect(start(h.ctx(), [{ state: earlier }]).stage).toBe('puzzle')
    expect(practiceDone([{ state: { stage: 'practice', practice: { phase: 'investigate' } } }])).toBe(false)
  })

  it('logs each card with its order, verdict and the time since the previous action', () => {
    const h = harness(1)
    let s = act(h.ctx(), start(h.ctx(), [{ state: { practice: { phase: 'done' } } }]), { type: 'call' }).state
    expect(s.puzzle?.phase).toBe('theory') // calling at once is allowed
    const h2 = harness(1)
    s = start(h2.ctx(), [{ state: { practice: { phase: 'done' } } }])
    h2.tick(4000)
    s = act(h2.ctx(), s, { type: 'ask', card: 'K' }).state
    h2.tick(2500)
    s = act(h2.ctx(), s, { type: 'ask', card: 'F' }).state
    const asked = h2.events.filter((e) => e.type === 'card-asked').map((e) => e.data)
    expect(asked).toEqual([
      { practice: false, order: 1, card: 'K', yes: true, msSincePrevious: 4000 },
      { practice: false, order: 2, card: 'F', yes: false, msSincePrevious: 2500 },
    ])
  })

  it('ends a wrong call without a retry', () => {
    const h = harness(1)
    const s = start(h.ctx(), [{ state: { practice: { phase: 'done' } } }])
    const r = playRun(h, s, [], [true, true, true], null)
    expect(r.result).toMatchObject({ solved: false, cards: 0 })
    expect(() => act(h.ctx(), r.state, { type: 'ask', card: 'B' })).toThrowError(ActionError)
    expect(() => act(h.ctx(), r.state, { type: 'predict', answers: [false, true, false] })).toThrowError(ActionError)
  })

  it('rejects cards that are not on the table and repeated cards', () => {
    const h = harness(1)
    let s = start(h.ctx(), [{ state: { practice: { phase: 'done' } } }])
    expect(() => act(h.ctx(), s, { type: 'ask', card: 'A' })).toThrowError(ActionError) // a start card
    expect(() => act(h.ctx(), s, { type: 'ask', card: 'H' })).toThrowError(ActionError) // a final card
    s = act(h.ctx(), s, { type: 'ask', card: 'B' }).state
    expect(() => act(h.ctx(), s, { type: 'ask', card: 'B' })).toThrowError(ActionError)
    expect(() => act(h.ctx(), s, { type: 'nonsense' })).toThrowError(ActionError)
  })

  it('takes one reason after the result, and clips the theory', () => {
    const h = harness(1)
    const s = start(h.ctx(), [{ state: { practice: { phase: 'done' } } }])
    expect(() => act(h.ctx(), s, { type: 'reason', reason: 'sure' })).toThrowError(ActionError)
    const r = playRun(h, s, ['B'], [false, true, false], `  two   dots ${'x'.repeat(400)}`)
    expect(r.state.puzzle?.theory?.startsWith('two dots')).toBe(true)
    expect(r.state.puzzle?.theory?.length).toBe(300)
    const withReason = act(h.ctx(), r.state, { type: 'reason', reason: 'two-theories' }).state
    expect(withReason.reason).toBe('two-theories')
    expect(() => act(h.ctx(), withReason, { type: 'reason', reason: 'sure' })).toThrowError(ActionError)
    expect(() => act(h.ctx(), r.state, { type: 'reason', reason: 'because' })).toThrowError(ActionError)
  })

  it('never shows the final cards, verdicts or rule before their time', () => {
    const h = harness(2)
    let s = start(h.ctx(), [{ state: { practice: { phase: 'done' } } }])
    let v = view(s, 2).puzzle!
    expect([v.finals, v.verdicts, v.rule, v.solved]).toEqual([null, null, null, null])
    expect(v.table.map((c) => c.id)).toEqual(DAYS[2]!.investigation)
    s = act(h.ctx(), s, { type: 'call' }).state
    expect(view(s, 2).puzzle!.finals).toBeNull()
    s = act(h.ctx(), s, { type: 'theory', text: null }).state
    v = view(s, 2).puzzle!
    expect(v.finals?.map((c) => c.id)).toEqual(['H', 'G', 'J'])
    expect([v.verdicts, v.rule]).toEqual([null, null])
    expect(view(s, 2).share).toBeNull()
    s = act(h.ctx(), s, { type: 'predict', answers: [false, true, false] }).state
    v = view(s, 2).puzzle!
    expect(v.verdicts).toEqual([false, true, false])
    expect(v.rule).toBe('striped squares')
    expect(view(s, 2).share).toBe("The Judge's Rule, day 2: called it after 0 cards.")
  })
})

describe('the share line', () => {
  it('reads like the brief', () => {
    expect(shareLine(2, true, 2)).toBe("The Judge's Rule, day 2: called it after 2 cards.")
    expect(shareLine(1, true, 1)).toBe("The Judge's Rule, day 1: called it after 1 card.")
    expect(shareLine(3, false, 4)).toBe("The Judge's Rule, day 3: wrong call after 4 cards.")
  })

  it('never reveals the answer: no rule word, no verdict, no card property', () => {
    const forbidden = /triangle|square|striped|plain|dot|yes|no\b|exactly|least/i
    for (const day of [1, 2, 3]) {
      expect(ruleWords(DAYS[day]!.rule)).toMatch(forbidden) // the check would catch the rule
      for (const solved of [true, false]) for (let n = 0; n <= 7; n++) expect(shareLine(day, solved, n)).not.toMatch(forbidden)
    }
  })
})
