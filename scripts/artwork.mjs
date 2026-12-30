// Regenerates the artwork from src/ui/logo.ts and the running game: node scripts/artwork.mjs (npm run artwork).
// Needs Chrome or Playwright's headless Chromium. It starts its own dev server. See docs/artwork.md.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'
import { ICON, LOGO } from '../src/ui/logo.ts'

const ROOT = resolve(import.meta.dirname, '..')
const OUT = join(ROOT, 'public/assets')
const BG = '#12382c'
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
for (const d of [join(OUT, 'ui'), join(OUT, 'img'), join(ROOT, 'brand')]) mkdirSync(d, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'artwork-'))
const chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
const done = (code = 0) => { chrome.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true, maxRetries: 4 }); process.exit(code) }
for (let t = 0; !existsSync(join(profile, 'DevToolsActivePort')) || !readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').includes('\n'); t++) {
  if (t > 100) throw new Error('Chrome did not start')
  await new Promise(r => setTimeout(r, 100))
}
const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data)
  if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const run = async (expression) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}
const shot = async (file, format = 'png', quality) => writeFileSync(resolve(OUT, file), Buffer.from((await send('Page.captureScreenshot', { format, quality, fromSurface: true })).data, 'base64'))
const page = async (html, width, height, transparent = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {})
  const file = join(profile, 'page.html') // a scene is too big for a data: address
  writeFileSync(file, '<!doctype html><meta charset="utf-8">' + html)
  await send('Page.navigate', { url: 'file://' + file })
  await sleep(500)
  await run('document.fonts.ready.then(() => 1)'); await sleep(200)
}
await send('Runtime.enable'); await send('Page.enable')
const face = `@font-face{font-family:Barlow;font-weight:900;font-style:italic;src:url(data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules/@fontsource/barlow/files/barlow-latin-900-italic.woff2')).toString('base64')})}`

// 1. Icons: a monster truck on top of somebody's car, and the flag, on the brand background, square and full-bleed (iOS and Android apply their own corner masks).
for (const [file, size, fill] of [['favicon-32', 32, 1], ['apple-touch-icon', 180, 0.86], ['icon-192', 192, 0.86], ['icon-512', 512, 0.86]]) {
  await page(`<body style="margin:0;background:${BG};display:grid;place-items:center;height:100vh"><svg style="width:${fill * 100}%" viewBox="-22 -38 316 262">${ICON}</svg>`, size, size)
  await shot(`ui/${file}.png`)
}
// 2. Logo: the title lockup, on its own and transparent.
await page(`<style>${face}body{margin:0}svg{display:block;width:100vw}</style>${LOGO}`, 1500, 906, true)
await shot('ui/logo.webp', 'webp', 90)
// 3. The game itself, posed: Nibbles over the ice cream vans at Shore Thing. On its own, then as the social card with the logo over it.
const server = await createServer({ root: ROOT, logLevel: 'warn', server: { port: 0, hmr: false } })
await server.listen()
const capture = async (file, format, width, height, logo, view) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `http://localhost:${server.httpServer.address().port}/` })
  for (let t = 0; !(await run('!!window.game && !document.getElementById("splash")')); t++) { if (t > 80) throw new Error('The game did not load'); await sleep(250) }
  await run(`(async () => {
    game.hold(); game.ui.choice.stage = 3; game.ui.choice.car = 3; game.ui.paints[3] = 5; game.start(); game.hold(); game.ui.root.style.display = 'none'; document.querySelector('.haze').style.opacity = 0.25
    const { show, view, world, puffs } = game, { car, stage } = show, row = stage.junk.filter(j => j.kind === 'icecream' && !j.prize), mid = row[1], out = ${JSON.stringify(view)}.facing, sin = Math.sin(out), cos = Math.cos(out)
    // Metres to the right of the middle van, and towards the camera.
    const place = (right, along) => [mid.x + sin * along + cos * right, mid.z + cos * along - sin * right]
    row[2].high = 0.75; row[2].hit = true
    const [x, z] = place(1.6, 0.6)
    car.reset(x, z, out - 0.95); Object.assign(car, { v: 20, y: 4.3, height: 4.3, air: 1, tilt: 0.2, bank: 0.2, throttle: 1, steer: 0.6 })
    const colours = [0x4fe3b4, 0xfff6e4, 0xffbe3d, 0xff6fa0, 0xd8352c]
    for (let k = 0; k < 110; k++) { const [u, w] = place((Math.random() - 0.5) * 34, (Math.random() - 0.7) * 26); puffs.add(u, 3 + Math.random() * 11, w, colours[k % 5], 0.12 + Math.random() * 0.12, 9, 0, 0, 0) }
    for (let k = 0; k < 40; k++) puffs.add(row[2].x + (Math.random() - 0.5) * 6, 0.8 + Math.random() * 1.8, row[2].z + (Math.random() - 0.5) * 6, [0xf6dfae, 0xfdf6e6, 0xf7cdd6, 0xd39a55][k % 4], 0.1 + Math.random() * (k % 4 ? 0.2 : 0.7), 9, 0, 0, 0)
    puffs.update(1 / 600); for (let k = 0; k < 60; k++) game.truck.update(car, 1 / 60, k / 60)
    const { right, along, up, lookRight, lookAlong, lookUp, fov } = ${JSON.stringify(view)}, [cx, cz] = place(right, along), [lx, lz] = place(lookRight, lookAlong), eye = view.camera
    view.update = () => { view.heading = out + Math.PI; view.ahead.set(-sin, 0, -cos); view.focus.set(lx, 0, lz); view.reach = 40; eye.fov = fov; eye.updateProjectionMatrix(); eye.position.set(cx, up, cz); eye.lookAt(lx, lookUp, lz) }
    view.update(); world.update(1.3, 1); game.ratio = 2
    game.resize()
    ${logo ? `const el = document.createElement('div'); el.innerHTML = ${JSON.stringify(LOGO)}; el.style.cssText = 'position:absolute;left:3.5%;top:50%;translate:0 -50%;width:50%;filter:drop-shadow(0 8px 0 #0004)'; document.getElementById('app').append(el)` : ''}
  })()`)
  await sleep(300); await shot(file, format, 88)
}
await capture(join(ROOT, 'brand/artwork.webp'), 'webp', 2400, 1200, false, { facing: 3.6, right: -4, along: 19, up: 2.2, lookRight: -3.2, lookAlong: 0, lookUp: 3.5, fov: 34 })
await capture('img/og-image.jpg', 'jpeg', 1200, 630, true, { facing: 3.6, right: -4, along: 19, up: 2.2, lookRight: -3, lookAlong: 0, lookUp: 3.4, fov: 36 })
await server.close(); ws.close()
done()
