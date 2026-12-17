import { Group, Path, Shape } from 'three'
import { TAU } from '../engine/gears'
import { batch, disk, extrude, lathe, mount, part, plaque, ring } from './geometry'
import type { Finishes } from './finishes'
import type { Point } from '../engine/types'

/** Convert the engine convention once at each stationary or moving pivot. */
export const bearing = (parent: Group, name: string, p: Point) => mount(parent, name, p.x, -p.y)

export function jewel(parent: Group, f: Finishes, x: number, y: number, z: number, r: number, rear = false) {
  const node = mount(parent, '', x, y, z)
  node.scale.setScalar(r / .04)
  if (rear) node.rotation.y = Math.PI
  part(node, lathe([
    [.026, -.006], [.041, -.006], [.044, -.003], [.044, .005], [.041, .008],
    [.032, .008], [.03, .0065], [.0285, .0065], [.027, .009], [.024, .009],
    [.0235, .007], [.0235, -.003], [.026, -.006],
  ], 40, [0, 1, 0, 1, 0, 1, 2, 1, 1, 0, 0, 1], .044), [f.gold, f.brightGold, f.flank])
  // Drilled ruby bearing. A shallow, polished oil sink surrounds the pivot.
  part(node, lathe([
    [.009, -.002], [.021, -.002], [.0235, .001], [.0235, .009],
    [.0225, .012], [.0205, .014], [.017, .015], [.0145, .0148],
    [.011, .0135], [.0085, .011], [.0076, .008], [.0076, 0], [.009, -.002],
  ], 40), f.ruby)
  part(node, ring(.0065, .0235, -.005, -.002, .001, 28), f.mirror)
  disk(node, f.mirror, 0, 0, .0068, -.005, .0136, .0017, 28)
}

/** The slot is a through-cut in the cap over a blackened seat. */
export function screw(parent: Group, f: Finishes, x: number, y: number, z: number, r = .036, rear = false) {
  const node = mount(parent, '', x, y, z)
  if (rear) node.rotation.y = Math.PI
  node.rotateZ((3.7 * x + 5.6 * y) % TAU)
  part(node, ring(r * .78, r * 1.18, -.006, .004, .003, 36), [f.flank, f.edge])
  disk(node, f.black, 0, 0, r * .87, -.005, .001, .002, 32)
  const cap = new Shape().absarc(0, 0, r * .81, 0, TAU, false)
  const w = r * .679, h = r * .091
  cap.holes.push(new Path().moveTo(-w, -h).lineTo(-w, h).lineTo(w, h).lineTo(w, -h).closePath())
  part(node, extrude(cap, .0002, .01, .0013, 14), [f.blue, f.steel])
}

export function pillar(parent: Group, f: Finishes, p: Point, low: number, high: number, r: number) {
  const shaft = bearing(parent, 'arbor', p)
  disk(shaft, f.mirror, 0, 0, r, low, high, .002, 28)
  for (const z of [low, high - .012]) part(shaft, ring(.88 * r, r * 1.55, z, z + .012, .002, 28), f.steel)
  return batch(shaft)
}

export function incabloc(parent: Group, f: Finishes) {
  // Lyre-shaped gold shock setting. Parent is already facing the observer.
  part(parent, ring(.04, .066, 0, .012, .004, 56), [f.gold, f.brightGold])
  jewel(parent, f, 0, 0, .006, .041)
  for (const sign of [-1, 1]) {
    const spring = new Shape()
    spring.moveTo(sign * .012, .053)
    spring.bezierCurveTo(sign * .016, .034, sign * .044, .025, sign * .036, -.001)
    spring.quadraticCurveTo(sign * .033, -.023, sign * .016, -.043)
    spring.lineTo(sign * .009, -.039)
    spring.quadraticCurveTo(sign * .025, -.017, sign * .028, -.001)
    spring.bezierCurveTo(sign * .033, .021, sign * .004, .029, sign * .004, .051)
    spring.closePath()
    part(parent, extrude(spring, .017, .022, .0009, 14), f.brightGold)
  }
  plaque(parent, f.brightGold, .046, .01, .006, 0, -.04, .016, .001)
}
