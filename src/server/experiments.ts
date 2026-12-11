/**
 * Finds the experiments: every folder in experiments/ with an index.ts. Each entry point is
 * imported and checked; a broken or incomplete one stops the server with a message that says what
 * is missing. Folders starting with "_" or "." are ignored.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { definitionProblems, type ExperimentDefinition } from '../shared/contract.ts'

export const EXPERIMENTS_DIR = new URL('../../experiments/', import.meta.url)

export class ExperimentError extends Error {
  override name = 'ExperimentError'
}

export async function loadExperiments(dir: string, days: number): Promise<ExperimentDefinition[]> {
  if (!existsSync(dir)) return []
  const found: ExperimentDefinition[] = []
  const problems: string[] = []
  for (const folder of readdirSync(dir).sort()) {
    if (folder.startsWith('_') || folder.startsWith('.')) continue
    const entry = join(dir, folder, 'index.ts')
    if (!statSync(join(dir, folder)).isDirectory() || !existsSync(entry)) continue
    const mod = (await import(pathToFileURL(entry).href)) as { default?: ExperimentDefinition }
    const p = definitionProblems(mod.default, folder, days)
    if (p.length) problems.push(...p)
    else found.push(mod.default as ExperimentDefinition)
  }
  if (problems.length) throw new ExperimentError(problems.join('\n'))
  return found
}
