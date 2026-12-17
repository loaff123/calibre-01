import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

export async function audit(page, name, report) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: axe })
  const result = await page.evaluate(async () => {
    const { violations, passes, testEngine } = await window.axe.run(document)
    return {
      engine: testEngine.version, passes: passes.length,
      violations: violations.map(v => ({ rule: v.id, nodes: v.nodes.map(n => [n.target, n.failureSummary]) })),
    }
  })
  report.audits[name] = result
  assert.deepEqual(result.violations, [], name + ' axe violations ' + JSON.stringify(result.violations))
}

export async function layout(page) {
  const issues = await page.evaluate(() => {
    const controls = [...document.querySelectorAll('header button,header select,footer button,footer select,footer input,.summary')]
    const rects = controls.map(el => el.getBoundingClientRect())
    const failures = []
    controls.forEach((el, i) => {
      const r = rects[i], label = el.getAttribute('aria-label') || el.textContent.trim()
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 ||
        r.width < 24 || r.height < 24 || el.scrollWidth > r.width + 1) failures.push(['bounds', label, r.toJSON()])
      for (let j = 0; j < i; ++j) {
        const t = rects[j]
        if (Math.min(r.right, t.right) - Math.max(r.left, t.left) > 1 &&
            Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 1)
          failures.push(['overlap', label, controls[j].getAttribute('aria-label') || controls[j].textContent])
      }
    })
    if (document.body.scrollWidth > innerWidth || document.body.scrollHeight > innerHeight) failures.push('overflow')
    return failures
  })
  assert.deepEqual(issues, [], JSON.stringify(page.viewportSize()) + ' layout ' + JSON.stringify(issues))
}
