/**
 * Photographs every sample house in the 3D view, for its card in the plan
 * gallery: public/plans/previews/<id>.webp. The house is turned so its door and
 * windows face the camera; what opens in the editor is not turned. Output is committed; not part of
 * the build. Run again after changing a sample or how the 3D view looks.
 *
 *   pnpm run dev                                  (in another terminal)
 *   node scripts/make-plan-previews.mjs [id ...]
 *
 * Needs Google Chrome and `cwebp`. CHROME and BASE override where they are.
 */
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.BASE ?? 'http://localhost:5173'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const OUT = fileURLToPath(new URL('../public/plans/previews/', import.meta.url))
/** Goes into each picture's address, so a browser holding the old one fetches the new. */
const VERSIONS = fileURLToPath(new URL('../src/drawing/previewVersions.json', import.meta.url))
const HEADER = 48
const [W, H] = [960, 640]
/** Wheel notches closer than the opening camera. */
const CLOSER = { 'modern-two-storey-10x9': 0, 'japanese-two-storey-10x8': 1, 'timber-loft-7x9': 2, 'tropical-pool-14x13': 2, 'small-porch-4x6': 1, 'small-porch-8x6': 2, 'small-porch-4x9': 3 }
/** Quarter turns for a house whose best side the count of openings gets wrong. */
const TURNS = { 'modern-two-storey-10x9': 0, 'japanese-two-storey-10x8': 0, 'timber-loft-7x9': 0, 'tropical-pool-14x13': 0, 'small-porch-4x6': 0, 'small-porch-8x6': 0, 'small-porch-4x9': 0 }

const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const dir = mkdtempSync(join(tmpdir(), 'previews-'))
// By process, so two runs side by side never share a browser.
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
  const until = async (code) => {
    for (let i = 0; i < 150; i++) {
      if (await run(`return Boolean(${code})`)) return
      await pause(300)
    }
    throw new Error(`timed out: ${code}`)
  }

  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H + HEADER, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `${BASE}/design` })
  await until(`document.querySelector('svg[viewBox]')`)
  // Every sample goes in as a saved plan of this throwaway browser, turned.
  const jobs = await run(`
    const { PLAN_TEMPLATES, templateFloors } = await import('/src/drawing/templates.ts')
    const { DEFAULT_FINISH } = await import('/src/drawing/houseStyle.ts')
    const { parsePlanFile } = await import('/src/drawing/planFile.ts')
    const { planRepository } = await import('/src/plans/localStorageRepository.ts')
    const { findRooms } = await import('/src/drawing/rooms.ts')
    const { buildBuilding3D } = await import('/src/drawing/building3d.ts')
    const files = await (await fetch('/plans/manifest.json')).json()
    const all = PLAN_TEMPLATES.map((t) => ({ id: t.id, floors: templateFloors(t), finish: t.finish }))
    for (const file of files) {
      const plan = parsePlanFile(await (await fetch('/plans/' + file)).json(), file)
      all.push({ id: file.replace(/\\.json$/, ''), floors: plan.floors ?? [plan.state] })
    }
    const wanted = ${JSON.stringify(process.argv.slice(2))}
    const turns = ${JSON.stringify(TURNS)}
    const quarter = (f) => ({
      ...f,
      nodes: Object.fromEntries(Object.entries(f.nodes).map(([k, n]) => [k, { ...n, x: -n.y, y: n.x }])),
      fixtures: f.fixtures.map((x) => ({ ...x, x: -x.y, y: x.x, rotation: x.rotation + Math.PI / 2 })),
      roomLabels: f.roomLabels.map((l) => ({ ...l, x: -l.y, y: l.x })),
    })
    const jobs = []
    for (const { id, floors, finish } of all) {
      if (wanted.length && !wanted.includes(id)) continue
      let [best, high, turned] = [0, -1, floors]
      for (let k = 0; k < 4; k++, turned = turned.map(quarter)) {
        const plans = turned.map((state) => { const { rooms, exteriorWallIds } = findRooms(state); return { state, rooms, exteriorWallIds } })
        // The camera stands off the +x +z corner, nearer square on to +z.
        const score = buildBuilding3D(plans).openings.filter((o) => o.exterior && o.outward)
          .reduce((sum, o) => sum + o.width * (o.kind === 'door' ? 5 : 1) * Math.max(0, o.outward.z * 1.4 + o.outward.x), 0)
        if (id in turns ? k === turns[id] : score > high + 0.01) [best, high] = [k, score]
      }
      let final = floors
      for (let k = 0; k < best; k++) final = final.map(quarter)
      const plan = crypto.randomUUID()
      await planRepository.save({ id: plan, name: id, floors: final, options: { ...DEFAULT_FINISH, ...finish, night: false } })
      jobs.push({ id, plan })
    }
    return jobs`)

  mkdirSync(OUT, { recursive: true })
  for (const { id, plan } of jobs) {
    await send('Page.navigate', { url: `${BASE}/design/${plan}` })
    await pause(600)
    await until(`document.querySelector('button[value=three]')`)
    await run(`document.querySelector('button[value=three]').click()`)
    await until(`document.querySelector('canvas') && !document.querySelector('[role=status],.MuiCircularProgress-root')`)
    await run(`
      const css = document.createElement('style')
      css.textContent = 'body *{visibility:hidden!important} canvas{visibility:visible!important}'
      document.head.append(css)
      const canvas = document.querySelector('canvas')
      for (let i = 0; i < ${CLOSER[id] ?? 2}; i++) {
        canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }))
        await new Promise((r) => setTimeout(r, 80))
      }`)
    await pause(3500) // photographs of the surfaces, and the camera settling
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: HEADER, width: W, height: H, scale: 1 } })
    const png = join(dir, `${id}.png`)
    writeFileSync(png, Buffer.from(data, 'base64'))
    execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', '480', '320', png, '-o', join(OUT, `${id}.webp`)])
    console.log(id, Math.round(readFileSync(join(OUT, `${id}.webp`)).length / 1024), 'kB')
  }
  const versions = Object.fromEntries(
    readdirSync(OUT).filter((name) => name.endsWith('.webp')).sort()
      .map((name) => [name.slice(0, -5), createHash('sha1').update(readFileSync(join(OUT, name))).digest('hex').slice(0, 8)]),
  )
  writeFileSync(VERSIONS, `${JSON.stringify(versions, null, 2)}\n`)
  socket.close()
} finally {
  chrome.kill()
  await pause(400)
  rmSync(dir, { recursive: true, force: true })
}
