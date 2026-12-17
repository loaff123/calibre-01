import assert from 'node:assert/strict'
import { audit, layout } from './accessibility.mjs'
import { frames } from './check-pages.mjs'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const camera = (page, view) => page.waitForSelector('canvas[data-camera="' + view + '"]')
const expectText = (page, selector, value) => page.waitForFunction(([css, part]) =>
  document.querySelector(css)?.textContent.includes(part), [selector, value], { timeout: 3500 })
async function slide(page, name, value) {
  const input = page.getByRole('slider', { name, exact: true })
  await input.focus()
  await input.press('Home')
  if (value === 100) await input.press('End')
  else for (let i = 0; i < value; i += 10) await input.press('PageUp')
  assert.equal(await input.inputValue(), String(value))
}
async function rate(page) {
  return page.evaluate(async () => {
    const times = []
    for (let i = 0; i <= 90; i++) times.push(await new Promise(requestAnimationFrame))
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b)
    const canvas = document.querySelector('.watch')
    return {
      fps: Math.round(900000 / (times[90] - times[0])) / 10,
      medianMs: Number(gaps[45].toFixed(2)), p95Ms: Number(gaps[85].toFixed(2)),
      buffer: [canvas.width, canvas.height], ao: canvas.dataset.ao,
    }
  })
}

async function physical(page, report) {
  const key = k => page.keyboard.press(k)
  await key('d')
  await camera(page, 'Dial')
  await page.locator('.summary').click()
  await audit(page, 'instruments', report)
  const { mouse } = page
  await mouse.move(1020, 272)
  await expectText(page, '.callout', 'Start / stop')
  await mouse.click(1020, 272)
  await button(page, 'Flyback').waitFor({ timeout: 3000 })
  await page.waitForTimeout(600)
  assert.notEqual(await page.locator('output').innerText(), '00:00.0')
  await mouse.click(1020, 628)
  await expectText(page, 'output', '00:00.')
  await mouse.click(1020, 272)
  await button(page, 'Start').waitFor({ timeout: 3000 })
  await mouse.click(1020, 628)
  await expectText(page, 'output', '00:00.0')
  await mouse.move(1054, 450)
  await expectText(page, '.callout', 'Wind mainspring')
  await mouse.wheel(0, -100)
  await page.waitForFunction(() => document.querySelector('meter').value === 38.3)
  await mouse.click(1054, 450)
  await expectText(page, '.callout', 'Set date')
  await page.waitForTimeout(210)
  await mouse.move(1066, 450)
  await mouse.wheel(0, -100)
  await expectText(page, '.time', '· 19')
  await mouse.down()
  await mouse.move(1066, 422, { steps: 6 })
  await mouse.up()
  await expectText(page, '.time', '· 21')
  await mouse.click(1066, 450)
  await expectText(page, '.summary', 'Hacked')
  await page.waitForTimeout(220)
  await mouse.move(1080, 450)
  await mouse.wheel(0, 100)
  await expectText(page, '.time', '10:03')
  await mouse.click(1080, 450)
  await expectText(page, '.callout', 'Wind mainspring')
  await mouse.move(1170, 450)
  await button(page, 'Crown position 1 Date').click()
  await button(page, 'Crown position 1 Date').focus()
  await key('ArrowDown')
  await expectText(page, '.time', '· 20')
  await button(page, 'Crown position 2 Time').click()
  await button(page, 'Turn crown forward').click()
  await expectText(page, '.time', '10:08')
  await button(page, 'Crown position 0 Wind').click()
  await button(page, 'Wind').click()
  await page.waitForFunction(() => document.querySelector('meter').value === 40.1)
  await button(page, 'Start').click()
  await button(page, 'Flyback').click()
  await button(page, 'Stop').click()
  await button(page, 'Reset').click()
  await button(page, 'Sync time').click()
  await expectText(page, '.time', '· 18')
  await key('Escape')
  assert.equal(await page.locator('.summary').getAttribute('aria-expanded'), 'false')
  report.physical = ['start', 'stop', 'flyback', 'reset', 'wheel', 'drag', 'crown 0/1/2', 'wind', 'sync']
  console.log('Physical pushers, crown wheel and drag, and instrument controls passed')
}

async function shortcuts(page, report) {
  const key = k => page.keyboard.press(k)
  await page.locator('.watch').focus()
  await key('Space')
  await page.locator('.summary .timing').waitFor()
  await key('t')
  await key('r')
  await expectText(page, '.summary', '00:00.0')
  await key('w')
  await expectText(page, '.summary', '41.9')
  for (let i = 0; i < 3; i++) await key('c')
  await expectText(page, '.summary', '28,800 vph')
  for (const [i, speed] of ['0.05', '0.25', '1', '60', '3600'].entries()) {
    await key(String(i + 1))
    assert.equal(await page.getByLabel('Speed').inputValue(), speed)
  }
  await key('3')
  await button(page, 'Pause').click()
  await expectText(page, '.summary', 'Paused')
  await button(page, 'Resume').click()
  await key('n')
  assert.equal(await button(page, 'Night lume').getAttribute('aria-pressed'), 'true')
  await key('n')
  await key('m')
  await page.waitForSelector('[aria-label="Sound"][aria-pressed="true"]')
  await key('t')
  await page.waitForTimeout(250)
  await key('t')
  await key('r')
  await key('m')
  await page.waitForSelector('[aria-label="Sound"][aria-pressed="false"]')
  assert.equal(await page.locator('.audio-error').count(), 0)
  await key('?')
  await page.locator('dialog[open]').waitFor()
  await audit(page, 'shortcuts', report)
  await key('Escape')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await key('h')
  await button(page, 'Show controls').waitFor()
  assert.equal(await page.locator('header, footer, aside').count(), 0)
  await audit(page, 'clean', report)
  await key('Escape')
  await button(page, 'Clean view').click()
  await button(page, 'Show controls').click()
  await page.getByLabel('Strap').selectOption('Head')
  assert.equal(await page.getByLabel('Strap').inputValue(), 'Head')
  await page.getByLabel('Strap').selectOption('Bracelet')
  report.shortcuts = true
  console.log('Keyboard, sound, pause, head only, clean view and modal passed')
}

async function orbit(page, report) {
  const { mouse } = page
  // One complete revolution, verifying the physical 2 o'clock actuator
  // reappears first on the left, then on the right. No camera test API.
  await page.keyboard.press('d')
  await camera(page, 'Dial')
  for (const [x, y] of [[410, 266], [1020, 272]]) {
    await mouse.move(22, 432)
    await mouse.down()
    await mouse.move(22 + 450 / .65, 432, { steps: 14 })
    await mouse.up()
    await camera(page, 'manual')
    await page.evaluate(async () => {
      for (let step = 0; step < 115; ++step) await new Promise(requestAnimationFrame)
    })
    await mouse.move(x, y)
    await expectText(page, '.callout', 'Start / stop')
  }
  report.revolution = true
  await page.keyboard.press('f')
  await camera(page, 'moving')
  await mouse.move(680, 430)
  await mouse.down()
  await mouse.move(900, 505, { steps: 9 })
  await mouse.up()
  await camera(page, 'manual')
  await mouse.wheel(0, -380)
  await page.waitForTimeout(180)
  const before = await page.screenshot()
  await page.locator('.watch').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('+')
  await page.waitForTimeout(350)
  assert.equal(await page.locator('.watch').getAttribute('data-camera'), 'manual')
  assert.ok(!(await page.screenshot()).equals(before), 'Orbit should change the image')
  await page.keyboard.press('l')
  await camera(page, 'Escapement')
  report.fps.escapement = await rate(page)
  await mouse.move(564, 490)
  await expectText(page, '.callout', 'Balance')
  await mouse.move(970, 278)
  await expectText(page, '.callout', 'Swiss Lever')
  await page.keyboard.press('f')
  await camera(page, 'Caseback')
  await mouse.move(597, 360)
  await expectText(page, '.callout', 'Column Wheel')
  await button(page, 'Explode').click()
  await camera(page, 'Explode')
  report.fps.explode = await rate(page)
  await mouse.move(320, 430)
  await mouse.down()
  await mouse.move(1190, 380, { steps: 20 })
  await mouse.up()
  await camera(page, 'manual')
  await slide(page, 'Explode', 40)
  await camera(page, 'manual')
  await page.keyboard.press('s')
  await camera(page, 'Studio')
  await slide(page, 'Dial cutaway', 60)
  await slide(page, 'Explode', 30)
  await camera(page, 'Studio')
  await page.keyboard.press('d')
  await camera(page, 'Dial')
  await mouse.dblclick(711, 452)
  await camera(page, 'manual')
  await page.keyboard.press('s')
  await camera(page, 'Studio')
  report.orbit = true
  console.log('Orbit interruption, zoom, two continuous sliders and real part raycasts passed', report.fps)
}

async function phone(open, report) {
  const page = await open(390, 844, { reduced: true })
  await button(page, 'Dial').tap()
  await camera(page, 'Dial')
  await page.touchscreen.tap(336, 311)
  await page.locator('.summary .timing').waitFor({ timeout: 3500 })
  await page.touchscreen.tap(336, 311)
  await page.locator('.summary .timing').waitFor({ state: 'detached', timeout: 3500 })
  await page.touchscreen.tap(336, 478)
  await expectText(page, '.summary', '00:00.0')
  await page.touchscreen.tap(353, 394)
  await page.locator('.summary').tap()
  assert.equal(await button(page, 'Crown position 1 Date').getAttribute('aria-pressed'), 'true')
  await audit(page, 'touch drawer', report)
  await page.locator('.summary').tap()
  await button(page, 'Shortcuts').tap()
  await audit(page, 'phone shortcuts', report)
  await page.keyboard.press('Escape')
  await button(page, 'Explode').tap()
  await camera(page, 'Explode')
  await audit(page, 'phone exploded', report)
  await button(page, 'Studio').tap()
  await camera(page, 'Studio')
  report.touch = true
  report.layouts = []
  for (const [width, height] of [[320, 568], [360, 740], [375, 812], [390, 844], [415, 915],
    [600, 800], [768, 1024], [820, 1024], [568, 320], [667, 375], [844, 390], [825, 610], [826, 610],
    [925, 680], [926, 680], [1024, 768], [1111, 724], [1280, 720], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(w => Math.abs(innerWidth - w) <= 1, width)
    await layout(page)
    report.layouts.push([width, height])
  }
  await page.close()
  console.log('Touch controls, reduced motion and', report.layouts.length, 'viewport checks passed')
}

async function earlyReveal(open, report) {
  const page = await open(1440, 900, {
    controlled: true,
    beforeLive: async p => {
      await p.getByLabel('Edition', { exact: true }).selectOption('2')
      await p.getByLabel('Strap').selectOption('Leather')
      await button(p, 'Explode').click()
      await p.keyboard.press('c')
      await p.keyboard.press('t')
      await audit(p, 'preparing 3D', report)
      return 'Explode'
    },
  })
  assert.equal(await page.getByRole('slider', { name: 'Explode' }).inputValue(), '100')
  assert.equal(await page.getByLabel('Edition', { exact: true }).inputValue(), '2')
  assert.equal(await page.getByLabel('Strap').inputValue(), 'Leather')
  assert.equal(await page.locator('.summary .timing').count(), 1)
  await audit(page, 'opening exploded', report)
  await page.locator('.summary').click()
  assert.equal(await button(page, 'Crown position 1 Date').getAttribute('aria-pressed'), 'true')
  await page.close()
  report.earlyReveal = true
  console.log('Preselected explosion, strap, edition, crown and timer passed on the first live frame')
}

async function recovery(open, report) {
  const page = await open(960, 680, { reduced: true })
  await page.getByLabel('Edition', { exact: true }).selectOption('2')
  await page.keyboard.press('c')
  await page.keyboard.press('f')
  await camera(page, 'Caseback')
  await page.evaluate(() => {
    const gl = document.querySelector('.watch').getContext('webgl2')
    window.contextTest = gl.getExtension('WEBGL_lose_context')
    window.contextTest.loseContext()
  })
  await page.waitForSelector('[data-phase="lost"]')
  await audit(page, 'interrupted graphics', report)
  await page.evaluate(() => window.contextTest.restoreContext())
  await page.waitForSelector('[data-phase="live"] canvas[data-camera="Caseback"]')
  assert.equal(await page.getByLabel('Edition', { exact: true }).inputValue(), '2')
  await page.locator('.summary').click()
  assert.equal(await button(page, 'Crown position 1 Date').getAttribute('aria-pressed'), 'true')
  await page.close()
  report.recovered = true
  console.log('WebGL context loss, automatic recovery and retained controls passed')
}

async function compareGrain(open, report) {
  const render = async noWorker => {
    const p = await open(960, 680, { controlled: true, noWorker, probeMaps: true })
    await p.getByLabel('Strap').selectOption('Leather')
    await p.keyboard.press('k')
    await frames(p, 25)
    await camera(p, 'Studio')
    const hashes = await p.evaluate(async () => [...new Set(await Promise.all(window.uploads))].sort())
    await p.close()
    return hashes
  }
  const worker = await render(false)
  const direct = await render(true)
  assert.equal(worker.length, 12, 'Expected all 12 surface textures to reach the GPU')
  assert.deepEqual(worker, direct, 'All surface texture bytes should match with or without a worker')
  report.identicalFinishes = worker.length
  console.log('All', worker.length, 'procedural texture uploads are byte-identical')
}

export async function checkControls(open, report) {
  const page = await open()
  report.fps = { studio: await rate(page) }
  await physical(page, report)
  await shortcuts(page, report)
  await orbit(page, report)
  await page.close()
  await phone(open, report)
  await earlyReveal(open, report)
  await recovery(open, report)
  await compareGrain(open, report)
  const noHDR = await open(960, 680, { missing: 'float' })
  await expectText(noHDR, '.fallback', 'floating-point colour support')
  await audit(noHDR, 'missing float targets', report)
  await noHDR.close()
  const fallback = await open(960, 680, { missing: true })
  await expectText(fallback, '.fallback', 'WebGL 2 is unavailable')
  await audit(fallback, 'WebGL fallback', report)
  await button(fallback, 'Retry 3D view').click()
  await fallback.waitForSelector('[data-phase="missing"]')
  await fallback.close()
  report.fallback = true
}
