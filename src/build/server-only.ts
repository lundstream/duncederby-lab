/**
 * Keeps server-only files out of the browser. In the client build (and the dev server) every
 * import of a `*.server.ts` file becomes `export default null`, so an experiment's rules, answers
 * and statistics code can never be read from the bundle. Tests (mode "test") import the real files.
 * A named import from a server file in browser code fails the build, which is the point.
 */
import type { Plugin } from 'vite'

const PREFIX = '\0server-only:'

export function isServerOnly(id: string): boolean {
  return /\.server(\.ts)?$/.test(id.split('?')[0] ?? id)
}

export function serverOnly(): Plugin {
  return {
    name: 'lab-server-only',
    enforce: 'pre',
    apply: (_config, env) => env.mode !== 'test',
    resolveId(source) {
      return isServerOnly(source) ? `${PREFIX}${source}` : null
    },
    load(id) {
      return id.startsWith(PREFIX) ? 'export default null\n' : null
    },
  }
}
