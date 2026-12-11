/**
 * The experiments in the browser, found by the build: every experiments/<id>/index.ts. Their
 * server-only parts (`*.server.ts`) arrive as null; the browser only uses the id, the title, the
 * labels and the screens.
 */
import type { ExperimentDefinition } from '../shared/contract.ts'

const modules = import.meta.glob<{ default: ExperimentDefinition }>(['../../experiments/*/index.ts', '!../../experiments/_*/index.ts'], { eager: true })

export const EXPERIMENTS: ReadonlyMap<string, ExperimentDefinition> = new Map(Object.values(modules).map((m) => [m.default.id, m.default]))
