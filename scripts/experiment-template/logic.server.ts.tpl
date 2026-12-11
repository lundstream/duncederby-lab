/**
 * Server logic: one attempt per player per day, kept by the shell. `start` makes the state,
 * `action` changes it (throw PlayerError to refuse), `finish` gives the attempt's result,
 * `view` is all the browser may see.
 */
//#if next-day
import { type ExperimentServer, PlayerError, type ResultsContext } from '../../src/shared/contract.ts'
//#else
import { type ExperimentServer, PlayerError } from '../../src/shared/contract.ts'
//#end
import type { DayContent } from './content.server.ts'
//#if next-day
import type { PickView, ResultsView } from './view.ts'
//#else
import type { PickView } from './view.ts'
//#end

export interface PickState {
  pick: string | null
}

export interface PickResult {
  option: string
}

//#if next-day
export function results(ctx: ResultsContext<DayContent>): ResultsView {
  const picks = ctx.attempts.map((a) => ({ player: a.player, option: (a.result as PickResult).option }))
  return {
    day: ctx.day,
    question: ctx.content.question,
    counts: ctx.content.options.map((option) => ({ option, picks: picks.filter((p) => p.option === option).length })),
    own: picks.find((p) => p.player === ctx.player)?.option ?? null,
  }
}

//#end
const server: ExperimentServer<DayContent, PickState, PickResult> = {
  start: () => ({ pick: null }),

  action(ctx, _state, input, finished) {
    if (finished) throw new PlayerError('You have already picked today.')
    const option = (input as { option?: unknown } | null)?.option
    if (typeof option !== 'string' || !ctx.content.options.includes(option)) throw new PlayerError('Pick one of the options.')
    ctx.log('option-picked', { option })
    return { state: { pick: option }, finish: true }
  },

  finish: (_ctx, state) => ({ option: state.pick as string }),

  view: (ctx, state): PickView => ({ day: ctx.day, question: ctx.content.question, options: ctx.content.options, pick: state.pick }),
//#if next-day

  results,
//#end
}

export default server
