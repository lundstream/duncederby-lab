import { describe, expect, it } from 'vitest'
import { PlayerError, type PastAttempt } from '../../src/shared/contract.ts'
import { consistentCounts, consistentRules } from './analysis.server.ts'
import { act, type JudgeContext, type JudgeState, practiceDone, result, start, view } from './logic.server.ts'
import { DAYS, PRACTICE } from './puzzles.server.ts'
import { ruleWords } from './rules.ts'
import { resultText, shareLine, usefulSentence, usefulTitle } from './text.ts'

const DONE_BEFORE: PastAttempt[] = [{ day: 0, status: 'finished', state: { practice: { phase: 'done' }, puzzle: { phase: 'done' } }, result: null }]
const PRACTICE_ONLY_BEFORE: PastAttempt[] = [{ day: 0, status: 'started', state: { practice: { phase: 'done' }, puzzle: null }, result: null }]
const yn = (answers: string) => answers.split(' ').map((a) => a === 'yes')

function harness(day = 2, previous: PastAttempt[] = [], startMs = Date.parse('2026-12-13T09:00:00Z')) {
  let t = startMs
  const events: Array<{ type: string; data?: Record<string, unknown> }> = []
  const ctx = (): JudgeContext => ({
    day,
    now: new Date(t),
    player: 'p'.repeat(32),
    content: DAYS[day]!,
    previous,
    log: (type, data) => events.push({ type, data }),
  })
  return {
    events,
    ctx,
    tick(ms: number) {
      t += ms
    },
    of(type: string) {
      return events.filter((e) => e.type === type).map((e) => e.data)
    },
  }
}

/** Asks the cards, calls, gives the theory and locks the predictions. */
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

/** A scored puzzle to the result: play, then answer the reason question (or skip it). */
function playToResult(h: ReturnType<typeof harness>, cards: string[], answers: boolean[], theory: string | null = 'my guess', reason: string | null = 'sure') {
  const locked = playRun(h, start(h.ctx()), cards, answers, theory)
  const s = act(h.ctx(), locked.state, reason ? { type: 'reason', reason } : { type: 'see-result' }).state
  return { locked, state: s, view: view(h.ctx(), s) }
}

describe("The Judge's Rule logic", () => {
  it('starts with the practice before a first puzzle, then the day puzzle, and logs the practice funnel', () => {
    const h = harness()
    let s = start(h.ctx())
    expect(s.stage).toBe('practice')
    const r = playRun(h, s, ['A', 'B'], PRACTICE.finals.map(([, yes]) => yes))
    expect(r.finish).toBe(false) // the practice never finishes the attempt
    s = r.state
    expect(s.practice?.solved).toBe(true)
    expect(s.practice?.phase).toBe('done') // no reason question in the practice
    expect(() => act(h.ctx(), s, { type: 'reason', reason: 'sure' })).toThrowError(PlayerError)
    s = act(h.ctx(), s, { type: 'continue' }).state
    expect(s.stage).toBe('puzzle')
    const locked = playRun(h, s, ['B', 'L'], DAYS[2]!.finals.map(([, yes]) => yes))
    expect(locked.finish).toBe(true) // the attempt is finished when the predictions are locked
    expect(result(locked.state, DAYS[2]!)).toMatchObject({ solved: true, correct: 3, cards: 2 })
    act(h.ctx(), locked.state, { type: 'reason', reason: 'sure' })
    expect(h.events.map((e) => e.type)).toEqual([
      'practice-started',
      'card-asked',
      'card-asked',
      'call-pressed',
      'theory',
      'predictions',
      'practice-finished',
      'puzzle-started',
      'first-puzzle-started',
      'card-asked',
      'card-asked',
      'call-pressed',
      'theory',
      'predictions',
      'puzzle-finished',
      'reason',
    ])
  })

  it('logs first-puzzle-started only for the first scored puzzle', () => {
    const later = harness(3, DONE_BEFORE)
    start(later.ctx())
    expect(later.events.map((e) => e.type)).toEqual(['puzzle-started'])
    // The practice was finished on an earlier day, but the player never went on to the puzzle.
    const back = harness(2, PRACTICE_ONLY_BEFORE)
    expect(start(back.ctx()).stage).toBe('puzzle')
    expect(back.events.map((e) => e.type)).toEqual(['puzzle-started', 'first-puzzle-started'])
  })

  it('skips the practice once it has been done on an earlier day', () => {
    expect(practiceDone(DONE_BEFORE)).toBe(true)
    expect(start(harness(3, DONE_BEFORE).ctx()).stage).toBe('puzzle')
    expect(practiceDone([{ state: { stage: 'practice', practice: { phase: 'investigate' } } }])).toBe(false)
  })

  it('logs each card with its order, verdict and the time since the previous action', () => {
    const h0 = harness(1, DONE_BEFORE)
    const called = act(h0.ctx(), start(h0.ctx()), { type: 'call' }).state
    expect(called.puzzle?.phase).toBe('theory') // calling at once is allowed
    const h = harness(1, DONE_BEFORE)
    let s = start(h.ctx())
    h.tick(4000)
    s = act(h.ctx(), s, { type: 'ask', card: 'K' }).state
    h.tick(2500)
    s = act(h.ctx(), s, { type: 'ask', card: 'F' }).state
    expect(h.of('card-asked')).toEqual([
      { practice: false, order: 1, card: 'K', yes: true, msSincePrevious: 4000 },
      { practice: false, order: 2, card: 'F', yes: false, msSincePrevious: 2500 },
    ])
  })

  it('logs the consistent rules and the shortest proof at every call, the practice included', () => {
    const h = harness(1)
    playRun(h, start(h.ctx()), ['A', 'G', 'C'], yn('no yes no'))
    const d = harness(1, DONE_BEFORE)
    playRun(d, start(d.ctx()), ['K', 'L', 'E'], yn('no yes no'))
    const three = harness(3, DONE_BEFORE)
    playRun(three, start(three.ctx()), [], yn('yes no yes'))
    expect([...h.of('call-pressed'), ...d.of('call-pressed'), ...three.of('call-pressed')].map((x) => [x?.practice, x?.cards, x?.consistent, x?.shortestProof])).toEqual([
      [true, 3, 2, 1],
      [false, 3, 2, 3],
      [false, 0, 9, 2],
    ])
  })

  it('ends a wrong call without a retry', () => {
    const h = harness(1, DONE_BEFORE)
    const { state } = playToResult(h, [], [true, true, true], null)
    expect(result(state, DAYS[1]!)).toMatchObject({ solved: false, correct: 1, cards: 0 })
    expect(() => act(h.ctx(), state, { type: 'ask', card: 'B' })).toThrowError(PlayerError)
    expect(() => act(h.ctx(), state, { type: 'predict', answers: [false, true, false] })).toThrowError(PlayerError)
  })

  it('rejects cards that are not on the table and repeated cards', () => {
    const h = harness(1, DONE_BEFORE)
    let s = start(h.ctx())
    expect(() => act(h.ctx(), s, { type: 'ask', card: 'A' })).toThrowError(PlayerError) // a start card
    expect(() => act(h.ctx(), s, { type: 'ask', card: 'H' })).toThrowError(PlayerError) // a final card
    s = act(h.ctx(), s, { type: 'ask', card: 'B' }).state
    expect(() => act(h.ctx(), s, { type: 'ask', card: 'B' })).toThrowError(PlayerError)
    expect(() => act(h.ctx(), s, { type: 'nonsense' })).toThrowError(PlayerError)
  })

  it('clips the theory to 300 characters', () => {
    const h = harness(1, DONE_BEFORE)
    const r = playRun(h, start(h.ctx()), ['B'], [false, true, false], `  two   dots ${'x'.repeat(400)}`)
    expect(r.state.puzzle?.theory?.startsWith('two dots')).toBe(true)
    expect(r.state.puzzle?.theory?.length).toBe(300)
  })
})

describe('the reason question, before anything is revealed', () => {
  /** Everything derived from the answers or the rule. */
  const revealed = (v: ReturnType<typeof view>) => {
    const p = v.puzzle!
    return { verdicts: p.verdicts, rule: p.rule, solved: p.solved, correct: p.correct, consistent: p.consistent, useful: p.useful, usefulAvailable: p.usefulAvailable, share: v.share }
  }
  const NOTHING = { verdicts: null, rule: null, solved: null, correct: null, consistent: null, useful: null, usefulAvailable: false, share: null }

  it('comes after the locked predictions, and the browser gets nothing derived from them until it is answered', () => {
    const h = harness(2, DONE_BEFORE)
    let s = start(h.ctx())
    expect(revealed(view(h.ctx(), s))).toEqual(NOTHING)
    expect(view(h.ctx(), s).puzzle!.table.map((c) => c.id)).toEqual(DAYS[2]!.investigation)
    s = act(h.ctx(), s, { type: 'ask', card: 'L' }).state
    s = act(h.ctx(), s, { type: 'call' }).state
    expect(view(h.ctx(), s).puzzle!.finals).toBeNull()
    expect(revealed(view(h.ctx(), s))).toEqual(NOTHING)
    s = act(h.ctx(), s, { type: 'theory', text: null }).state
    expect(view(h.ctx(), s).puzzle!.finals?.map((c) => c.id)).toEqual(['G', 'H', 'J'])
    expect(revealed(view(h.ctx(), s))).toEqual(NOTHING)
    const locked = act(h.ctx(), s, { type: 'predict', answers: [true, false, true] })
    expect(locked.finish).toBe(true)
    s = locked.state
    const atQuestion = view(h.ctx(), s)
    expect(atQuestion.puzzle!.phase).toBe('reason')
    expect(atQuestion.puzzle!.predictions).toEqual([true, false, true]) // the player's own answers only
    expect(revealed(atQuestion)).toEqual(NOTHING)
    expect(JSON.stringify(atQuestion)).not.toMatch(/striped squares|shortestProof/)
    // The predictions are locked: no second set, no going back.
    expect(() => act(h.ctx(), s, { type: 'predict', answers: [true, false, false] })).toThrowError(PlayerError)
    expect(() => act(h.ctx(), s, { type: 'useful-card' })).toThrowError(PlayerError)
    s = act(h.ctx(), s, { type: 'reason', reason: 'two-theories' }).state
    const v = view(h.ctx(), s)
    expect(v.puzzle!.verdicts).toEqual([true, false, false])
    expect(v.puzzle!.rule).toBe('striped squares')
    expect(v.share).toBe("The Judge's Rule, day 2: 2 of 3 after 1 card.")
    expect(() => act(h.ctx(), s, { type: 'reason', reason: 'sure' })).toThrowError(PlayerError)
    expect(() => act(h.ctx(), s, { type: 'see-result' })).toThrowError(PlayerError)
  })

  it('logs answers and skips ("See result") as different events, with the rules still fitting', () => {
    const a = harness(1, DONE_BEFORE)
    playToResult(a, ['K', 'L', 'E'], yn('no yes no'), null, 'guessed')
    expect([a.of('reason'), a.of('reason-skipped')]).toEqual([[{ reason: 'guessed', consistent: 2 }], []])
    const b = harness(1, DONE_BEFORE)
    const skipped = playToResult(b, ['K', 'L', 'B'], yn('no yes no'), null, null)
    expect([b.of('reason'), b.of('reason-skipped')]).toEqual([[], [{ consistent: 1 }]])
    expect(skipped.state.reason).toBe('skipped')
    expect(skipped.view.puzzle!.phase).toBe('done')
    expect(() => act(b.ctx(), skipped.locked.state, { type: 'reason', reason: 'because' })).toThrowError(PlayerError)
  })
})

describe('the result of a scored puzzle', () => {
  it('day 1, asked K, L, E, predictions H no, I yes, C no: 8, 4, 2, 2 rules; two still fit', () => {
    expect(consistentCounts(DAYS[1]!, ['K', 'L', 'E'])).toEqual([8, 4, 2, 2])
    const asked = ['K', 'L', 'E'].map((card) => ({ card, yes: card !== 'E' }))
    expect(consistentRules(DAYS[1]!, asked).map(ruleWords)).toEqual(['exactly two dots', 'at least two dots'])
    const h = harness(1, DONE_BEFORE)
    const { view: v } = playToResult(h, ['K', 'L', 'E'], yn('no yes no'), null)
    expect(resultText(v.puzzle!)).toEqual({
      headline: '3 of 3 correct.',
      misses: [],
      theory: null,
      rule: 'The rule: exactly two dots.',
      called: 'You called after 3 cards.',
      fit: '2 rules still fit.',
      judge: 'The Judge lets that one stand.',
    })
    expect(v.share).toBe("The Judge's Rule, day 1: 3 of 3 after 3 cards.")
  })

  it('day 1, asked K, L, B: only one rule still fits, and the Judge raises an eyebrow', () => {
    const h = harness(1, DONE_BEFORE)
    const { view: v } = playToResult(h, ['K', 'L', 'B'], yn('no yes no'), 'two dots, nothing else')
    const t = resultText(v.puzzle!)!
    expect([t.theory, t.rule, t.called, t.fit, t.judge]).toEqual([
      'You said: two dots, nothing else',
      'The rule: exactly two dots.',
      'You called after 3 cards.',
      'Only one rule still fit.',
      'The Judge raises an eyebrow.',
    ])
    expect(v.puzzle!.usefulAvailable).toBe(false) // nothing left to show
  })

  it('names each miss, and a wrong call is not impressive', () => {
    const h = harness(3, DONE_BEFORE)
    const { view: v } = playToResult(h, ['A'], yn('no no yes'), '<b>triangles</b> & such')
    const t = resultText(v.puzzle!)!
    expect(t.headline).toBe('2 of 3 correct.')
    expect(t.misses).toEqual(['You said NO to the plain triangle with one dot. The Judge said YES.'])
    expect(t.theory).toBe('You said: <b>triangles</b> & such') // shown as text by the screen, never as HTML
    expect(t.called).toBe('You called after 1 card.')
    expect(t.judge).toBe('The Judge is not impressed.')
    expect(v.share).toBe("The Judge's Rule, day 3: 2 of 3 after 1 card.")
  })
})

describe('"Show a useful card"', () => {
  it('day 1, asked K, L, E, predictions H no, I yes, C no: card B, NO, would have settled it', () => {
    const h = harness(1, DONE_BEFORE)
    const { state, view: before } = playToResult(h, ['K', 'L', 'E'], yn('no yes no'))
    expect(before.puzzle!.usefulAvailable).toBe(true)
    expect(before.puzzle!.useful).toBeNull() // only on request
    const s = act(h.ctx(), state, { type: 'useful-card' }).state
    const u = view(h.ctx(), s).puzzle!.useful!
    expect([u.card.id, u.yes, u.rival, usefulTitle(u)]).toEqual(['B', false, 'at least two dots', 'A card that would have settled it'])
    expect(usefulSentence(u)).toBe("This striped triangle has three dots. 'At least two dots' would approve it. The Judge rejected it.")
    expect(h.of('useful-card-shown')).toEqual([{ card: 'B', settles: true, consistent: 2 }])
    act(h.ctx(), s, { type: 'useful-card' }) // pressing again changes and logs nothing
    expect(h.of('useful-card-shown')).toHaveLength(1)
  })

  it('day 3, called with no cards asked: nine rules fit, and a card would have narrowed it down', () => {
    for (const answers of ['yes no yes', 'no no no', 'yes yes yes', 'no yes no']) {
      const h = harness(3, DONE_BEFORE)
      const { state, view: v } = playToResult(h, [], yn(answers))
      expect(v.puzzle!.consistent).toBe(9)
      expect(resultText(v.puzzle!)!.fit).toBe('9 rules still fit.')
      const u = view(h.ctx(), act(h.ctx(), state, { type: 'useful-card' }).state).puzzle!.useful!
      expect(usefulTitle(u), answers).toBe('A card that would have narrowed it down')
      expect(DAYS[3]!.investigation).toContain(u.card.id)
    }
  })

  const usefulAfter = (day: number, cards: string[], answers: string) => {
    const h = harness(day, DONE_BEFORE)
    const { state } = playToResult(h, cards, yn(answers))
    return view(h.ctx(), act(h.ctx(), state, { type: 'useful-card' }).state).puzzle!.useful!
  }

  it('prefers the rules that agree with all three predictions', () => {
    // Day 1, no cards, predictions NO, NO, NO: five of the seven rivals say the same, and K rules
    // out four of them. Over all seven rivals D would rule out more (five).
    const u = usefulAfter(1, [], 'no no no')
    expect([u.card.id, u.yes, u.settles]).toEqual(['K', true, false])
    expect(usefulSentence(u)).toBe("This plain triangle has two dots. 'Squares' would reject it. The Judge approved it.")
  })

  it('uses all the rivals when none agrees with the predictions, and breaks ties by card order', () => {
    // Day 3, no cards, predictions right (J YES): only "triangles" approves J, so no rival agrees.
    // H and K both rule out six of the eight; H comes first on the table.
    const u = usefulAfter(3, [], 'yes no yes')
    expect(u.card.id).toBe('H')
    expect(usefulSentence(u)).toBe("This striped triangle has one dot. 'Exactly three dots' would reject it. The Judge approved it.")
  })

  it('is offered whatever the outcome, but never in the practice and never with one rule left', () => {
    const wrong = harness(1, DONE_BEFORE)
    expect(playToResult(wrong, [], yn('yes yes yes')).view.puzzle!.usefulAvailable).toBe(true)
    const practice = harness(1)
    const p = playRun(practice, start(practice.ctx()), ['A'], yn('no no no'))
    expect(view(practice.ctx(), p.state).practice!.usefulAvailable).toBe(false)
    expect(() => act(practice.ctx(), p.state, { type: 'useful-card' })).toThrowError(PlayerError)
    const one = harness(1, DONE_BEFORE)
    const r = playToResult(one, ['K', 'L', 'B'], yn('no yes no'))
    expect(() => act(one.ctx(), r.state, { type: 'useful-card' })).toThrowError(PlayerError)
  })
})

describe('the practice result', () => {
  it('asked A, G, C, predictions H no, L yes, F no: 5, 4, 2, 2 rules; the count, the miss, the rule, the rules still fitting', () => {
    expect(consistentCounts(PRACTICE, ['A', 'G', 'C'])).toEqual([5, 4, 2, 2])
    const h = harness(1)
    const r = playRun(h, start(h.ctx()), ['A', 'G', 'C'], yn('no yes no'), 'striped ones')
    const v = view(h.ctx(), r.state)
    expect(v.practice!.phase).toBe('done')
    expect(resultText(v.practice!)).toEqual({
      headline: '2 of 3 correct.',
      misses: ['You said NO to the striped triangle with one dot. The Judge said YES.'],
      theory: null, // nothing more: no theory, no cards count, no Judge's line
      rule: 'The rule: striped.',
      called: null,
      fit: '2 rules still fit.',
      judge: null,
    })
    expect([v.share, v.practice!.usefulAvailable, v.practice!.useful]).toEqual([null, false, null])
    expect(JSON.stringify(v)).not.toMatch(/shortest/i)
  })
})

describe('the share line', () => {
  it('reads like the brief', () => {
    expect(shareLine(2, 3, 2)).toBe("The Judge's Rule, day 2: 3 of 3 after 2 cards.")
    expect(shareLine(1, 3, 1)).toBe("The Judge's Rule, day 1: 3 of 3 after 1 card.")
    expect(shareLine(3, 2, 4)).toBe("The Judge's Rule, day 3: 2 of 3 after 4 cards.")
  })

  it('never reveals the answer: no rule word, no verdict, no card property', () => {
    const forbidden = /triangle|square|striped|plain|dot|yes|no\b|exactly|least/i
    for (const day of [1, 2, 3]) {
      expect(ruleWords(DAYS[day]!.rule)).toMatch(forbidden) // the check would catch the rule
      for (let correct = 0; correct <= 3; correct++) for (let n = 0; n <= 7; n++) expect(shareLine(day, correct, n)).not.toMatch(forbidden)
    }
  })
})
