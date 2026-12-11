import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/server/app.ts'
import { readConfig } from '../../src/server/config.ts'
import { Store } from '../../src/server/store.ts'
import { judgeRoutes } from './routes.server.ts'
import type { JudgeView } from './view.ts'

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

function setup() {
  const dataDir = mkdtempSync(join(tmpdir(), 'lab-judge-'))
  dirs.push(dataDir)
  let now = new Date('2026-12-12T09:00:00Z') // day 1
  const config = readConfig({ LAB_START_DATE: '2026-12-12', LAB_DATA_DIR: dataDir })
  const store = new Store(dataDir)
  const app = buildApp({ config, store, now: () => now, routes: [judgeRoutes] })
  const player = 'c'.repeat(32)
  const call = async (url: string, body: unknown = {}) => {
    const r = await app.inject({ method: 'POST', url, payload: body as object, headers: { 'x-lab-player': player } })
    return { status: r.statusCode, body: r.json() as { view: JudgeView; error?: string } }
  }
  const act = (input: unknown) => call('/api/judge-rule/act', { input })
  return { store, call, act, setNow: (iso: string) => (now = new Date(iso)) }
}

describe('Judge routes', () => {
  it('plays the practice, then the day puzzle, and keeps the result on revisits', async () => {
    const { call, act, store } = setup()
    const open = await call('/api/judge-rule/open')
    expect(open.body.view.stage).toBe('practice')
    await act({ type: 'ask', card: 'A' })
    await act({ type: 'call' })
    await act({ type: 'theory', text: null })
    await act({ type: 'predict', answers: [true, true, false] })
    expect((await act({ type: 'continue' })).body.view.stage).toBe('puzzle')
    await act({ type: 'ask', card: 'K' })
    await act({ type: 'call' })
    await act({ type: 'theory', text: 'two dots' })
    const done = await act({ type: 'predict', answers: [false, true, false] })
    expect(done.body.view.puzzle?.solved).toBe(true)
    expect(done.body.view.share).toBe("The Judge's Rule, day 1: called it after 1 card.")
    const again = await call('/api/judge-rule/open')
    expect(again.body.view.puzzle?.phase).toBe('done')
    expect(store.live.attempt('c'.repeat(32), 'judge-rule', 1)?.status).toBe('finished')
    const types = store.live.events().map((e) => e.type)
    expect(types.filter((t) => t === 'attempt-started')).toHaveLength(1)
    expect(types.filter((t) => t === 'opened')).toHaveLength(2)
  })

  it('goes straight to the puzzle on the next day', async () => {
    const { call, act, setNow } = setup()
    await call('/api/judge-rule/open')
    await act({ type: 'call' })
    await act({ type: 'theory', text: null })
    await act({ type: 'predict', answers: [true, true, true] })
    setNow('2026-12-13T09:00:00Z')
    expect((await call('/api/judge-rule/open')).body.view.stage).toBe('puzzle')
  })

  it('answers bad actions with 400 and actions without an attempt with 409', async () => {
    const { call, act } = setup()
    expect((await act({ type: 'call' })).status).toBe(409)
    await call('/api/judge-rule/open')
    expect((await act({ type: 'ask', card: 'Z' })).status).toBe(400)
  })
})
