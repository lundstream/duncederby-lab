/**
 * Think Like Everyone Else on the server. One vote per player per day, final once cast. Votes are
 * collected and kept hidden: the tally of a day is computed only for days before today.
 */
import { PICTURE_DAYS } from './pictures.ts'
import type { PictureRef, TallyView, VoteView } from './view.ts'

export interface VoteState {
  pick: string | null
}

export interface VoteResult {
  picture: string
}

export class VoteError extends Error {
  override name = 'VoteError'
}

export function picturesOf(day: number): PictureRef[] {
  const list = PICTURE_DAYS[day]
  if (!list) throw new VoteError(`No pictures for day ${day}`)
  return list.map((p) => ({ id: p.id, label: p.label }))
}

export function start(): VoteState {
  return { pick: null }
}

export function act(day: number, state: VoteState, input: unknown, log: (type: string, data?: Record<string, unknown>) => void): { state: VoteState; result: VoteResult } {
  const o = (input ?? {}) as { type?: unknown; picture?: unknown }
  if (o.type !== 'vote' || typeof o.picture !== 'string') throw new VoteError('Unknown action.')
  if (state.pick) throw new VoteError('Your vote is final.')
  if (!picturesOf(day).some((p) => p.id === o.picture)) throw new VoteError('That picture is not in today\'s grid.')
  log('vote-cast', { picture: o.picture })
  return { state: { pick: o.picture }, result: { picture: o.picture } }
}

export function view(day: number, state: VoteState): VoteView {
  return { day, pictures: picturesOf(day), pick: state.pick }
}

/** The tally of one day from its finished attempts. Ties share the win. */
export function tally(day: number, votes: ReadonlyArray<{ player: string; picture: string }>, player: string | null): TallyView {
  const pictures = picturesOf(day).map((p) => ({ ...p, votes: 0 }))
  for (const v of votes) {
    const p = pictures.find((x) => x.id === v.picture)
    if (p) p.votes++
  }
  const total = pictures.reduce((n, p) => n + p.votes, 0)
  const top = Math.max(...pictures.map((p) => p.votes))
  const winners = total > 0 ? pictures.filter((p) => p.votes === top).map((p) => p.id) : []
  const own = votes.find((v) => v.player === player)?.picture ?? null
  return { day, pictures, total, winners, own }
}
