/**
 * Think Like Everyone Else: nine pictures, one vote for the one most players will pick, and the
 * tally the next day. Entry point: everything the shell needs to know.
 */
import { defineExperiment } from '../../src/shared/contract.ts'
import server from './logic.server.ts'
import { PICTURE_DAYS } from './pictures.ts'
import stats from './stats.server.ts'

export default defineExperiment({
  id: 'think-alike',
  title: 'Think Like Everyone Else',
  question: "Do players come back to vote again, or only to look at yesterday's result?",
  stopCriterion: 'Players open the tally but do not vote again.',
  verdict: 'next-day',
  labels: {
    play: "Today's vote",
    states: { none: 'Not voted', started: 'Not voted', finished: 'Voted' },
    results: "Yesterday's tally",
    lastResults: 'The last tally',
  },
  // The pictures are public (the screens draw them), so they need no server-only file.
  days: PICTURE_DAYS,
  server,
  stats,
  screens: () => import('./screens.ts'),
  events: {
    'vote-screen-opened': { from: 'client', about: 'The grid of nine pictures was shown (not voted yet).' },
    'vote-cast': { from: 'server', about: 'The vote was cast: picture.' },
    'tally-opened': { from: 'client', about: "Yesterday's tally was shown: tallyDay." },
  },
})
