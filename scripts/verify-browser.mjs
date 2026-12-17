import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { audit, layout } from './accessibility.mjs'
import { checkControls } from './check-controls.mjs'
import { productionMount, checkCalendarAndReserve, checkTachymeter, controlledTime, frames } from './check-pages.mjs'

const destination = 'screenshots'
const logs = '.verification/v2'
const test = process.argv[2]
assert.ok([undefined, '--gallery', '--controls', '--clock', '--opening', '--startup'].includes(test), 'Unknown verification mode')
await Promise.all([destination, logs].map(dir => mkdir(dir, { recursive: true })))
const server = await productionMount()
const report = { browser: '', images: {}, audits: {}, errors: [], warnings: [] }
let browser

async function open(width = 1440, height = 900, { controlled = false, reduced = false, missing = false,
  noWorker = false, probeMaps = false, scale, realtime = false, beforeLive, stalledImage = false } = {}) {
  const mobile = width < 600
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: scale ?? (mobile ? 2 : 1),
    timezoneId: 'Australia/Sydney', reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  page.setDefaultTimeout(30000)
  page.on('pageerror', e => report.errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') report.errors.push(m.text())
    if (m.type() === 'warning' && !report.warnings.includes(m.text())) report.warnings.push(m.text())
  })
  page.on('requestfailed', req => report.errors.push('Failed ' + req.url()))
  page.on('request', req => {
    if (!req.url().startsWith(server.url) && !req.url().startsWith('data:')) report.errors.push('External ' + req.url())
  })
  if (controlled) {
    await page.clock.setFixedTime(new Date('2026-08-18T10:08:36.062+10:00'))
    await page.addInitScript(controlledTime)
  } else if (!realtime) {
    // Deterministic date-setting assertions. Leave performance, timers and RAF native.
    await page.addInitScript(() => {
      const NativeDate = Date
      window.Date = class extends NativeDate {
        constructor(...args) { super(...(args.length ? args : [NativeDate.parse('2026-08-18T10:08:36.062+10:00')])) }
      }
    })
  }
  if (realtime) await page.addInitScript(() => {
    window.timings = {}
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (entry.identifier === 'watch-preview') {
        window.timings.paintMs = Math.round(entry.paintTime || entry.renderTime)
        window.timings.previewMs = Math.round(entry.renderTime)
      }
    }).observe({ type: 'element', buffered: true })
    const observer = new MutationObserver(() => {
      if (document.querySelector('.stage:not([data-opening])')) {
        window.timings.controlsMs ??= Math.round(performance.now())
      }
      if (document.querySelector('[data-phase="live"]')) {
        observer.disconnect()
        window.timings.liveMs = Math.round(performance.now())
        requestAnimationFrame(() => { window.timings.nextFrameMs = Math.round(performance.now()) })
      }
    })
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-phase', 'data-opening'] })
  })
  if (stalledImage) await page.addInitScript(() => {
    HTMLImageElement.prototype.decode = () => new Promise(() => {})
  })
  if (noWorker) await page.addInitScript(() => { window.Worker = undefined })
  if (probeMaps) await page.addInitScript(() => {
    // Fingerprint the bytes entering WebGL, independent of GPU rounding in
    // the final composite. Include both 512 and 1024 square RGBA textures.
    window.uploads = []
    const gl = WebGL2RenderingContext.prototype
    for (const name of ['texSubImage2D', 'texImage2D']) {
      const send = gl[name]
      gl[name] = function (...args) {
        const bytes = args.find(v => v instanceof Uint8Array && (v.length === 2 ** 20 || v.length === 2 ** 22))
        if (bytes) window.uploads.push(crypto.subtle.digest('SHA-256', bytes).then(hash =>
          [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('')))
        return send.apply(this, args)
      }
    }
  })
  if (missing === 'float') await page.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype.getExtension
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      return name === 'EXT_color_buffer_float' ? null : original.call(this, name)
    }
  })
  else if (missing) await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...opts) {
      return kind === 'webgl2' ? null : original.call(this, kind, ...opts)
    }
  })
  const workers = []
  page.on('worker', worker => workers.push(worker.url()))
  let expected = 'Studio'
  if (beforeLive) {
    // Hold the real WebGL module until the user has made a selection.
    const gate = Promise.withResolvers()
    await page.route('**/runtime-*.js', async route => {
      await gate.promise
      await route.continue()
    })
    try {
      await page.goto(server.url, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('[data-phase="loading"] .opening')
      expected = await beforeLive(page)
    } finally { gate.resolve() }
  } else await page.goto(server.url)
  await page.waitForSelector(missing ? '[data-phase="missing"]' :
    '[data-phase="live"] canvas[data-camera="' + expected + '"]')
  assert.match(await page.title(), /CALIBRE 01/)
  if (!missing) {
    assert.equal(workers.length, noWorker ? 0 : 2, 'Local surface workers')
    for (const url of workers) assert.ok(url.startsWith(server.url))
  }
  if (!missing && !report.webgl) {
    report.webgl = await page.evaluate(() => {
      const canvas = document.querySelector('.watch'), gl = canvas.getContext('webgl2')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        version: gl.getParameter(gl.VERSION), hdr: !!gl.getExtension('EXT_color_buffer_float'),
        samples: Number(canvas.dataset.samples),
      }
    })
    console.log('Chrome', report.browser, report.webgl)
    assert.ok(report.webgl.hdr && report.webgl.samples > 0)
    assert.doesNotMatch(report.webgl.renderer, /SwiftShader|llvmpipe/i)
  }
  return page
}

// The two transient loading images are photographs of our own default WebGL
// frame, with the UI removed. They are never sampled by any 3D material.
async function opening() {
  await mkdir('src/assets', { recursive: true })
  for (const [name, w, h, scale] of [['wide', 1920, 900, 1.44], ['tall', 390, 844, 2]]) {
    const page = await open(w, h, { controlled: true, scale })
    await page.addStyleTag({ content: 'header,footer,aside,.restore,.callout,.stage::after {display:none !important}' })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const session = await page.context().newCDPSession(page)
    const { data } = await session.send('Page.captureScreenshot', { format: 'webp', quality: 94, fromSurface: true })
    const bytes = Buffer.from(data, 'base64')
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
    assert.ok(bytes.length > 30000)
    await writeFile('src/assets/opening-' + name + '.webp', bytes)
    console.log('Rendered', name, bytes.length, 'bytes')
    await page.close()
  }
}

async function startup() {
  report.startup = {}
  for (const [name, w, h] of [['coldChrome', 1440, 900], ['desktop', 1440, 900], ['phone', 390, 844]]) {
    const page = await open(w, h, { realtime: true })
    await page.waitForFunction(() => window.timings.nextFrameMs > 0)
    const result = await page.evaluate(() => ({
      ...window.timings,
      previews: performance.getEntriesByType('resource').filter(e => e.name.includes('.webp')).map(e => e.name.split('/').at(-1)),
    }))
    console.log(name, result)
    assert.equal(result.previews.length, 1)
    assert.ok(result.previewMs < result.liveMs)
    assert.ok(result.controlsMs <= result.liveMs)
    assert.equal(await page.locator('.opening').count(), 0)
    report.startup[name] = result
    await page.close()
  }
  const delayed = await open(960, 680, { stalledImage: true })
  assert.ok(await delayed.getByLabel('Strap').isVisible())
  assert.equal(await delayed.locator('.opening').count(), 0)
  report.stalledImageRecovered = true
  await delayed.close()
}

async function capture(page, name, view) {
  await page.waitForSelector('canvas[data-camera="' + view + '"]')
  await page.locator('h1').hover()
  await page.locator('.callout').waitFor({ state: 'hidden' })
  await layout(page)
  await audit(page, name, report)
  const png = await page.screenshot({ path: destination + '/' + name + '.png', scale: 'css' })
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20)
  assert.deepEqual({ width, height }, page.viewportSize())
  assert.ok(png.length > width * height * .1, name + ' unusually small frame')
  assert.equal(await page.evaluate(() => document.querySelector('.watch').getContext('webgl2').getError()), 0)
  assert.equal(await page.locator('.watch').getAttribute('data-ao'), 'on', 'GTAO required for proof ' + name)
  report.images[name] = { width, height, bytes: png.length, view }
  console.log(name, width, height, 'axe passed')
}

async function gallery() {
  const page = await open(1440, 900, { controlled: true })
  const press = async (key, count = 35) => { await page.keyboard.press(key); await frames(page, count) }
  await capture(page, 'studio-hero', 'Studio')
  await press('d')
  await checkTachymeter(page, report)
  await capture(page, 'dial-front', 'Dial')
  await press('r', 5)
  await page.keyboard.press('1')
  await press('l', 50)
  await capture(page, 'macro-escapement', 'Escapement')
  await press('f')
  await capture(page, 'caseback-3d', 'Caseback')
  await page.keyboard.press('3')
  await press('e')
  await capture(page, 'exploded-3d', 'Explode')
  await press('k')
  await capture(page, 'cutaway-3d', 'Studio')
  await page.keyboard.press('s')
  await press('n')
  await capture(page, 'lume-3d', 'Studio')
  await press('n')
  await page.getByLabel('Edition', { exact: true }).selectOption('1')
  await frames(page, 2)
  await capture(page, 'silver-3d', 'Studio')
  await page.getByLabel('Edition', { exact: true }).selectOption('2')
  await page.getByLabel('Strap').selectOption('Leather')
  await frames(page, 2)
  await capture(page, 'rose-3d', 'Studio')
  await page.close()
  const mobile = await open(390, 844, { controlled: true })
  await capture(mobile, 'mobile-390', 'Studio')
  await mobile.close()
}

try {
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome', headless: true,
    args: ['--enable-webgl', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
  })
  report.browser = browser.version()
  if (test === '--opening') await opening()
  if (!test || test === '--startup') await startup()
  if (!test || test === '--gallery') await gallery()
  if (!test || test === '--controls') await checkControls(open, report)
  if (!test || test === '--clock') await checkCalendarAndReserve(open, report)
  report.assets = server.check()
  assert.deepEqual(report.errors, [])
  console.log(Object.keys(report.audits).length + ' audits passed, zero console or network errors')
  report.passed = true
} finally {
  await browser?.close()
  await server.close()
  await writeFile(logs + '/' + (process.argv[2]?.slice(2) || 'report') + '.json', JSON.stringify(report, null, 2) + '\n')
  if (!report.passed) console.error('Browser verification incomplete', report.errors)
}
