/**
 * Starts the lab server: reads the configuration, opens the data partitions, serves the API and
 * the built client on PORT. Run with `npm start` (production) or `npm run dev`.
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { judgeRoutes } from '../../experiments/judge-rule/routes.server.ts'
import { judgeStats } from '../../experiments/judge-rule/stats.server.ts'
import { voteRoutes } from '../../experiments/think-alike/routes.server.ts'
import { voteStats } from '../../experiments/think-alike/stats.server.ts'
import { buildApp } from './app.ts'
import { ConfigError, readConfig } from './config.ts'
import { Store } from './store.ts'

async function main(): Promise<void> {
  let config: ReturnType<typeof readConfig>
  try {
    config = readConfig(process.env)
  } catch (e) {
    if (e instanceof ConfigError) {
      console.error(`[lab] ${e.message}`)
      process.exit(1)
    }
    throw e
  }
  const store = new Store(config.dataDir)
  const clientDir = fileURLToPath(new URL('../../dist', import.meta.url))
  const app = buildApp({
    config,
    store,
    clientDir: existsSync(clientDir) ? clientDir : null,
    routes: [judgeRoutes, voteRoutes],
    stats: [
      {
        id: 'judge-rule',
        title: "The Judge's Rule",
        question: 'Do players pick cards to test a theory, and do they come back for a new puzzle?',
        stopCriterion: 'Players call at random, or nobody starts a second puzzle.',
        actions: { play: "Today's Judge puzzle" },
        compute: judgeStats,
      },
      {
        id: 'think-alike',
        title: 'Think Like Everyone Else',
        question: 'Do players come back to vote again, or only to look at yesterday\'s result?',
        stopCriterion: 'Players open the tally but do not vote again.',
        actions: { play: "Today's vote", results: "Yesterday's tally" },
        compute: voteStats,
      },
    ],
    home: [
      { id: 'judge-rule', playLabel: "Today's Judge puzzle", states: { none: 'Not started', started: 'In progress', finished: 'Done' } },
      {
        id: 'think-alike',
        playLabel: "Today's vote",
        states: { none: 'Not voted', started: 'Not voted', finished: 'Voted' },
        results: { label: "Yesterday's tally", lastLabel: 'The last tally' },
      },
    ],
    clientEvents: { 'judge-rule': [], 'think-alike': ['vote-screen-opened', 'tally-opened'] },
  })

  const close = async () => {
    await app.close()
    process.exit(0)
  }
  process.on('SIGTERM', close)
  process.on('SIGINT', close)

  await app.listen({ host: '0.0.0.0', port: config.port })
  const skipped = store.live.skipped + store.test.skipped
  console.log(
    `[lab] listening on port ${config.port}; day 1 is ${config.startDate} (${config.timeZone}), ${config.days} days; ` +
      `statistics ${config.adminToken ? 'on' : 'off (no LAB_ADMIN_TOKEN)'}` +
      (skipped ? `; skipped ${skipped} damaged data lines` : ''),
  )
}

main().catch((e) => {
  console.error(`[lab] failed to start: ${(e as Error).message}`)
  process.exit(1)
})
