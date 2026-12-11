import { describe, expect, it } from 'vitest'
import { CARDS, cardById } from './cards.ts'
import { DAYS, PRACTICE, type Puzzle } from './puzzles.server.ts'
import { allRules, isAllowedRule, type Rule, ruleWords, verdict } from './rules.ts'

const PUZZLES: Array<[string, Puzzle]> = [['practice', PRACTICE], ...Object.entries(DAYS).map(([d, p]) => [`day ${d}`, p] as [string, Puzzle])]
const v = (rule: Rule, id: string) => verdict(rule, cardById(id))
const key = (rule: Rule) => ruleWords(rule)

describe('the cards', () => {
  it('are the twelve combinations of shape, pattern and dots, each once', () => {
    const combos = new Set(Object.values(CARDS).map((c) => `${c.shape}/${c.pattern}/${c.dots}`))
    expect(Object.keys(CARDS)).toHaveLength(12)
    expect(combos.size).toBe(12)
  })

  it('give 28 allowed rules, all different on the twelve cards', () => {
    const rules = allRules()
    expect(rules).toHaveLength(28)
    expect(rules.every(isAllowedRule)).toBe(true)
    const signatures = new Set(rules.map((r) => Object.keys(CARDS).map((id) => (v(r, id) ? 1 : 0)).join('')))
    expect(signatures.size).toBe(28)
  })
})

describe.each(PUZZLES)('%s', (_name, p) => {
  it('uses each of the twelve cards exactly once', () => {
    const used = [p.yes, p.no, ...p.investigation, ...p.finals.map(([c]) => c)]
    expect(used).toHaveLength(12)
    expect(new Set(used)).toEqual(new Set(Object.keys(CARDS)))
    expect(p.investigation).toHaveLength(7)
    expect(p.finals).toHaveLength(3)
  })

  it('has an allowed rule', () => {
    expect(isAllowedRule(p.rule)).toBe(true)
  })

  it('matches the table: every verdict recomputed from the rule and the card data', () => {
    expect(v(p.rule, p.yes)).toBe(true)
    expect(v(p.rule, p.no)).toBe(false)
    for (const [card, yes] of p.finals) expect(v(p.rule, card), `final card ${card}`).toBe(yes)
  })

  it('can be solved: the investigation cards separate the true rule from every rule that fits the start cards, and no such rule gives the same three final verdicts', () => {
    const fitting = allRules().filter((r) => v(r, p.yes) && !v(r, p.no))
    const others = fitting.filter((r) => key(r) !== key(p.rule))
    expect(fitting.some((r) => key(r) === key(p.rule))).toBe(true)
    expect(others.length).toBeGreaterThan(0)
    const finalsOf = (r: Rule) => p.finals.map(([c]) => v(r, c)).join(',')
    for (const r of others) {
      const separatingCards = p.investigation.filter((c) => v(r, c) !== v(p.rule, c))
      expect(separatingCards.length, `no investigation card separates "${key(r)}" from "${key(p.rule)}"`).toBeGreaterThan(0)
      expect(finalsOf(r), `"${key(r)}" gives the same final verdicts as "${key(p.rule)}"`).not.toBe(finalsOf(p.rule))
    }
  })
})

describe('rule words', () => {
  it('state each puzzle rule plainly', () => {
    expect(ruleWords(PRACTICE.rule)).toBe('striped')
    expect(ruleWords(DAYS[1]!.rule)).toBe('exactly two dots')
    expect(ruleWords(DAYS[2]!.rule)).toBe('striped squares')
    expect(ruleWords(DAYS[3]!.rule)).toBe('triangles')
    expect(ruleWords([{ prop: 'shape', value: 'square' }, { prop: 'dots', value: 'at-least-two' }])).toBe('squares with at least two dots')
    expect(ruleWords([{ prop: 'pattern', value: 'plain' }, { prop: 'dots', value: 'one' }])).toBe('plain, with exactly one dot')
  })
})
