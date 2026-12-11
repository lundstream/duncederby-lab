/**
 * The home screen: one separate action per thing a player can do today, each with its own state.
 * Today's actions come first, in the player's own order of experiments; results of the day before
 * follow for experiments whose verdict comes the next day.
 */
import type { TestDay } from '../shared/day.ts'
import type { AttemptState, HomeAction, HomeView } from '../shared/home.ts'
import { rotate, rotationFor } from './ids.ts'
import type { Partition } from './store.ts'

/** What the home screen needs to know about an experiment. */
export interface HomeEntry {
  id: string
  /** "Today's vote" */
  playLabel: string
  /** State words: { none: 'Not voted', started: 'Not voted', finished: 'Voted' } */
  states: Record<AttemptState, string>
  /** Only for experiments whose verdict comes the next day. */
  results?: { label: string; lastLabel: string }
}

/**
 * The player's order of experiments: sorted by id, then rotated by the id's parity (with two
 * experiments, half the players see each one first). Derived from the id, so it never changes.
 */
export function experimentOrder(ids: readonly string[], player: string): string[] {
  const sorted = [...ids].sort()
  return rotate(sorted, rotationFor(player, sorted.length))
}

export function homeView(entries: readonly HomeEntry[], partition: Partition, player: string, today: TestDay, days: number): HomeView {
  const order = experimentOrder(
    entries.map((e) => e.id),
    player,
  )
  const byId = new Map(entries.map((e) => [e.id, e]))
  const ordered = order.map((id) => byId.get(id)!)
  const actions: HomeAction[] = []

  if (today.phase === 'open') {
    for (const e of ordered) {
      const a = partition.attempt(player, e.id, today.day)
      const state: AttemptState = a ? a.status : 'none'
      actions.push({ exp: e.id, kind: 'play', label: e.playLabel, state, stateLabel: e.states[state] })
    }
  }

  const resultsDay = Math.min(today.day - 1, days)
  if (today.phase !== 'soon' && resultsDay >= 1) {
    for (const e of ordered) {
      if (!e.results) continue
      const opened = partition.wasOpened(player, e.id, today.day, 'results')
      actions.push({
        exp: e.id,
        kind: 'results',
        label: today.phase === 'over' ? e.results.lastLabel : e.results.label,
        state: opened ? 'opened' : 'unopened',
        stateLabel: opened ? 'Opened' : 'Not opened',
        resultsDay,
      })
    }
  }

  return { day: today.day, phase: today.phase, days, order, actions }
}
