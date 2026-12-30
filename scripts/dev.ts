// Starts the pages and the server part together. Ctrl+C stops both.
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync } from 'node:fs'

mkdirSync('dist', { recursive: true }) // Wrangler wants the folder, even before the first build.
const running: ChildProcess[] = []
const stop = () => running.forEach((p) => p.kill())
const start = (file: string, ...args: string[]) => {
  const p = spawn(process.execPath, [file, ...args], { stdio: 'inherit', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } })
  p.on('exit', (code) => { stop(); process.exit(code ?? 0) })
  running.push(p)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

start('node_modules/wrangler/bin/wrangler.js', 'dev', '--local', '--ip', '127.0.0.1', '--port', '5190', '--inspector-port', '6190', '--show-interactive-dev-session=false', '--log-level', 'warn')
// The pages open only when the server part answers.
while (!(await fetch('http://127.0.0.1:5190/api/catalog').then((r) => r.ok, () => false))) await new Promise((done) => setTimeout(done, 300))
start('node_modules/vite/bin/vite.js')
