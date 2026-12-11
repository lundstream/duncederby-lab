/**
 * `npm run new-experiment` end to end, in a temporary copy of the repository:
 *
 * 1. scaffold an immediate and a next-day experiment;
 * 2. check that no file outside the two new folders changed (the shell is untouched);
 * 3. type check and build the client, run the whole unit test suite there (the boundary test
 *    included, so the new experiments respect the shell boundary);
 * 4. start the server and check, through the API, that both appear on the home screen, can be
 *    played, and have a section in the statistics;
 * 5. in headless Edge or Chrome: both are on the home screen, one can be played, and both
 *    sections are on the statistics page. Screenshots in .verify/scaffold-*.png.
 *
 * Set LAB_SKIP_BROWSER=1 to skip step 5 on a machine without a browser.
 */
import { type ChildProcess, execSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const TOKEN = 'scaffold-test-admin-token'
const SKIP = new Set(['node_modules', '.git', 'dist', 'data', '.verify'])
const NODE_TS = `"${process.execPath}" --experimental-strip-types --disable-warning=ExperimentalWarning`

const tmp = mkdtempSync(join(tmpdir(), 'lab-scaffold-'))
let server: ChildProcess | null = null

afterAll(() => {
  if (server?.pid) {
    if (process.platform === 'win32') execSync(`taskkill /PID ${server.pid} /T /F`, { stdio: 'ignore' })
    else server.kill()
  }
  // Remove the node_modules link first (never its target), then the copy.
  rmSync(join(tmp, 'node_modules'), { force: true })
  rmSync(tmp, { recursive: true, force: true })
})

function hashTree(dir: string, base = dir, out = new Map<string, string>()): Map<string, string> {
  for (const name of readdirSync(dir)) {
    if (dir === base && SKIP.has(name)) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) hashTree(p, base, out)
    else out.set(relative(base, p).split(sep).join('/'), createHash('sha256').update(readFileSync(p)).digest('hex'))
  }
  return out
}

function run(cmd: string): string {
  try {
    return execSync(cmd, { cwd: tmp, stdio: 'pipe', encoding: 'utf8', env: { ...process.env, LAB_SKIP_BROWSER: '1' } })
  } catch (e) {
    const x = e as { stdout?: string; stderr?: string }
    throw new Error(`${cmd} failed:\n${x.stdout ?? ''}\n${x.stderr ?? ''}`.slice(0, 4000))
  }
}

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer()
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port
      s.close(() => resolve(port))
    })
  })

describe('npm run new-experiment', () => {
  let base = ''

  it('scaffolds two experiments without changing any other file', () => {
    cpSync(root, tmp, {
      recursive: true,
      filter: (src) => {
        const r = relative(root, src).split(sep)
        return !SKIP.has(r[0] ?? '') && !(r[0] === 'docs' && r[1] === 'reference')
      },
    })
    symlinkSync(join(root, 'node_modules'), join(tmp, 'node_modules'), 'junction')
    const before = hashTree(tmp)
    run(`${NODE_TS} scripts/new-experiment.ts demo-idea`)
    run(`${NODE_TS} scripts/new-experiment.ts demo-later --next-day --title "Demo later"`)
    const after = hashTree(tmp)
    const changed = [...before.keys()].filter((f) => after.get(f) !== before.get(f))
    const added = [...after.keys()].filter((f) => !before.has(f))
    expect(changed).toEqual([])
    expect(added.length).toBeGreaterThanOrEqual(16)
    expect(added.filter((f) => !f.startsWith('experiments/demo-idea/') && !f.startsWith('experiments/demo-later/'))).toEqual([])
  })

  it('type checks, builds, and passes the whole unit test suite', () => {
    run('npm run build')
    const out = run('npx vitest run')
    expect(out).toMatch(/Test Files\s+\d+ passed/)
    expect(out).not.toMatch(/failed/)
    expect(readdirSync(join(tmp, 'dist', 'assets')).some((f) => f.startsWith('screens'))).toBe(true)
  })

  it('serves both: on the home screen, playable, and in the statistics', async () => {
    const port = await freePort()
    base = `http://127.0.0.1:${port}`
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Stockholm' }).format(new Date())
    server = spawn(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'src/server/main.ts'], {
      cwd: tmp,
      env: { ...process.env, PORT: String(port), LAB_DATA_DIR: join(tmp, 'data'), LAB_ADMIN_TOKEN: TOKEN, LAB_START_DATE: today },
      stdio: 'pipe',
    })
    let log = ''
    server.stdout?.on('data', (d) => (log += d))
    server.stderr?.on('data', (d) => (log += d))
    for (let i = 0; i < 100; i++) {
      const ok = await fetch(`${base}/healthz`).then((r) => r.ok, () => false)
      if (ok) break
      await new Promise((r) => setTimeout(r, 200))
    }
    expect(log).toMatch(/demo-idea/)
    const post = async (path: string, id: string, body: unknown = {}) =>
      (await fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lab-player': id }, body: JSON.stringify(body) })).json()
    const { id } = await post('/api/visit', '')
    const home = await post('/api/home', id)
    const playable = home.actions.filter((a: { kind: string }) => a.kind === 'play').map((a: { exp: string }) => a.exp)
    expect(playable).toEqual(expect.arrayContaining(['demo-idea', 'demo-later']))
    const opened = await post('/api/exp/demo-idea/open', id)
    const played = await post('/api/exp/demo-idea/act', id, { input: { option: opened.view.options[0] } })
    expect(played.view.pick).toBe(opened.view.options[0])
    const stats = await (await fetch(`${base}/api/admin/stats`, { headers: { 'x-lab-admin': TOKEN } })).json()
    const sections = stats.sections.map((s: { id: string }) => s.id)
    expect(sections).toEqual(expect.arrayContaining(['shell', 'demo-idea', 'demo-later']))
    const idea = stats.sections.find((s: { id: string }) => s.id === 'demo-idea')
    expect(JSON.stringify(idea.blocks)).toContain('Picks per option')
  })

  it.skipIf(process.env.LAB_SKIP_BROWSER === '1')('shows both in a browser: home screen and statistics page', async () => {
    const { launch, sleep } = await import('./lib/cdp.mjs')
    const page = await launch({ width: 360, height: 800, mobile: true, dpr: 2 })
    try {
      await page.goto(`${base}/`)
      await page.waitFor('document.querySelector(\'[data-exp="demo-idea"]\') && document.querySelector(\'[data-exp="demo-later"]\')')
      await page.screenshot(join(root, '.verify', 'scaffold-home.png'))
      await page.evaluate('document.querySelector(\'[data-exp="demo-idea"]\').click()')
      await page.waitFor('document.querySelector(".demo-idea-option")')
      await page.evaluate('document.querySelector(".demo-idea-option").click()')
      await page.waitFor('document.body.textContent.includes("You picked")')
      await page.screenshot(join(root, '.verify', 'scaffold-play.png'))
      await page.goto(`${base}/stats/?admin=${TOKEN}`)
      await page.waitFor('document.querySelector("#section-demo-idea") && document.querySelector("#section-demo-later")')
      await sleep(200)
      await page.screenshot(join(root, '.verify', 'scaffold-stats.png'))
      expect(page.errors.filter((e) => !e.includes('favicon'))).toEqual([])
    } finally {
      await page.close()
    }
  })
})
