/**
 * __TITLE__: a minimal experiment made by `npm run new-experiment __ID__`. Each day the player picks
 * one of two options. Change the question, the content and the screens; keep the shape.
 * Guide: docs/adding-an-experiment.md
 */
import { defineExperiment } from '../../src/shared/contract.ts'
import days from './content.server.ts'
import server from './logic.server.ts'
import stats from './stats.server.ts'

export default defineExperiment({
  id: '__ID__',
  title: '__TITLE__',
  question: 'What does this experiment find out? Write it as one question.',
  stopCriterion: 'When to stop it. Write what you would see in the statistics.',
//#if next-day
  verdict: 'next-day',
//#else
  verdict: 'immediate',
//#end
  labels: {
    play: "Today's __LABEL__",
    states: { none: 'Not picked', started: 'Not picked', finished: 'Picked' },
//#if next-day
    results: "Yesterday's __LABEL__ results",
    lastResults: 'The last __LABEL__ results',
//#end
  },
  days,
  server,
  stats,
  screens: () => import('./screens.ts'),
  events: {
    'option-picked': { from: 'server', about: 'The player picked an option: option.' },
    'question-shown': { from: 'client', about: 'The question was shown (not picked yet).' },
//#if next-day
    'results-shown': { from: 'client', about: 'The results of a past day were shown: resultsDay.' },
//#end
  },
})
