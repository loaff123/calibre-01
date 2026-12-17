import { describe, expect, it } from 'vitest'
import {
  DEG, TAU, GOING, P, chronoMeshes, clamp, clutchCenter, distance, gearAngle,
  involuteAngle, layer3, tachymeterAngle, trainAt,
} from '../src/engine/gears'

describe('external tooth geometry', () => {
  it('derives pitch radii from center distances with exact floating-point closure', () => {
    for (const g of [...GOING, ...chronoMeshes(1)]) {
      const d = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y)
      expect(g.module).toBe(2 * d / (g.zA + g.zB))
      expect(g.ra).toBe(g.module * g.zA / 2)
      expect(g.rb).toBe(g.module * g.zB / 2)
      expect(g.ra + g.rb).toBe(d)
    }
  })

  it('places a valley at the bearing when the driving peak is on the line of centers', () => {
    for (const g of [...GOING, ...chronoMeshes(1)]) {
      expect(gearAngle(g, g.alpha)).toBeCloseTo(g.alpha + Math.PI + Math.PI / g.zB, 12)
      for (const angle of [-6.21, 0, 1.3, 76]) {
        const total = (angle - g.alpha) * g.zA + (gearAngle(g, angle) - g.alpha - Math.PI) * g.zB
        expect(total).toBeCloseTo(Math.PI, 10)
      }
      expect(gearAngle(g, 1) - gearAngle(g, 0)).toBeCloseTo(-g.zA / g.zB, 12)
      // At the pitch circle, each flank occupies one quarter of a pitch.
      expect(involuteAngle(g.ra, g.ra, g.zA)).toBeCloseTo(Math.PI / (2 * g.zA), 12)
      expect(involuteAngle(g.ra + g.module, g.ra, g.zA)).toBeLessThan(Math.PI / (2 * g.zA))
    }
  })

  it('turns a barrel revolution into six hours of 28,800 vph strikes', () => {
    const speeds = GOING.reduce((rates, g) => [...rates, -rates.at(-1)! * g.zA / g.zB], [-1 / 6])
    expect(speeds).toEqual([-1 / 6, 1, -7.5, 60, -960])
    expect(Math.abs(speeds[4]) * 15 * 2).toBe(28_800)
    const a = trainAt(0)
    const b = trainAt(3600)
    for (const [i, name] of (['barrel', 'center', 'third', 'fourth', 'escape'] as const).entries()) {
      expect((b[name] - a[name]) / TAU).toBeCloseTo(speeds[i], 9)
    }
    expect(8 / Math.abs(speeds[0])).toBe(48)
  })

  it('clears non-meshing arbor shafts at each gear height', () => {
    const arbors = [P.barrel, P.center, P.third, P.fourth, P.escape, P.balance]
    const shaft = 0.013
    for (const { a, b, ra, rb, module } of GOING) {
      for (const p of arbors.filter(p => p !== a && p !== b)) {
        expect(distance(a, p) - ra - module - shaft).toBeGreaterThanOrEqual(0.015)
        expect(distance(b, p) - rb - module - shaft).toBeGreaterThanOrEqual(0.015)
      }
    }
    // The short fork pivot and roller jewel interact only on the escapement plane.
    for (const p of arbors.filter(p => p !== P.escape && p !== P.balance)) {
      expect(distance(P.escape, p) - 0.133 - shaft).toBeGreaterThanOrEqual(0.015)
      expect(distance(P.balance, p) - 0.245 - shaft).toBeGreaterThanOrEqual(0.015)
    }
    expect(distance(P.fork, P.balance)).toBeCloseTo(0.25554, 5)
    expect(distance(P.fork, P.escape)).toBeCloseTo(0.22825, 5)
  })

  it('has a permanently meshed pivot, a 5 degree swing and a clean detached tip gap', () => {
    const open = clutchCenter(0)
    const shut = clutchCenter(1)
    expect(open.x).toBeCloseTo(-0.24766, 5)
    expect(open.y).toBeCloseTo(-0.21193, 5)
    expect(shut.x).toBeCloseTo(-0.23, 12)
    expect(shut.y).toBeCloseTo(-0.19261, 5)
    expect(chronoMeshes(1)[0].alpha - chronoMeshes(0)[0].alpha).toBeCloseTo(5 * DEG, 12)
    expect(distance(shut, P.center)).toBeCloseTo(0.3, 12)
    expect(distance(open, P.center) - 0.312).toBeCloseTo(0.014, 4)
    expect(distance(P.recorder, P.counter)).toBeCloseTo(0.2025, 12)
    for (let j = 0; j <= 100; j++) {
      const t = j / 100
      expect(distance(clutchCenter(t), P.fourth)).toBeCloseTo(0.3, 12)
      const wheels = layer3(t)
      for (let i = 0; i < wheels.length; i++) {
        const a = wheels[i]
        for (const b of wheels.slice(i + 1)) {
          if (a.mates.includes(b.id) || b.mates.includes(a.id)) continue
          expect(distance(a, b) - a.tip - b.tip, a.id + '/' + b.id).toBeGreaterThanOrEqual(0.013)
        }
      }
    }
  })

  it('engraves tachymeter values at true elapsed seconds', () => {
    for (const [value, degrees] of [[500, 43.2], [400, 54], [300, 72], [240, 90], [180, 120], [120, 180], [90, 240], [60, 360]]) {
      expect(tachymeterAngle(value) / DEG).toBeCloseTo(degrees, 10)
    }
    expect(clamp(0.4)).toBe(0.4)
  })
})

it('closes both pitch radii exactly even at intermediate lever positions', () => {
  for (let i = 0; i <= 512; i++) {
    const [pair] = chronoMeshes(i / 512)
    expect(pair.ra + pair.rb).toBe(pair.d)
    expect(pair.ra).toBeCloseTo(0.18, 14)
    expect(pair.rb).toBeCloseTo(0.12, 14)
  }
})
