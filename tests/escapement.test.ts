import { expect, it } from 'vitest'
import { DEG, P, TAU, chronoMeshes, distance, gearAngle, trainAt } from '../src/engine/gears'
import { command, createState, impulse, sample, step } from '../src/engine/caliberEngine'
import { FORK_AXIS, HORNS, PALLETS, ROLLER } from '../src/studio/escapement'
import { COLUMN, HAMMER, HEARTS, HEART_OUTLINE, feelerRadius, shoeHeight } from '../src/studio/chronograph'
import { hairPoint, drumCurve } from '../src/studio/springs'
import { toothOutline } from '../src/studio/toothing'
import { movementPose } from '../src/studio/train'
import { SPEEDS } from '../src/engine/types'
import type { XY } from '../src/studio/geometry'

const rotate = ([u, v]: XY, angle: number): XY =>
  [u * Math.cos(angle) - v * Math.sin(angle), u * Math.sin(angle) + v * Math.cos(angle)]

it('clears both hearts at rest and closes the two hammer faces across all cam phases', () => {
  for (const cam of HEARTS) {
    let minimum = Infinity, minOpen = Infinity, maxClosed = 0, maxOffset = 0
    for (let j = 0; j <= 20; j++) {
      const stroke = j / 20
      const pivot = -HAMMER.lift * stroke - .0012
      for (let i = 0; i < 360; i++) {
        const a = i * DEG
        const height = shoeHeight(cam, a, pivot, stroke)
        const [dx, dy] = rotate([cam.x - HAMMER.x, height], pivot)
        let gap = Infinity, offset = 0
        for (const [u, v] of HEART_OUTLINE) {
          const [cx, cy] = rotate([u * cam.radius, v * cam.radius], a)
          const [x, y] = rotate([cam.x + cx - HAMMER.x - dx, cy - HAMMER.y - dy], -pivot - HAMMER.lift)
          if (y < gap) { gap = y; offset = Math.abs(x) }
        }
        minimum = Math.min(minimum, gap)
        if (j === 0) minOpen = Math.min(minOpen, gap)
        if (stroke >= .5) {
          maxClosed = Math.max(maxClosed, gap)
          maxOffset = Math.max(maxOffset, offset)
        }
      }
    }
    expect(minimum).toBeGreaterThan(.000349)
    expect(minOpen).toBeGreaterThan(.008)
    expect(maxClosed).toBeLessThan(.000351)
    expect(maxOffset).toBeLessThan(HAMMER.halfWidth - .003)
  }
})

// Signed separation of a segment from a horizontal/vertical slab in the fork's frame.
function cutsStone([x, y]: XY, [u, v]: XY, bed: typeof PALLETS[number]) {
  let entry = 0, exit = 1
  for (const [origin, delta, left, right] of [
    [x, u - x, bed.x, bed.x + bed.length], [y, v - y, bed.y - bed.h, bed.y + bed.h],
  ]) {
    if (!delta) {
      if (origin < left || origin > right) return false
      continue
    }
    const a = (left - origin) / delta, b = (right - origin) / delta
    entry = Math.max(entry, Math.min(a, b))
    exit = Math.min(exit, Math.max(a, b))
  }
  return entry <= exit
}

it('alternates locks with real club teeth clear of both stones over two impulses', () => {
  const outline = toothOutline(.109, 15, 'club').vertices
  const center = rotate([P.escape.x - P.fork.x, P.fork.y - P.escape.y], -FORK_AXIS)
  const locks: number[] = []
  for (let j = 0; j <= 480; ++j) {
    const { fork, seconds } = impulse(j / 480 - .25)
    const [x, y] = rotate(center, fork)
    const angle = -trainAt(seconds).escape - FORK_AXIS + fork
    const tooth = outline.map((p): XY => {
      const [u, v] = rotate(p, angle)
      return [x + u, y + v]
    })
    for (const [i, bed] of PALLETS.entries()) {
      const crossing = tooth.some((p, k) => cutsStone(p, tooth[(k + 1) % tooth.length], bed))
      expect(crossing, 'Pallet ' + i + ', position ' + j).toBe(false)
      if (j % 240 === 0 && tooth.some(([u, v]) => Math.hypot(
        Math.max(0, bed.x - u, u - bed.x - bed.length), Math.max(0, Math.abs(v - bed.y) - bed.h),
      ) < .001)) locks.push(i)
    }
  }
  expect(locks).toEqual([0, 1, 0])
})

it('passes the roller jewel between the horns throughout the operating amplitude range', () => {
  const gap = distance(P.fork, P.balance)
  let nearest = Infinity
  for (let amp = 90; amp <= 300; amp += 5) for (let j = 0; j < 1000; ++j) {
    const phase = j / 1000, theta = Math.sin(TAU * phase) * amp * DEG
    const [x, y] = rotate([gap - ROLLER.offset * Math.cos(theta), -ROLLER.offset * Math.sin(theta)], impulse(phase).fork)
    for (let i = 1; i < HORNS.length; i++) {
      const [u, v] = HORNS[i - 1], dx = HORNS[i][0] - u, dy = HORNS[i][1] - v
      const t = Math.max(0, Math.min(1, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy)))
      nearest = Math.min(nearest, Math.hypot(x - u - t * dx, y - v - t * dy) - ROLLER.radius)
    }
  }
  expect(nearest).toBeGreaterThan(.0001)
  expect(nearest).toBeLessThan(.005)
})

it('follows all eight pillar shoulders and recesses through sixteen indexing strokes', () => {
  let minGap = 1
  for (let j = 0; j <= 1600; ++j) {
    const theta = j / 1600 * TAU
    const r = feelerRadius(theta)
    if (j % 100 === 0) expect(r > .1).toBe(j % 200 !== 0)
    for (let k = 0; k < 8; k++) {
      const a = TAU * k / 8 - theta - 9 * TAU / 16
      const d = Math.hypot(COLUMN.pitch * Math.cos(a) - r, COLUMN.pitch * Math.sin(a))
      minGap = Math.min(minGap, d - COLUMN.pillar - COLUMN.roller)
    }
  }
  expect(minGap).toBeCloseTo(.0004, 6)
})

it.each(SPEEDS)('keeps the driven teeth on a single phase through a start and stop at %dx', speed => {
  let s = command(createState(new Date(2026, 1, 1, 10, 8, 36, 62)), { type: 'speed', speed })
  for (let i = 0; i < 215; ++i) {
    if (i === 7 || i === 151) s = command(s, { type: 'chrono' })
    s = step(s, .005)
    const pose = movementPose(s, sample(s))
    const [drive, driven] = chronoMeshes(pose.clutch)
    expect(pose.train).toEqual(trainAt(impulse(s.visualPhase).seconds))
    expect(pose.coupling).toBeCloseTo(gearAngle(drive, pose.train.fourth), 8)
    if (pose.clutch > .65) {
      const phi = driven.zB * (gearAngle(driven, pose.coupling) - pose.chronoWheel)
      expect(Math.sin(phi / 2)).toBeCloseTo(0, 7)
    }
  }
})

it('anchors the two spirals and preserves turn clearance throughout the stroke', () => {
  let ribbon = 1, tube = 1
  for (let j = 0; j <= 80; j++) {
    const turns = 8 * j / 80, angle = (j / 40 - 1) * 300 * DEG
    const scale = 1 + .105 * angle / (300 * DEG)
    const drumPitch = 1 / (5.3 + turns), hairPitch = TAU / (TAU * 10 - angle)
    const drumPoint = drumCurve(turns)
    expect(drumPoint(1).a).toBeCloseTo(.48)
    expect(hairPoint(1, scale, -angle).a).toBeCloseTo(-.61)
    expect(Math.sin(hairPoint(0, scale, -angle).a + .61 - angle)).toBeCloseTo(0)
    for (let i = 0; i <= 100; i++) {
      const d = i / 100 * (1 - drumPitch), h = i / 100 * (1 - hairPitch)
      ribbon = Math.min(ribbon, drumPoint(d + drumPitch).r - drumPoint(d).r)
      tube = Math.min(tube, hairPoint(h + hairPitch, scale, -angle).r - hairPoint(h, scale, -angle).r)
    }
  }
  expect(ribbon).toBeGreaterThan(.0054)
  expect(tube).toBeGreaterThan(.0056)
})

it('preserves the ribbon and hairspring lengths across the full wind and swing', () => {
  function length(sample: (t: number) => { r: number; a: number }, steps: number) {
    let total = 0, old = sample(0)
    for (let i = 1; i <= steps; i++) {
      const p = sample(i / steps)
      total += Math.hypot(p.r * Math.cos(p.a) - old.r * Math.cos(old.a), p.r * Math.sin(p.a) - old.r * Math.sin(old.a))
      old = p
    }
    return total
  }
  const normal = length(t => hairPoint(t, 1, 0), 448)
  for (let i = 0; i <= 80; i++) {
    const u = i / 40 - 1
    const ribbon = drumCurve(i / 10)
    expect(ribbon(0).r - .0027).toBeCloseTo(.047, 6)
    expect(ribbon(1).r + .0027).toBeCloseTo(.31, 6)
    expect(Math.abs(length(ribbon, 1024) / 8.91 - 1)).toBeLessThan(.0003)
    const spring = length(t => hairPoint(t, 1 + u * .105, -u * 300 * DEG), 448)
    expect(Math.abs(spring / normal - 1)).toBeLessThan(.0003)
  }
})

it('keeps the spring inner hook keyed to the arbor as the drum discharges and the crown winds', () => {
  let s = createState(new Date(2026, 1, 1, 10, 8, 36, 62))
  function offset() {
    const k = sample(s)
    return drumCurve(k.barrelTurns)(0).a - k.train.barrel + k.wind
  }
  const reference = offset()
  for (let i = 0; i < 300; i++) {
    if (i === 25 || i === 89 || i === 123) s = command(s, { type: 'wind' })
    s = step(s, .01)
    expect(Math.abs(offset() - reference)).toBeLessThan(.00005)
  }
})
