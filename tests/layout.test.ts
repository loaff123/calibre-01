import { expect, it } from 'vitest'
import { fitStage, FORESHORTENING, layerY, lensPoint, MODES, partAt } from './legacyLayout'
import { P, clutchCenter } from '../src/engine/gears'

it.each([[770, 748], [654, 576], [708, 620], [390, 433], [320, 325], [550, 400]])(
  'fits all six mechanical layers and both orientations inside %ix%i', (w, h) => {
    for (const mode of MODES) {
      const layout = fitStage(w, h, mode, 3)
      expect(layout.dpr).toBe(2.5)
      const { scale, lensRadius } = layout
      const top = mode === 'exploded' ? Math.abs(layerY(5)) + 1.15 * FORESHORTENING : 1.58
      expect(h / 2 - top * scale).toBeGreaterThanOrEqual(24)
      expect(w / 2 - scale * 1.5).toBeGreaterThanOrEqual(24)
      if (layout.pillBeside) expect(w / 2 - scale * 1.51 - 57).toBeGreaterThanOrEqual(24)
      const lens = lensPoint({ x: 1.3, y: 0.4 }, layout)
      expect(Math.abs(lens.x) * scale + lensRadius).toBeLessThan(w / 2)
      expect(Math.abs(lens.y) * scale + lensRadius).toBeLessThan(h / 2)
    }
  })

it('identifies parts at the lens center and mirrors the rear bearing', () => {
  const clutch = clutchCenter(0)
  for (const id of ['column', 'escape', 'barrel', 'balance', 'fourth'] as const) {
    expect(partAt(P[id], 'loupe', clutch)).toBe(id)
  }
  expect(partAt(clutch, 'loupe', clutch)).toBe('clutch')
  expect(partAt({ x: -0.1, y: 0.47 }, 'caseback', clutch)).toBe('balance')
})

it('keeps the lens clear of hardware while reaching all inspection points', () => {
  for (const [w, h] of [[834, 728], [654, 576], [390, 418], [320, 347]]) {
    const layout = fitStage(w, h, 'loupe', 2)
    const r = layout.lensRadius / layout.scale
    for (const target of [P.column, P.escape, P.barrel, P.balance, P.fourth, P.counter, clutchCenter(0)]) {
      expect(lensPoint(target, layout)).toEqual(target)
    }
    for (let i = -20; i < 21; i++) {
      const p = lensPoint({ x: 1.4, y: i / 12 }, layout)
      expect(p.x + r).toBeLessThanOrEqual(1.23)
      expect(p.x * Math.cos(Math.PI / 6) + 0.5 * Math.abs(p.y) + r).toBeLessThanOrEqual(1.25)
    }
  }
})
