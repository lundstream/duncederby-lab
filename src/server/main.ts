/**
 * Starts the lab server: reads the configuration, finds the experiments in experiments/, opens the
 * data partitions, and serves the API and the built client on PORT. Run with `npm start`
 * (production) or `npm run dev`.
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildApp } from './app.ts'
import { ConfigError, readConfig } from './config.ts'
import { EXPERIMENTS_DIR, ExperimentError, loadExperiments } from './experiments.ts'
import { Store } from './store.ts'

async function main(): Promise<void> {
  let config: ReturnType<typeof readConfig>
  let experiments: Awaited<ReturnType<typeof loadExperiments>>
  try {
    config = readConfig(process.env)
    experiments = await loadExperiments(fileURLToPath(EXPERIMENTS_DIR), config.days)
  } catch (e) {
    if (e instanceof ConfigError || e instanceof ExperimentError) {
      console.error(`[lab] ${e.message}`)
      process.exit(1)
    }
    throw e
  }
  const store = new Store(config.dataDir)
  const clientDir = fileURLToPath(new URL('../../dist', import.meta.url))
  const app = buildApp({ config, store, experiments, clientDir: existsSync(clientDir) ? clientDir : null })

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
      `${experiments.length} experiments (${experiments.map((x) => x.id).join(', ')}); ` +
      `statistics ${config.adminToken ? 'on' : 'off (no LAB_ADMIN_TOKEN)'}` +
      (skipped ? `; skipped ${skipped} damaged data lines` : ''),
  )
}

main().catch((e) => {
  console.error(`[lab] failed to start: ${(e as Error).message}`)
  process.exit(1)
})
