import { Group, Shape } from 'three'
import { P, TAU } from '../engine/gears'
import type { Kinematics } from '../engine/caliberEngine'
import { batch, disk, extrude, mount, part, planar, plaque, polygon, ring, type XY } from './geometry'
import { bearing, incabloc, jewel, screw } from './bearings'
import { hairspring } from './springs'
import type { Finishes } from './finishes'
import { TIERS } from './toothing'

export const FORK_AXIS = Math.atan2(P.fork.y - P.balance.y, P.balance.x - P.fork.x)
export const ROLLER = { offset: .045, radius: .0075 }
export const HORNS: XY[] = [
  [.145, -.016], [.175, -.036], [.219, -.03], [.211, -.021], [.18, -.017], [.166, 0],
  [.18, .017], [.211, .021], [.219, .03], [.175, .036], [.145, .016],
]
// Local pallet beds measured against the club wheel at both engine locks.
export const PALLETS = [
  { x: -.1012, y: .083, h: .009, length: .033 },
  { x: -.0935, y: -.083, h: .009, length: .029 },
]

function lever(parent: Group, f: Finishes) {
  const fork = bearing(parent, 'fork', P.fork)
  const arm = new Shape()
  arm.moveTo(-.024, -.019)
  arm.quadraticCurveTo(.067, -.008, .145, -.016)
  for (const [x, y] of HORNS.slice(1)) arm.lineTo(x, y)
  arm.quadraticCurveTo(.064, .008, -.024, .019)
  arm.closePath()
  part(fork, extrude(arm, -.091, -.072, .003), [f.steel, f.edge])
  for (const { x, y, h, length } of PALLETS) {
    const sign = Math.sign(y)
    const prong = new Shape()
    prong.moveTo(.013, sign * .008)
    prong.bezierCurveTo(-.025, sign * .031, -.029, sign * .098, x + length, y + sign * .013)
    prong.lineTo(x + length, y - sign * .013)
    prong.quadraticCurveTo(-.047, sign * .067, -.027, -sign * .009)
    prong.closePath()
    part(fork, extrude(prong, -.092, -.07, .003), [f.steel, f.edge])
    plaque(fork, f.ruby, length, 2 * h, .03, x + length / 2, y, -.098, .0018)
    plaque(fork, f.brightGold, .006, 2 * h + .003, .004, x + length, y, -.096, .0011)
  }
  disk(fork, f.steel, 0, 0, .025, -.093, -.055, .004, 36)
  disk(fork, f.mirror, 0, 0, .009, -.057, -.043, .002, 24)
  jewel(fork, f, 0, 0, -.093, .021, true)
  batch(fork)
  return fork
}

function wheel(parent: Group, f: Finishes) {
  const rim = mount(parent, 'balance-wheel')
  part(rim, ring(.198, .24, ...TIERS.balance, .005, 128), [f.gold, f.brightGold])
  for (const z of [-.136, -.106])
    part(rim, ring(.224, .231, z, z + .0023, .0009, 128), f.brightGold)
  disk(rim, [f.gold, f.brightGold], 0, 0, .043, -.141, -.1, .003)
  // The first .0028-radius winding starts at .033, seated on this collet.
  disk(rim, f.blue, 0, 0, .031, -.162, -.137)
  disk(rim, f.mirror, 0, 0, .016, -.205, -.043, .002)
  disk(rim, f.steel, 0, 0, .04, -.099, -.093, .002)
  // The roller jewel protrudes into the fork plane below the spokes.
  disk(rim, f.ruby, -ROLLER.offset * Math.cos(FORK_AXIS), -ROLLER.offset * Math.sin(FORK_AXIS),
    ROLLER.radius, -.098, -.064, .0015, 24)
  for (let i = 0; i < 12; i++) {
    const arm = mount(rim)
    arm.rotation.z = TAU * i / 12
    if (i % 3 === 0) {
      const spoke: XY[] = [[-.023, .018], [-.012, .084], [-.009, .17], [-.018, .207],
        [.018, .207], [.009, .17], [.012, .084], [.023, .018]]
      part(arm, extrude(polygon(spoke), -.127, -.108, .003), [f.gold, f.brightGold])
    }
    const stud = mount(arm, '', 0, .213, 0)
    disk(stud, [f.brightGold, f.gold], 0, 0, .0145, -.143, -.103, .002, 28)
    if (i % 3 === 1) {
      disk(stud, f.steel, 0, 0, .011, -.145, -.141, .001, 24)
      plaque(stud, f.black, .016, .003, .0009, 0, 0, -.1458, .0003)
    }
  }
  return batch(rim)
}

function cock(parent: Group, f: Finishes) {
  const support = mount(parent, 'balance-cock')
  const bridge = new Shape()
  bridge.moveTo(-.067, 0)
  bridge.bezierCurveTo(-.059, -.074, -.003, -.045, .064, -.121)
  bridge.bezierCurveTo(.114, -.179, .112, -.243, .044, -.312)
  bridge.quadraticCurveTo(.156, -.364, .299, -.234)
  bridge.lineTo(.282, -.182)
  bridge.bezierCurveTo(.187, -.218, .156, -.028, .07, .029)
  bridge.quadraticCurveTo(-.04, .093, -.067, 0)
  part(support, planar(extrude(bridge, -.224, -.185, .007, 30, 2), .55), [f.bridge, f.edge])
  const seat = mount(support, '', 0, 0, -.225)
  seat.rotation.y = Math.PI
  incabloc(seat, f)
  screw(support, f, .185, -.251, -.224, .034, true)
  disk(support, f.steel, .185, -.251, .047, -.185, -.025, .004)
  disk(support, f.mirror, .184 * Math.cos(-.61), .184 * Math.sin(-.61), .008, -.189, -.152, .002)
  // The stud and regulator clear the moving rim and overhang the outer coil.
  const regulator = polygon([[.045, -.05], [.067, -.025], [.18, -.111], [.167, -.13]])
  part(support, extrude(regulator, -.236, -.222, .003), [f.steel, f.mirror])
  screw(support, f, .156, -.108, -.236, .012, true)
  batch(support)
}

export function* escapement(parent: Group, f: Finishes) {
  const pivot = bearing(parent, 'balance', P.balance)
  const rim = wheel(pivot, f)
  yield
  const fork = lever(parent, f)
  const coil = hairspring(pivot, f)
  cock(pivot, f)
  const brake = mount(pivot, 'brake', -.264, -.164)
  const strip = polygon([[-.007, -.07], [-.004, .123], [.006, .173], [.014, .174], [.004, .12], [.003, -.07]])
  part(brake, extrude(strip, -.121, -.108, .0017), [f.steel, f.edge])
  screw(brake, f, 0, -.054, -.122, .015, true)
  batch(brake)
  return (k: Kinematics) => {
    // The impulse pin and the fork face one another across two separate
    // arbors, so their rotations have opposing signs during transfer.
    rim.rotation.z = k.balance
    fork.rotation.z = FORK_AXIS - k.fork
    brake.rotation.z = -.061 * k.brake
    coil(k.springScale, -k.balance)
  }
}
