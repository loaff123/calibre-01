import { expect, it } from 'vitest'
import { Group, Mesh, PerspectiveCamera, Vector3, type BufferGeometry } from 'three'
import { command, createState, sample, step } from '../src/engine/caliberEngine'
import { DEG, P, TAU } from '../src/engine/gears'
import { BANDS, VIEWS } from '../src/studio/options'
import { FOV, explodedPose, preset, scrubDistance, type Pose } from '../src/studio/presets'
import { LAYERS, movement } from '../src/studio/model'
import { strapPath } from '../src/studio/bracelet'
import { DATE, calendarRotation } from '../src/studio/dial'
import { makeCase } from '../src/studio/housing'
import { Finishes } from '../src/studio/finishes'

const clock = () => createState(new Date(2026, 7, 18, 10, 8, 36, 62))

function projection(p: Pose, w: number, h: number) {
  const cam = new PerspectiveCamera(FOV, w / h, .016, 90)
  const target = new Vector3(...p.target)
  cam.position.setFromSphericalCoords(p.distance, Math.PI / 2 - p.el, p.az).add(target)
  cam.lookAt(target)
  cam.updateMatrixWorld()
  const axis = new Vector3(0, 0, 1)
  return (x: number, y: number, z: number) => new Vector3(x, y, z).applyAxisAngle(axis, p.roll).project(cam)
}

it('uses a telephoto hero, straight tachymeter, reverse view and a true 4 Hz macro', () => {
  expect(FOV).toBe(32)
  const [hero, dial, macro, back] = VIEWS.map(v => preset(v, 1440, 900, 'Bracelet'))
  expect(hero.az / DEG).toBeCloseTo(21)
  expect(hero.el / DEG).toBeCloseTo(-15)
  expect(dial.az).toBe(0)
  expect(dial.el).toBe(0)
  expect(Math.cos(back.az)).toBeLessThan(-.97)
  expect(macro.distance).toBeLessThan(hero.distance / 4)
  for (const pivot of [P.balance, P.escape, P.fork]) {
    const v = projection(macro, 1440, 900)(pivot.x, -pivot.y, -.15)
    expect(Math.max(Math.abs(v.x), Math.abs(v.y))).toBeLessThan(.6)
  }
})

it.each([[1440, 900, 70, 95], [768, 1024, 60, 184], [390, 844, 106, 181], [320, 568, 100, 172],
  [568, 320, 50, 62]])('keeps the seven displaced groups between the controls at %i × %i', (w, h, top, bottom) => {
  expect(LAYERS.length).toBe(7)
  for (const band of BANDS) for (const t of [0, .25, .65, 1]) {
    const p = explodedPose(w, h, band, t)
    const project = projection(p, w, h)
    const samples = LAYERS.flatMap(([, z], i) => Array.from({ length: 48 }, (_, k) => {
      const a = k * TAU / 48, r = [1.18, .92, .992, 1.26, 1, .974, 1.252][i]
      return project(r * Math.cos(a), r * Math.sin(a), z * t + [-.322, -.235, .07, 0, .164, .3, .27][i])
    }))
    if (band !== 'Head') for (const end of [-1, 1]) for (const side of [-1, 1]) {
      for (let i = 0; i <= 24; ++i) {
        const s = strapPath(i / 10)
        samples.push(project(.476 * side, end * s.y, s.z))
      }
    }
    const y = samples.map(v => h * (1 - v.y) / 2)
    expect(Math.max(...samples.map(v => Math.abs(v.x)))).toBeLessThan(.96)
    expect(Math.min(...y)).toBeGreaterThan(top)
    expect(Math.max(...y)).toBeLessThan(h - bottom)
    expect(samples.every(v => v.z < 1 && v.z > -1)).toBe(true)
  }
})

it('lets the slider extend from a normal preset without moving a group behind the camera', () => {
  for (const view of VIEWS.slice(0, 4)) {
    const p = preset(view, 1440, 900, 'Leather')
    expect(scrubDistance(p, 1440, 900, 0)).toBe(p.distance)
    for (const gap of [.5, 1]) {
      const distance = scrubDistance(p, 1440, 900, gap)
      const project = projection({ ...p, distance }, 1440, 900)
      for (const [, offset] of LAYERS) {
        const v = project(0, 0, offset * gap)
        expect(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z))).toBeLessThan(1)
      }
    }
  }
})

it('centres the rotating calendar under the 4:30 aperture including the 31–1 step', () => {
  const start = new Vector3(DATE.x, DATE.y, 0)
  expect(Math.atan2(start.x, start.y)).toBeCloseTo(135 * DEG)
  const axis = new Vector3(0, 0, 1)
  for (let day = 1; day <= 31; ++day) {
    const printed = start.clone().applyAxisAngle(axis, (1 - day) * TAU / 31)
    expect(printed.applyAxisAngle(axis, calendarRotation(day)).distanceTo(start)).toBeLessThan(1e-12)
    const d = calendarRotation(day % 31 + 1) - calendarRotation(day)
    expect(Math.atan2(Math.sin(d), Math.cos(d))).toBeCloseTo(TAU / 31)
  }
})

const f = new Finishes()
it('moves both 3D pistons radially and pulls the rotating crown along the actual X axis', () => {
  const root = new Group()
  const housing = makeCase(root, f)
  const knob = root.getObjectByName('knob')!
  const pos = (name: string) => root.getObjectByName(name)!.getObjectByName('piston')!.getWorldPosition(new Vector3())
  for (const [name, type, sign] of [['start', 'chrono', 1], ['reset', 'reset', -1]] as const) {
    const state = clock()
    housing.drive(sample(state))
    const before = pos(name)
    housing.drive(sample(command(state, { type })))
    const stroke = before.sub(pos(name))
    expect(stroke.length()).toBeCloseTo(.0564)
    expect(Math.atan2(stroke.y, stroke.x)).toBeCloseTo(sign * Math.PI / 6)
    expect(stroke.z).toBeCloseTo(0)
  }
  let s = command(clock(), { type: 'wind' })
  for (let i = 0; i <= 3; ++i) {
    for (let n = 0; n < 16; ++n) s = step(s, .05)
    housing.drive(sample(s))
    const point = knob.getWorldPosition(new Vector3())
    expect(point.x).toBeCloseTo(1.302 + (i % 3) * .056, 5)
    expect(point.y).toBeCloseTo(0)
    expect(point.z).toBeCloseTo(-.044)
    expect(knob.rotation.z).toBeCloseTo(-30 * DEG)
    s = command(s, { type: 'crown' })
  }
})

it('seats both ends once and reuses each strap when returning from head only', () => {
  const root = new Group()
  const { band } = makeCase(root, f)
  const links = root.getObjectByName('bracelet')!, hide = root.getObjectByName('calfskin')!
  band('Bracelet')
  expect(links.children).toHaveLength(2)
  expect(hide.children).toHaveLength(0)
  band('Leather')
  const [north, south] = hide.children
  expect(south.rotation.z - north.rotation.z).toBeCloseTo(Math.PI)
  expect(north.children.some(o => o instanceof Mesh && o.material === f.thread)).toBe(true)
  band('Head')
  expect(links.visible || hide.visible).toBe(false)
  band('Bracelet')
  expect(links.visible && !hide.visible).toBe(true)
  band('Leather')
  expect(hide.visible && !links.visible).toBe(true)
  expect(hide.children).toHaveLength(2)
  expect(hide.children[0]).toBe(north)
  expect(hide.children[1]).toBe(south)
})

// Count physically disconnected stones after per-material batching. Weld
// coincident bevel and UV seams before traversing triangle connectivity.
function solids(geo: BufferGeometry) {
  const p = geo.attributes.position
  const keys = new Map<string, number>()
  const nodes: number[] = []
  const weld = Array.from({ length: p.count }, (_, i) => {
    const point = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e6)).join(',')
    if (!keys.has(point)) keys.set(point, nodes.push(nodes.length) - 1)
    return keys.get(point)!
  })
  function root(i: number): number {
    while (nodes[i] !== i) i = nodes[i]
    return i
  }
  const ids = geo.index!.array
  for (let j = 0; j < ids.length; j += 3) {
    const a = root(weld[ids[j]])
    nodes[root(weld[ids[j + 1]])] = a
    nodes[root(weld[ids[j + 2]])] = a
  }
  return new Set(Array.from(ids, i => root(weld[i]))).size
}

it('carries 32 distinct ruby solids including the two pallet stones and roller', () => {
  const scene = new Group()
  const k = sample(clock())
  movement(scene, scene, f)(k, false)
  let count = 0
  scene.traverse(o => { if (o instanceof Mesh && o.material === f.ruby) count += solids(o.geometry) })
  expect(count).toBe(32)
})

it.each([0, 1, 5, 15, 30])('reveals a complete movement on the current beat after %i enclosed frames', count => {
  const gear = new Group(), chrono = new Group()
  const drive = movement(gear, chrono, f)
  let s = clock()
  for (let i = 0; i < count; ++i) {
    drive(sample(s), true)
    expect(gear.visible || chrono.visible).toBe(false)
    if (!i) expect(gear.children.length + chrono.children.length).toBe(0)
    s = step(s, .016)
  }
  s = step(command(s, { type: 'chrono' }), .045)
  const k = sample(s)
  drive(k, false)
  expect(gear.visible && chrono.visible).toBe(true)
  expect(gear.getObjectByName('plate')).toBeDefined()
  expect(chrono.getObjectByName('bridge')).toBeDefined()
  expect(gear.getObjectByName('fourth')!.rotation.z).toBe(-k.train.fourth)
  expect(gear.getObjectByName('balance-wheel')!.rotation.z).toBe(k.balance)
  expect(chrono.getObjectByName('column')!.rotation.z).toBe(-k.column)
  const size = gear.children.length + chrono.children.length
  drive(k, true)
  drive(sample(step(s, .016)), false)
  expect(gear.children.length + chrono.children.length).toBe(size)
})

it('indexes the actual column assembly by half a pillar pitch and pivots the yoke about the fourth arbor', () => {
  const scene = new Group()
  const drive = movement(new Group(), scene, f)
  drive(sample(clock()), false)
  const column = scene.getObjectByName('column')!, coupler = scene.getObjectByName('coupler')!
  let s = clock()
  for (let i = 0; i <= 16; ++i) {
    drive(sample(s), false)
    expect(column.rotation.z).toBeCloseTo(-i * 22.5 * DEG)
    const c = coupler.getWorldPosition(new Vector3())
    expect(Math.hypot(c.x - P.fourth.x, c.y + P.fourth.y)).toBeCloseTo(.300, 8)
    expect(c.x).toBeCloseTo(sample(s).couplingCenter.x)
    expect(c.y).toBeCloseTo(-sample(s).couplingCenter.y)
    s = step(step(command(s, { type: 'chrono' }), .05), .05)
    s = step(s, .05)
  }
})
