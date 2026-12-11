/**
 * The boundary between the shell and the experiments, checked on the files themselves:
 *
 * 1. No line of the shell names a specific experiment: not its id, folder, title or labels. The
 *    names are read from the experiments' own entry points, so this file names none either.
 * 2. No experiment imports from another experiment; experiments import only their own files, the
 *    shell (src/) and packages.
 * 3. The shell never imports an experiment file directly; it finds them (readdir, import.meta.glob).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ExperimentDefinition } from './shared/contract.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const expDir = join(root, 'experiments')
const rel = (p: string) => relative(root, p).replace(/\\/g, '/')

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|mjs|js|css|html|json|yml|md)$/.test(name) || name === 'Dockerfile') out.push(p)
  }
  return out
}

const folders = readdirSync(expDir).filter((f) => existsSync(join(expDir, f, 'index.ts')) && !f.startsWith('_') && !f.startsWith('.'))
const definitions: ExperimentDefinition[] = await Promise.all(
  folders.map(async (f) => ((await import(pathToFileURL(join(expDir, f, 'index.ts')).href)) as { default: ExperimentDefinition }).default),
)

/** The shell: src/ and the files that build, run and serve it. Docs and verification scripts are not shell. */
const shellFiles = [
  ...walk(join(root, 'src')),
  ...['index.html', 'stats/index.html', 'vite.config.ts', 'package.json', 'Dockerfile', 'docker-compose.yml', 'tsconfig.json', 'biome.json'].map((f) => join(root, f)),
].filter((f) => existsSync(f))

describe('the shell names no experiment', () => {
  const names = definitions.flatMap((d) =>
    [d.id, `experiments/${d.id}`, d.title, d.labels.play, d.labels.results, d.labels.lastResults].filter((n): n is string => !!n),
  )

  it('has experiments to check against', () => {
    expect(definitions.length).toBeGreaterThan(0)
  })

  it.each(shellFiles.map((f) => [rel(f)]))('%s', (file) => {
    const lines = readFileSync(join(root, file), 'utf8').split('\n')
    const hits: string[] = []
    lines.forEach((line, i) => {
      for (const n of names) if (line.toLowerCase().includes(n.toLowerCase())) hits.push(`line ${i + 1} names "${n}"`)
    })
    expect(hits).toEqual([])
  })
})

const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g

function imports(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  return [...text.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3] ?? '')
}

describe('experiments import only themselves, the shell and packages', () => {
  for (const folder of folders) {
    const own = join(expDir, folder)
    const files = walk(own).filter((f) => /\.(ts|mjs)$/.test(f))
    it.each(files.map((f) => [rel(f)]))('%s', (file) => {
      const bad = imports(join(root, file))
        .filter((s) => s.startsWith('.'))
        .map((s) => resolve(dirname(join(root, file)), s))
        .filter((p) => !p.startsWith(own + (p === own ? '' : '\\')) && !p.startsWith(`${own}/`) && !p.startsWith(join(root, 'src')))
        .map(rel)
      expect(bad).toEqual([])
    })
  }
})

describe('the shell finds experiments instead of importing them', () => {
  it.each(shellFiles.filter((f) => /\.ts$/.test(f)).map((f) => [rel(f)]))('%s', (file) => {
    const direct = imports(join(root, file)).filter((s) => /(^|\/)experiments\//.test(s))
    expect(direct).toEqual([])
  })
})
