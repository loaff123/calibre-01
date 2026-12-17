import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { once } from 'node:events'
import { extname } from 'node:path'

/** A strict Pages-style mount. Requests for /assets/... at the origin root fail. */
export async function productionMount() {
  const mount = '/calibre-01/'
  const types = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp' }
  const assets = new Map()
  const add = async (url, path) => assets.set(mount + url, {
    bytes: await readFile('dist/' + path), mime: types[extname(path)],
  })
  await add('', 'index.html')
  for (const file of await readdir('dist/assets')) await add('assets/' + file, 'assets/' + file)
  const requests = new Set()
  const server = createServer((req, res) => {
    requests.add(req.url)
    const file = assets.get(req.url)
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': file.mime })
    res.end(file.bytes)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: 'http://127.0.0.1:' + server.address().port + mount,
    check() {
      for (const path of requests) assert.ok(assets.has(path), 'Unexpected request ' + path)
      for (const ext of ['.js', '.css']) assert.ok([...requests].some(path => path.endsWith(ext)))
      return [...requests]
    },
    async close() {
      const done = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await done
    },
  }
}

// Drive the original Instrument's RAF timestamps only. Native rendering,
// input dispatch, geometry, WebGL and every engine update continue to run.
export function controlledTime() {
  const request = requestAnimationFrame.bind(window)
  let virtual = 1000, last = -1
  window.advanceFrames = 0
  window.requestAnimationFrame = callback => request(now => {
    if (last !== now && window.advanceFrames > 0) {
      last = now
      virtual += 50
      window.advanceFrames--
    }
    callback(virtual)
  })
}

export async function frames(page, count) {
  await page.evaluate(n => { window.advanceFrames = n }, count)
  await page.waitForFunction(() => window.advanceFrames === 0, null, { polling: 40 })
}

/** Locate the blue lance at 85% radius in a crop of the composited image.
 * The front view uses a 32° lens, 6.23 focus and 0.035 horizontal offset. */
export async function checkTachymeter(page, report) {
  await page.keyboard.press('t')
  await frames(page, 300)
  await page.keyboard.press('t')
  await frames(page, 6)
  const elapsed = await page.locator('.summary span').last().innerText()
  assert.equal(elapsed, '00:15.0')
  const { width, height } = page.viewportSize()
  const scale = height / (2 * Math.tan(16 * Math.PI / 180) * (6.23 + .074 - .304))
  const x = Math.round(width / 2 + (.85 - .035) * scale)
  const region = await page.screenshot({ clip: { x: x - 5, y: height / 2 - 24, width: 10, height: 48 }, scale: 'css' })
  const offset = await page.evaluate(async png => {
    const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(10, 48).getContext('2d')
    ctx.drawImage(bitmap, 0, 0)
    const { data } = ctx.getImageData(0, 0, 10, 48)
    let offset = 0, weight = 0
    for (let k = 0; k < data.length; k += 4) {
      const blue = Math.max(0, data[k + 2] - data[k] - 55)
      offset += blue * (Math.floor(k / 40) - 23.5)
      weight += blue
    }
    return weight ? offset / weight : null
  }, region.toString('base64'))
  assert.notEqual(offset, null, 'Blue hand tip was not detected in the dial image')
  const angle = 90 + Math.atan2(offset, .85 * scale) * 180 / Math.PI
  assert.ok(angle !== null && Math.abs(angle - 90) < .25, 'Expected the actual hand at 90°, found ' + angle)
  report.tachymeter = { elapsed, angle, unitsPerHour: Math.round(21600 / angle) }
  assert.equal(report.tachymeter.unitsPerHour, 240)
  console.log('15 seconds on the live instrument', report.tachymeter)
}

export async function checkCalendarAndReserve(open, report) {
  const page = await open(960, 680, { controlled: true, reduced: true })
  await page.locator('.summary').click()
  const time = () => page.locator('.time').innerText()
  for (const h of ['23', '11']) {
    await page.clock.setFixedTime(new Date('2026-01-31T' + h + ':59:40+11:00'))
    await page.locator('.sync').click()
    await page.keyboard.press('c')
    await page.keyboard.press('c')
    await page.getByLabel('Turn crown forward').click()
    assert.equal(await time(), h === '23' ? '00:04:40 · 1' : '12:04:40 · 31')
    await page.getByLabel('Turn crown back').click()
    assert.equal(await time(), h + ':59:40 · 31')
  }
  await page.keyboard.press('c')
  await page.keyboard.press('5')
  await page.keyboard.press('t')
  await frames(page, 735)
  assert.match(await page.locator('.summary').innerText(), /Stopped/)
  assert.equal(await page.locator('meter').getAttribute('value'), '0')
  const held = await page.locator('output').innerText()
  await frames(page, 5)
  assert.equal(await page.locator('output').innerText(), held)
  await page.keyboard.press('r')
  assert.equal(await page.locator('output').innerText(), '00:00.0')
  await page.keyboard.press('3')
  await page.keyboard.press('w')
  await frames(page, 5)
  assert.equal(await page.locator('meter').getAttribute('value'), '1.8')
  assert.notEqual(await page.locator('output').innerText(), '00:00.0')
  report.calendarAndReserve = { midnight: true, noon: true, depletedHours: 36.5, held, woundHours: 1.8 }
  await page.close()
}
