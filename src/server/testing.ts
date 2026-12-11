/**
 * A lab for tests: the real shell (app, storage, routes) with a temporary data folder, a settable
 * clock and helpers to act as players. Experiments use it to test themselves through the shell:
 *
 *   const lab = testLab([myExperiment])
 *   const p = lab.player('a')
 *   await p.open('my-id'); await p.act('my-id', { ... })
 *   lab.cleanup()
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ExperimentDefinition } from '../shared/contract.ts'
import type { HomeView } from '../shared/home.ts'
import { buildApp } from './app.ts'
import { readConfig } from './config.ts'
import { Store } from './store.ts'

export const TEST_ADMIN_TOKEN = 'test-admin-token-for-unit-tests'

export interface TestReply<T = unknown> {
  status: number
  body: T & { error?: string }
}

export function testLab(experiments: readonly ExperimentDefinition[], options: { startDate?: string; days?: number; now?: string } = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'lab-test-'))
  const config = readConfig({
    LAB_START_DATE: options.startDate ?? '2026-12-12',
    LAB_DAYS: String(options.days ?? 3),
    LAB_ADMIN_TOKEN: TEST_ADMIN_TOKEN,
    LAB_DATA_DIR: dataDir,
  })
  let now = new Date(options.now ?? '2026-12-12T09:00:00Z')
  const store = new Store(dataDir)
  const app = buildApp({ config, store, experiments, now: () => now })

  const request = async <T>(method: 'GET' | 'POST', url: string, headers: Record<string, string>, payload?: unknown): Promise<TestReply<T>> => {
    const r = await app.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: payload as object }) })
    return { status: r.statusCode, body: r.json() as T & { error?: string } }
  }

  /** A player whose id is the given character repeated (a, b, c ...). */
  const player = (c: string) => {
    const headers = { 'x-lab-player': c.repeat(32).slice(0, 32) }
    return {
      id: headers['x-lab-player'],
      visit: () => request('POST', '/api/visit', headers, {}),
      home: () => request<HomeView>('POST', '/api/home', headers, {}),
      open: <V = unknown>(exp: string) => request<{ day: number; view: V }>('POST', `/api/exp/${exp}/open`, headers, {}),
      act: <V = unknown>(exp: string, input: unknown) => request<{ day: number; view: V }>('POST', `/api/exp/${exp}/act`, headers, { input }),
      results: <V = unknown>(exp: string) => request<{ day: number; view: V }>('POST', `/api/exp/${exp}/results`, headers, {}),
      event: (exp: string, type: string, data?: Record<string, unknown>) => request('POST', '/api/event', headers, { exp, type, data }),
    }
  }

  return {
    app,
    store,
    config,
    player,
    setNow(iso: string) {
      now = new Date(iso)
    },
    stats: (partition: 'live' | 'test' = 'live') => request('GET', `/api/admin/stats?partition=${partition}`, { 'x-lab-admin': TEST_ADMIN_TOKEN }),
    cleanup() {
      rmSync(dataDir, { recursive: true, force: true })
    },
  }
}
