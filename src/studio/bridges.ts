import { Group, Shape } from 'three'
import { P, TAU } from '../engine/gears'
import { batch, circleHole, disk, extrude, mount, part, planar, ring } from './geometry'
import { jewel, screw } from './bearings'
import { TIERS } from './toothing'
import type { Finishes } from './finishes'

/** A pierced carrier leaves the train visible from either side. Its bridges
 * rise above the train on solid posts, with a separate recessed jewel seat. */
export function* carrier(root: Group, f: Finishes) {
  const plate = mount(root, 'plate')
  part(plate, ring(.873, .992, -.178, .069, .011, 128), [f.plate, f.edge])
  part(plate, ring(.853, .942, -.048, .062, .006, 128), [f.plate, f.flank])
  part(plate, ring(.859, .868, .06, .066, .002, 128), f.mirror)
  part(plate, ring(.827, .868, -.06, -.047, .003, 128), f.flank)
  for (let i = 0; i < 12; i++) {
    const a = (i + .5) * TAU / 12
    const x = .91 * Math.cos(a), y = .91 * Math.sin(a)
    screw(plate, f, x, y, .069, .03)
  }
  yield
  const left = new Shape()
  left.moveTo(-.858, -.04)
  left.bezierCurveTo(-.818, .52, -.436, .86, -.02, .856)
  left.lineTo(.071, .824)
  left.bezierCurveTo(-.206, .715, -.12, .401, -.263, .34)
  left.quadraticCurveTo(-.304, .333, -.354, .372)
  left.bezierCurveTo(-.573, .527, -.697, .205, -.579, .087)
  left.lineTo(-.456, .054)
  left.quadraticCurveTo(-.34, -.04, -.491, -.064)
  left.bezierCurveTo(-.666, -.034, -.689, -.337, -.371, -.242)
  left.quadraticCurveTo(-.327, -.308, -.473, -.432)
  left.quadraticCurveTo(-.741, -.59, -.858, -.04)
  left.holes.push(circleHole(-.712, -.046, .064))
  left.holes.push(circleHole(-.46, 0, .024))
  part(plate, planar(extrude(left, .017, .044, .006, 24), 1), [f.plate, f.edge])
  const right = new Shape()
  right.moveTo(.346, -.724)
  right.bezierCurveTo(.378, -.421, .561, -.342, .42, -.141)
  right.lineTo(.349, -.096)
  right.quadraticCurveTo(.292, -.024, .531, .077)
  right.quadraticCurveTo(.718, .249, .671, .501)
  right.bezierCurveTo(1.017, .157, .891, -.548, .346, -.724)
  right.holes.push(circleHole(.655, -.143, .09))
  part(plate, planar(extrude(right, .025, .057, .006, 24), 1), [f.plate, f.edge])
  for (const [x, y] of [[-.707, .23], [-.21, .656], [.602, -.383], [.732, .179]]) {
    screw(plate, f, x, y, x < 0 ? .045 : .057, .033)
  }
  for (const [x, y] of [[.46, 0], [-.491, -.3], [-.282, .394]]) {
    jewel(plate, f, x, y, x < 0 ? .046 : .057, .032)
  }
  // The clear opening around the balance is carried by a turned steel recess.
  part(plate, ring(.249, .287, -.032, -.011, .004, 112), [f.flank, f.edge], .1, -.47)
  part(plate, ring(.256, .262, -.011, -.006, .002, 112), f.gold, .1, -.47)
  // A dial-side cock carries the two lower pivot jewels, visible in cutaway.
  const feet = new Shape()
  feet.moveTo(-.16, -.377)
  feet.quadraticCurveTo(-.138, -.287, -.087, -.326)
  feet.bezierCurveTo(-.04, -.414, .075, -.392, .119, -.433)
  feet.bezierCurveTo(.182, -.503, .105, -.575, .216, -.682)
  feet.lineTo(.132, -.741)
  feet.bezierCurveTo(.063, -.692, .1, -.545, .054, -.492)
  feet.bezierCurveTo(-.02, -.416, -.103, -.488, -.16, -.377)
  part(plate, planar(extrude(feet, -.044, -.027, .0035, 18), .9), [f.steel, f.edge])
  for (const pivot of [P.balance, P.fork]) jewel(plate, f, pivot.x, -pivot.y, -.027, .032)
  screw(plate, f, .153, -.688, -.027, .021)
  yield
  batch(plate)
}

export function* bridges(root: Group, f: Finishes) {
  const frame = mount(root, 'bridge')
  part(frame, ring(.846, .94, -.229, -.18, .008, 160), [f.steel, f.edge])
  const upper = new Shape()
  upper.moveTo(-.78, .378)
  upper.bezierCurveTo(-.48, .936, .189, 1.056, .62, .63)
  upper.lineTo(.619, .531)
  upper.quadraticCurveTo(.567, .43, .445, .521)
  upper.bezierCurveTo(.294, .632, .354, .356, .228, .324)
  upper.quadraticCurveTo(.171, .315, .142, .382)
  upper.bezierCurveTo(.055, .609, -.179, .51, -.199, .299)
  upper.bezierCurveTo(-.222, .193, -.338, .198, -.397, .33)
  upper.quadraticCurveTo(-.48, .552, -.78, .378)
  upper.holes.push(circleHole(-.032, .676, .083))
  upper.holes.push(circleHole(.22, .39, .049))
  upper.holes.push(circleHole(-.27, .27, .041))
  const left = new Shape()
  left.moveTo(-.83, .332)
  left.bezierCurveTo(-.929, .024, -.836, -.623, -.298, -.801)
  left.lineTo(-.207, -.781)
  left.bezierCurveTo(-.106, -.726, -.203, -.599, -.342, -.589)
  left.bezierCurveTo(-.571, -.558, -.639, -.098, -.476, -.069)
  left.bezierCurveTo(-.356, -.053, -.41, .097, -.508, .07)
  left.bezierCurveTo(-.766, .019, -.583, .338, -.83, .332)
  left.holes.push(circleHole(-.46, 0, .047))
  left.holes.push(circleHole(-.675, -.306, .066))
  const right = new Shape()
  right.moveTo(.719, .502)
  right.bezierCurveTo(.994, .141, .897, -.403, .557, -.686)
  right.quadraticCurveTo(.43, -.749, .354, -.626)
  right.bezierCurveTo(.259, -.44, .723, -.37, .615, -.148)
  right.bezierCurveTo(.589, -.045, .394, -.11, .401, .009)
  right.bezierCurveTo(.42, .115, .637, .025, .692, .171)
  right.bezierCurveTo(.731, .277, .636, .394, .719, .502)
  right.holes.push(circleHole(.46, 0, .039))
  for (const [i, profile] of [upper, left, right].entries()) {
    const z = TIERS.bridge[0] - .006 * i
    part(frame, planar(extrude(profile, z, TIERS.bridge[1], .0075, 32, 2), 1), [f.bridge, f.edge])
  }
  yield
  for (const [x, y, r, z] of [[.22, .39, .051, -.247], [-.27, .27, .042, -.247], [-.46, 0, .048, -.253], [.46, 0, .041, -.259]]) {
    disk(frame, f.black, x, y, r, z + .005, z + .018)
    jewel(frame, f, x, y, z, r, true)
  }
  for (const [x, y, z] of [[-.413, .656, -.247], [.316, .711, -.247], [-.742, .187, -.253],
    [-.376, -.693, -.253], [.791, .228, -.259], [.497, -.564, -.259]]) {
    screw(frame, f, x, y, z, .039, true)
    disk(frame, f.flank, x, y, .048, -.209, -.047)
    screw(frame, f, x, y, -.047, .033)
  }
  for (const [x, y, z] of [[.52, .573, -.247], [-.708, -.128, -.253], [.753, -.31, -.259]]) {
    jewel(frame, f, x, y, z, .031, true)
  }
  yield
  batch(frame)
}
