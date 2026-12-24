/**
 * Photographs the 3D model of every piece in the decorate menu, for its tile:
 * public/plans/pieces/<kind>.webp. Output is committed; not part of the build.
 * Run again after adding a piece or changing how one looks.
 *
 *   pnpm run dev                                  (in another terminal)
 *   node scripts/make-piece-pictures.mjs [kind ...]
 *
 * Needs Google Chrome and `cwebp`. CHROME and BASE override where they are.
 */
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.BASE ?? 'http://localhost:5173'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const OUT = fileURLToPath(new URL('../public/plans/pieces/', import.meta.url))
const SIZE = 384

const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const dir = mkdtempSync(join(tmpdir(), 'pieces-'))
const port = 9300 + (process.pid % 500)
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })

try {
  let page
  for (let i = 0; i < 40 && !page; i++) {
    await pause(250)
    page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((all) => all.find((t) => t.type === 'page')).catch(() => undefined)
  }
  if (!page) throw new Error('Chrome did not start')
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((open) => socket.addEventListener('open', open))
  let last = 0
  const waiting = new Map()
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data)
    waiting.get(id)?.({ ...result, error })
    waiting.delete(id)
  })
  const send = (method, params = {}) => new Promise((done) => {
    waiting.set(++last, done)
    socket.send(JSON.stringify({ id: last, method, params }))
  })
  const run = async (code) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? 'page error')
    return result.value
  }

  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: SIZE, height: SIZE, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `${BASE}/scripts/piece-studio.html` })
  for (let i = 0; !(await run('return Boolean(window.show)')); i++) {
    if (i > 100) throw new Error('the studio did not open')
    await pause(300)
  }
  const wanted = process.argv.slice(2)
  // A floor void is a hole: there is nothing to photograph.
  const kinds = (await run(`return (await import('/src/drawing/fixtures.ts')).FIXTURE_CATALOG.map((f) => f.kind)`))
    .filter((kind) => kind !== 'floorVoid' && (!wanted.length || wanted.includes(kind)))
  mkdirSync(OUT, { recursive: true })
  // Once round first, so every surface has its photograph by the second time.
  for (const kind of kinds) {
    await run(`window.show('${kind}')`)
    await pause(150)
  }
  await pause(2500)
  let total = 0
  for (const kind of kinds) {
    await run(`window.show('${kind}')`)
    await pause(700)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    const png = join(dir, `${kind}.png`)
    writeFileSync(png, Buffer.from(data, 'base64'))
    const out = join(OUT, `${kind}.webp`)
    execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '192', '192', png, '-o', out])
    total += statSync(out).size
  }
  console.log(kinds.length, 'pictures,', Math.round(total / 1024), 'kB')
  socket.close()
} finally {
  chrome.kill()
  await pause(400)
  rmSync(dir, { recursive: true, force: true })
}
