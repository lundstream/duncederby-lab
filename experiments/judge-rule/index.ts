/**
 * The Judge's Rule: the Judge has a secret rule; the player picks cards for the Judge to rule on,
 * then calls it and predicts three verdicts. Entry point: everything the shell needs to know.
 */
import { defineExperiment } from '../../src/shared/contract.ts'
import server from './logic.server.ts'
import days from './puzzles.server.ts'
import stats from './stats.server.ts'

export default defineExperiment({
  id: 'judge-rule',
  title: "The Judge's Rule",
  question: 'Do players pick cards to test a theory, and do they come back for a new puzzle?',
  stopCriterion: 'Players call at random, or nobody starts a second puzzle.',
  verdict: 'immediate',
  labels: {
    play: "Today's Judge puzzle",
    states: { none: 'Not started', started: 'In progress', finished: 'Done' },
  },
  days,
  server,
  stats,
  screens: () => import('./screens.ts'),
  events: {
    'practice-started': { from: 'server', about: "The practice began (before a player's first puzzle)." },
    'practice-finished': { from: 'server', about: 'The practice was decided: solved, cards, ms.' },
    'puzzle-started': { from: 'server', about: "The day's puzzle was shown." },
    'card-asked': { from: 'server', about: 'The Judge ruled on a card: practice, order, card, yes, msSincePrevious.' },
    'call-pressed': { from: 'server', about: '"Call it" was pressed: practice, cards, msSincePrevious.' },
    theory: { from: 'server', about: 'The rule in the player\'s own words, or skipped: practice, text, skipped.' },
    predictions: { from: 'server', about: 'YES or NO for the three final cards: practice, answers.' },
    'puzzle-finished': { from: 'server', about: "The day's puzzle was decided: solved, cards, ms." },
    reason: { from: 'server', about: 'Why did you call it when you did: sure, two-theories or guessed.' },
  },
})
