/**
 * Think Like Everyone Else on the server. One vote per player per day, final once cast. The shell
 * collects the votes and keeps them hidden; `results` computes the tally of a past day only.
 */
import { type ExperimentServer, PlayerError, type ResultsContext, type ServerContext } from '../../src/shared/contract.ts'
import type { Picture } from './pictures.ts'
import type { PictureRef, TallyView, VoteView } from './view.ts'

export interface VoteState {
  pick: string | null
}

export interface VoteResult {
  picture: string
}

export type VoteContext = ServerContext<readonly Picture[]>

const refs = (pictures: readonly Picture[]): PictureRef[] => pictures.map((p) => ({ id: p.id, label: p.label }))

export function start(): VoteState {
  return { pick: null }
}

export function act(ctx: Pick<VoteContext, 'content' | 'log'>, state: VoteState, input: unknown): { state: VoteState; finish: true } {
  const o = (input ?? {}) as { type?: unknown; picture?: unknown }
  if (state.pick) throw new PlayerError('Your vote is final.')
  if (o.type !== 'vote' || typeof o.picture !== 'string') throw new PlayerError('Unknown action.')
  if (!ctx.content.some((p) => p.id === o.picture)) throw new PlayerError("That picture is not in today's grid.")
  ctx.log('vote-cast', { picture: o.picture })
  return { state: { pick: o.picture }, finish: true }
}

export function view(ctx: Pick<VoteContext, 'content' | 'day'>, state: VoteState): VoteView {
  return { day: ctx.day, pictures: refs(ctx.content), pick: state.pick }
}

/** The tally of one past day from its finished attempts. Ties share the win. */
export function tally(ctx: Pick<ResultsContext<readonly Picture[]>, 'day' | 'content' | 'player' | 'attempts'>): TallyView {
  const pictures = refs(ctx.content).map((p) => ({ ...p, votes: 0 }))
  const votes = ctx.attempts.map((a) => ({ player: a.player, picture: (a.result as VoteResult | null)?.picture }))
  for (const v of votes) {
    const p = pictures.find((x) => x.id === v.picture)
    if (p) p.votes++
  }
  const total = pictures.reduce((n, p) => n + p.votes, 0)
  const top = Math.max(...pictures.map((p) => p.votes))
  const winners = total > 0 ? pictures.filter((p) => p.votes === top).map((p) => p.id) : []
  const own = votes.find((v) => v.player === ctx.player)?.picture ?? null
  return { day: ctx.day, pictures, total, winners, own }
}

const server: ExperimentServer<readonly Picture[], VoteState, VoteResult> = {
  start,
  action: (ctx, state, input) => act(ctx, state, input),
  finish: (_ctx, state) => ({ picture: state.pick as string }),
  view: (ctx, state) => view(ctx, state),
  results: tally,
}

export default server
