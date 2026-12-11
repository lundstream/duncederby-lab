import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { serverOnly } from './src/build/server-only.ts'
import { profilePlugin } from './src/profile/vite/profile-plugin.ts'

const root = fileURLToPath(new URL('.', import.meta.url))
// The dev server forwards API calls to the Fastify server started by `npm run dev`.
const apiTarget = `http://127.0.0.1:${process.env.PORT ?? '8091'}`

export default defineConfig({
  plugins: [serverOnly(), profilePlugin()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: { '/api': apiTarget, '/healthz': apiTarget },
  },
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: {
        main: `${root}index.html`,
        stats: `${root}stats/index.html`,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'experiments/**/*.test.ts', 'scripts/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/*.e2e.test.ts'],
    passWithNoTests: true,
  },
})
