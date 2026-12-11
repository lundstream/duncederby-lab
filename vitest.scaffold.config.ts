import { defineConfig } from 'vitest/config'

// `npm run test:scaffold`: the end-to-end test of `npm run new-experiment` (slow, needs a browser).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['scripts/**/*.e2e.test.ts'],
    testTimeout: 300_000,
    hookTimeout: 120_000,
  },
})
