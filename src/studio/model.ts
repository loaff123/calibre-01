import { BufferGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, type Object3D } from 'three'
import { TAU } from '../engine/gears'
import type { Kinematics } from '../engine/caliberEngine'
import type { CaliberState } from '../engine/types'
import { mount } from './geometry'
import { makeCase, makeBezel, makeBack, finishBack } from './housing'
import { makeDial } from './dial'
import { Finishes, type Band, type Edition } from './finishes'
import { carrier, bridges } from './bridges'
import { goingTrain, movementPose } from './train'
import { chronograph } from './chronograph'
import { escapement } from './escapement'

export const LAYERS = [
  ['rear', -6.03], ['chronograph', -3.76], ['going', -1.95], ['case', 0],
  ['dial', 1.43], ['handset', 2.44], ['bezel', 3.42],
] as const

function threads(parent: Group) {
  const points: number[] = []
  for (let i = 0; i < 4; i++) {
    const a = (i + .5) * TAU / 4
    for (const z of [LAYERS[0][1] - .305, LAYERS[6][1] + .35]) points.push(.942 * Math.cos(a), .942 * Math.sin(a), z)
  }
  const lines = new LineSegments(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)),
    new LineBasicMaterial({ color: 0x9aa8bc, transparent: true, opacity: .2, depthWrite: false }),
  )
  lines.userData.passThrough = true
  parent.add(lines)
  return lines
}

/** Use one build sequence for startup, early cutaways and graphics recovery.
 * The engine supplies absolute angles, so even an immediate reveal starts
 * all three mechanisms together at the current beat. */
function* assemble(gear: Group, chrono: Group, finishes: Finishes, back?: Group) {
  if (back) yield* finishBack(back, finishes)
  yield* carrier(gear, finishes)
  yield
  const train = yield* goingTrain(gear, finishes)
  const regulator = yield* escapement(gear, finishes)
  yield
  const clutch = yield* chronograph(chrono, finishes)
  yield
  yield* bridges(chrono, finishes)
  return (pose: Kinematics) => {
    train(pose)
    regulator(pose)
    clutch(pose)
  }
}

export function movement(gear: Group, chrono: Group, finishes: Finishes, back?: Group) {
  const assembly = assemble(gear, chrono, finishes, back)
  let drive: ((pose: Kinematics) => void) | undefined
  let initial = true
  return (pose: Kinematics, enclosed: boolean) => {
    chrono.visible = gear.visible = !enclosed
    // Prioritise the fully shaded exterior. Build one hidden part per
    // subsequent frame and finish synchronously before it can become visible.
    while (!drive && (!initial || !enclosed)) {
      const next = assembly.next()
      if (next.done) drive = next.value
      if (enclosed) break
    }
    initial = false
    drive?.(pose)
  }
}

export function watch(parent: Object3D, finishes = new Finishes()) {
  const body = mount(parent, 'Calibre 01')
  const groups = LAYERS.map(([name]) => mount(body, name))
  const [back, chrono, gear, housing, dial, hands, bezel] = groups
  const guides = threads(body)
  const rear = makeBack(back, finishes)
  const controls = makeCase(housing, finishes)
  makeBezel(bezel, finishes)
  const display = makeDial(dial, hands, finishes)
  const drive = movement(gear, chrono, finishes, rear)
  let edition: Edition | undefined
  return {
    body, groups,
    style(e: Edition, strap: Band) {
      if (e !== edition) {
        finishes.select(e)
        edition = e
      }
      controls.band(strap)
    },
    update(s: CaliberState, k: Kinematics, cut: number, explode: number, night: number, dt: number, enclosed = false) {
      groups.forEach((g, i) => { g.position.z = LAYERS[i][1] * explode })
      guides.visible = explode > .02
      guides.scale.z = explode
      guides.material.opacity = explode * .25
      finishes.night(night)
      controls.drive(k)
      display(s, k, cut, dt)
      drive(movementPose(s, k), enclosed)
    },
  }
}
export type Watch = ReturnType<typeof watch>
