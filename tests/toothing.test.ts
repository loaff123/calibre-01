import { expect, it } from 'vitest'
import { GOING, TAU, chronoMeshes, gearAngle } from '../src/engine/gears'
import { toothOutline, wheelGeometry, TRAIN } from '../src/studio/toothing'
import type { XY } from '../src/studio/geometry'

const meshes = [...GOING, ...chronoMeshes(1)]
function rotate(coords: XY[], angle: number, x: number): XY[] {
  const s = Math.sin(angle), c = Math.cos(angle)
  return coords.map(([u, v]) => [x + u * c - v * s, u * s + v * c])
}
const cross = (a: XY, b: XY, c: XY) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function intersects(a: XY[], b: XY[], left: number, right: number) {
  let clearance = Infinity
  for (let i = 0; i < a.length; ++i) {
    const u = a[i], v = a[(i + 1) % a.length]
    if (Math.max(u[0], v[0]) < left) continue
    for (let j = 0; j < b.length; ++j) {
      const p = b[j], q = b[(j + 1) % b.length]
      if (Math.min(p[0], q[0]) > right) continue
      if (cross(u, v, p) * cross(u, v, q) < 0 && cross(p, q, u) * cross(p, q, v) < 0) return -1
      clearance = Math.min(clearance, Math.hypot(p[0] - u[0], p[1] - u[1]))
    }
  }
  return clearance
}

it.each(meshes)('meshes the full physical profiles for $zA and $zB without interpenetration', pair => {
  const wheel = toothOutline(pair.ra, pair.zA)
  const pinion = toothOutline(pair.rb, pair.zB)
  let gap = Infinity
  for (let i = 0; i < 160; ++i) {
    const a = i / 160 * TAU / pair.zA
    const b = gearAngle({ ...pair, alpha: 0 }, a)
    const near = intersects(rotate(wheel.vertices, a, 0), rotate(pinion.vertices, b, pair.d),
      pair.d - pinion.tip - pair.module * .3, wheel.tip + pair.module * .3)
    expect(near, 'Crossing at pitch fraction ' + i / 160).toBeGreaterThan(0)
    gap = Math.min(gap, near)
  }
  expect(gap).toBeLessThan(pair.module * .13)
})

it('uses real axial depth, keyed pinions and separate meshing planes', () => {
  for (const [i, m] of TRAIN.entries()) {
    if (i) expect(TRAIN[i - 1].tier[0]).toBeGreaterThan(m.tier[1])
    for (const [r, n, arms] of [[m.ra, m.zA, i === 0 ? -1 : 5], [m.rb, m.zB, 0]]) {
      const gear = wheelGeometry(r, n, m.tier, arms)
      gear.computeBoundingBox()
      expect(gear.boundingBox!.min.z).toBeCloseTo(m.tier[0])
      expect(gear.boundingBox!.max.z).toBeCloseTo(m.tier[1])
      expect(gear.parameters.options.bevelEnabled).toBe(true)
      expect(gear.parameters.shapes).toHaveProperty('holes.length', arms < 0 ? 1 : arms)
      expect(gear.attributes.position.array.every(Number.isFinite)).toBe(true)
    }
  }
})
