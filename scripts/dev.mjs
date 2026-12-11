// `npm run dev`: the Fastify server (restarts on change) and the Vite dev server side by side.
// Open http://localhost:5173. Vite forwards /api to the server on PORT (default 8091).
import { spawn } from 'node:child_process'

const children = []
const run = (cmd, args, env = {}) => {
  const child = spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } })
  children.push(child)
  child.on('exit', (code) => {
    for (const c of children) if (c !== child) c.kill()
    process.exit(code ?? 0)
  })
}

run('node', ['--watch', '--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'src/server/main.ts'], {
  LAB_DEV: '1',
})
run('npx', ['vite'])

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const c of children) c.kill()
  })
}
