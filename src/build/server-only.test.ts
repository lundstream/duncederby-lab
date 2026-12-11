/**
 * The browser build contains no server-only module: every `*.server.ts` (rules, answers, statistics)
 * is replaced by the plugin. Checked on a real build of the client, generically for all experiments.
 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, type Rolldown } from 'vite'
import { describe, expect, it } from 'vitest'
import { isServerOnly } from './server-only.ts'

const root = fileURLToPath(new URL('../..', import.meta.url))

describe('server-only files', () => {
  it('are recognised by name', () => {
    expect(isServerOnly('./logic.server.ts')).toBe(true)
    expect(isServerOnly('/x/content.server.ts?v=1')).toBe(true)
    expect(isServerOnly('./screens.ts')).toBe(false)
    expect(isServerOnly('./server.ts')).toBe(false)
  })

  it('never reach the browser bundle', async () => {
    const out = (await build({ root, configFile: `${root}vite.config.ts`, mode: 'production', logLevel: 'silent', build: { write: false } })) as
      | Rolldown.RolldownOutput
      | Rolldown.RolldownOutput[]
    const outputs = Array.isArray(out) ? out : [out]
    const modules = outputs.flatMap((o) => o.output.flatMap((c) => (c.type === 'chunk' ? c.moduleIds : [])))
    expect(modules.length).toBeGreaterThan(10)
    const leaked = modules.filter((id) => /\.server\.ts$/.test(id))
    expect(leaked).toEqual([])
    // Every experiment is in the bundle (its entry point), so the check above means something.
    const experiments = readdirSync(join(root, 'experiments')).filter((f) => existsSync(join(root, 'experiments', f, 'index.ts')) && !f.startsWith('_'))
    expect(experiments.length).toBeGreaterThan(0)
    for (const f of experiments) expect(modules.some((id) => id.replace(/\\/g, '/').endsWith(`experiments/${f}/index.ts`)), f).toBe(true)
  }, 60_000)
})
