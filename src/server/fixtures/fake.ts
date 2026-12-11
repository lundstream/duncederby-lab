/**
 * A fake experiment for the shell's own tests: pick one of two options, once a day. It has no
 * connection to any real experiment; the shell is tested against the contract only.
 */
import { defineExperiment, type ExperimentDefinition, PlayerError, type Verdict } from '../../shared/contract.ts'

interface Content {
  options: string[]
}
interface State {
  pick: string | null
}

export function fakeExperiment(id: string, verdict: Verdict = 'immediate', labels: Partial<ExperimentDefinition['labels']> = {}): ExperimentDefinition {
  return defineExperiment<Content, State, { pick: string }>({
    id,
    title: `Fake ${id}`,
    question: 'Does the shell work?',
    stopCriterion: 'Never.',
    verdict,
    labels: {
      play: labels.play ?? `Today's ${id}`,
      states: labels.states ?? { none: 'Not yet', started: 'Opened', finished: 'Picked' },
      results: labels.results ?? (verdict === 'next-day' ? `Yesterday's ${id}` : undefined),
      lastResults: labels.lastResults ?? (verdict === 'next-day' ? `Last ${id}` : undefined),
    },
    days: { 1: { options: ['x', 'y'] }, 2: { options: ['x', 'y'] }, 3: { options: ['x', 'y'] } },
    server: {
      start: (ctx) => {
        ctx.log('fake-started', { previous: ctx.previous.length })
        return { pick: null }
      },
      action: (ctx, state, input, finished) => {
        if (finished) throw new PlayerError('Already picked.')
        const pick = (input as { pick?: string } | null)?.pick
        if (!pick || !ctx.content.options.includes(pick)) throw new PlayerError('Pick x or y.')
        ctx.log('fake-picked', { pick })
        return { state: { ...state, pick }, finish: true }
      },
      finish: (_ctx, state) => ({ pick: state.pick as string }),
      view: (ctx, state, finished) => ({ day: ctx.day, options: ctx.content.options, pick: state.pick, finished }),
      results:
        verdict === 'next-day'
          ? (ctx) => ({ day: ctx.day, picks: ctx.attempts.map((a) => (a.result as { pick: string }).pick).sort(), mine: ctx.attempts.find((a) => a.player === ctx.player)?.result ?? null })
          : undefined,
    },
    stats: (events) => [{ kind: 'text', text: `${events.filter((e) => e.type === 'fake-picked').length} picks` }],
    screens: async () => ({ default: { play: () => {} } }),
    events: {
      'fake-started': { from: 'server', about: 'Started.' },
      'fake-picked': { from: 'server', about: 'Picked.' },
      'fake-seen': { from: 'client', about: 'Seen.' },
    },
  }) as ExperimentDefinition
}
