import { Group, Shape } from 'three'
import { P, TAU, clamp, smooth } from '../engine/gears'
import type { Kinematics } from '../engine/caliberEngine'
import type { Finishes } from './finishes'
import { batch, disk, extrude, mount, part, polygon, ring, type XY } from './geometry'
import { bearing, jewel, screw } from './bearings'
import { CHRONO, TIERS, wheelGeometry } from './toothing'

function columnWheel(root: Group, f: Finishes) {
  const ratchet = bearing(root, 'column', P.column)
  part(ratchet, wheelGeometry(.108, 16, TIERS.chrono, 0, 'column'), [f.steel, f.mirror])
  part(ratchet, ring(.051, .098, -.126, -.112, .003, 72), [f.blue, f.edge])
  disk(ratchet, [f.steel, f.edge], 0, 0, .036, -.222, -.066, .005)
  jewel(ratchet, f, 0, 0, -.066, .029)
  for (let i = 0; i < 8; ++i) {
    const a = i * TAU / 8
    const node = mount(ratchet, 'pillar', COLUMN.pitch * Math.cos(a), COLUMN.pitch * Math.sin(a))
    disk(node, [f.blue, f.mirror], 0, 0, COLUMN.pillar, -.215, -.124, .0034, 32)
    disk(node, [f.steel, f.edge], 0, 0, .016, -.216, -.211, .0017, 24)
    part(node, ring(.019, .022, -.143, -.127, .0016, 24), f.edge)
  }
  screw(ratchet, f, 0, 0, -.224, .028, true)
  return batch(ratchet)
}

function coupling(root: Group, f: Finishes) {
  const cradle = bearing(root, 'clutch', P.fourth)
  // The 40T wheel is a child of the lever. Counter-rotate it by the carrier
  // angle when applying its absolute tooth phase.
  const yoke = mount(cradle, 'yoke')
  const web = new Shape()
  web.moveTo(-.031, -.035)
  web.quadraticCurveTo(.064, -.059, .167, -.03)
  web.bezierCurveTo(.224, -.012, .262, -.058, .32, -.044)
  web.bezierCurveTo(.357, -.034, .361, .025, .319, .045)
  web.lineTo(.272, .043)
  web.lineTo(.235, .101)
  web.lineTo(.205, .092)
  web.lineTo(.216, .047)
  web.bezierCurveTo(.16, .018, .084, .014, .022, .048)
  web.quadraticCurveTo(-.069, .069, -.031, -.035)
  part(yoke, extrude(web, ...TIERS.yoke, .0048, 16, 2), [f.steel, f.edge])
  const notch = polygon([[.047, -.021], [.095, -.031], [.178, -.008], [.205, .011], [.083, .003]])
  part(yoke, extrude(notch, -.146, -.143, .001), f.flank)
  jewel(yoke, f, 0, 0, -.146, .034, true)
  jewel(yoke, f, .3, 0, -.146, .034, true)
  disk(yoke, f.mirror, .224, .077, .012, -.179, -.144, .002)
  batch(yoke)
  const coupler = mount(cradle, 'coupler', .3)
  part(coupler, wheelGeometry(CHRONO[0].rb, CHRONO[0].zB, TIERS.chrono, 5), [f.gold, f.brightGold])
  disk(coupler, f.mirror, 0, 0, .013, -.126, -.071, .002, 24)
  jewel(coupler, f, 0, 0, -.071, .018)
  batch(coupler)
  return (k: Kinematics) => {
    const q = k.couplingCenter
    cradle.rotation.z = Math.atan2(-q.y, q.x - P.fourth.x)
    coupler.rotation.z = -k.coupling - cradle.rotation.z
  }
}

export const HEARTS = [
  { x: P.center.x, radius: .061 }, { x: P.counter.x, radius: .047 },
]
export const HEART_OUTLINE = Array.from({ length: 96 }, (_, i): XY => {
  const a = i * TAU / 96
  const r = .98 - .27 * Math.cos(a) - .12 * Math.cos(2 * a)
  return [r * Math.sin(a), -r * Math.cos(a)]
})
export const HAMMER = { x: .654, y: -.219, lift: .064, halfWidth: .045 }
type Cam = typeof HEARTS[number]

/** The seconds and minute hearts rotate independently. Each sprung shoe
 * follows its own cam. Project the actual machined profile onto the face
 * normal in the pivot frame, including the lateral shift during lift. */
export function shoeHeight(cam: Cam, rotation: number, pivot: number, stroke: number) {
  const x = cam.x - HAMMER.x
  const rest = -HAMMER.y - cam.radius * 1.2 - .009
  if (stroke === 0) return rest
  const faceAngle = pivot + HAMMER.lift
  const s = Math.sin(rotation - faceAngle), c = Math.cos(rotation - faceAngle)
  let support = 0
  for (const [u, v] of HEART_OUTLINE) support = Math.max(support, -s * u - c * v)
  const center = -x * Math.sin(faceAngle) - HAMMER.y * Math.cos(faceAngle)
  const limit = (center + x * Math.sin(HAMMER.lift) - cam.radius * support - .00035) / Math.cos(HAMMER.lift)
  return Math.min(limit, rest + (limit - rest) * smooth(clamp(stroke * 2)))
}

function heart(root: Group, f: Finishes, { x, radius }: Cam) {
  const cam = mount(root, 'heart', x)
  const stations = HEART_OUTLINE.map(([u, v]): XY => [radius * u, radius * v])
  part(cam, extrude(polygon(stations), -.164, -.123, .003), [f.steel, f.edge])
  disk(cam, f.mirror, 0, 0, .024, -.18, -.109, .003)
  screw(cam, f, 0, 0, -.181, .018, true)
  return batch(cam)
}

function hammers(root: Group, f: Finishes) {
  const hammer = mount(root, 'hammer', HAMMER.x, HAMMER.y)
  const arm = new Shape()
  arm.moveTo(.034, .048)
  arm.lineTo(-.1, .064)
  arm.lineTo(-.156, .131)
  arm.lineTo(-.23, .125)
  arm.lineTo(-.262, .088)
  arm.bezierCurveTo(-.436, .036, -.539, .044, -.608, .122)
  arm.lineTo(-.693, .105)
  arm.lineTo(-.688, .06)
  arm.quadraticCurveTo(-.483, -.037, -.252, .029)
  arm.lineTo(.021, -.046)
  arm.closePath()
  part(hammer, extrude(arm, -.195, -.172, .0045, 30, 2), [f.steel, f.edge])
  screw(hammer, f, 0, 0, -.195, .034, true)
  batch(hammer)
  const w = HAMMER.halfWidth
  const shoes = HEARTS.map(cam => {
    const shoe = mount(hammer, 'shoe', cam.x - HAMMER.x)
    shoe.rotation.z = HAMMER.lift
    const nose = polygon([[-.025, -.082], [-w, -.018], [-w, 0], [w, 0], [w, -.018], [.025, -.082]])
    part(shoe, extrude(nose, -.172, -.131, .003), [f.steel, f.mirror])
    return batch(shoe)
  })
  return (k: Kinematics) => {
    const pivot = hammer.rotation.z = -HAMMER.lift * k.hammer - k.bottomPress * .0012
    shoes[0].position.y = shoeHeight(HEARTS[0], -k.chronoSeconds, pivot, k.hammer)
    shoes[1].position.y = shoeHeight(HEARTS[1], -k.counter, pivot, k.hammer)
  }
}

const feelerAxis = 9 * TAU / 16
export const COLUMN = { pitch: .075, pillar: .0198, roller: .0065 }

/** Spring-loaded feeler between two pillars. Solve contact on the radial
 * guide as the column wheel indexes by one half of a pillar pitch. */
export function feelerRadius(column: number) {
  const a = 8 * (feelerAxis + column)
  const delta = Math.atan2(Math.sin(a), Math.cos(a)) / 8
  const h = COLUMN.pitch * Math.sin(delta)
  const tangent = Math.sqrt(Math.max(0, (COLUMN.pillar + COLUMN.roller + .0004) ** 2 - h * h))
  return Math.max(.085, COLUMN.pitch * Math.cos(delta) + tangent)
}

function operatingLever(root: Group, f: Finishes) {
  const lever = mount(root, 'operating-lever', .202, .335)
  const arc = new Shape()
  arc.moveTo(-.51, -.145)
  arc.bezierCurveTo(-.368, -.05, -.219, .022, -.069, .023)
  arc.bezierCurveTo(.03, .05, .125, .018, .197, .02)
  arc.lineTo(.224, .017)
  arc.lineTo(.234, -.034)
  arc.lineTo(.207, -.061)
  arc.lineTo(.189, -.029)
  arc.lineTo(.043, -.022)
  arc.bezierCurveTo(-.081, -.028, -.241, -.028, -.434, -.138)
  arc.lineTo(-.474, -.18)
  arc.lineTo(-.51, -.145)
  part(lever, extrude(arc, ...TIERS.lever, .004, 24), [f.steel, f.edge])
  screw(lever, f, 0, 0, -.18, .03, true)
  batch(lever)
  const follower = bearing(root, 'operating-lever', P.column)
  follower.rotation.z = feelerAxis
  const shoe = mount(follower)
  disk(shoe, [f.steel, f.mirror], 0, 0, COLUMN.roller, -.175, -.16, .001, 24)
  const stem = polygon([[.003, -.004], [.053, -.009], [.053, .009], [.003, .004]])
  part(shoe, extrude(stem, -.174, -.161, .0015), [f.steel, f.mirror])
  batch(shoe)
  const click = mount(root, 'column', .675, .439)
  const hook = polygon([[-.078, -.002], [-.04, .023], [.031, .013], [.035, -.025], [-.008, -.011],
    [-.047, -.01], [-.072, -.016]])
  part(click, extrude(hook, -.142, -.117, .003), [f.steel, f.mirror])
  screw(click, f, 0, 0, -.142, .016, true)
  batch(click)
  return (k: Kinematics) => {
    lever.rotation.z = (k.clutch - .5) * .058 - k.topPress * .004
    shoe.position.x = feelerRadius(k.column)
    click.rotation.z = .012 * k.topPress
  }
}

export function* chronograph(root: Group, f: Finishes) {
  const [drive, , minute] = CHRONO
  const specs = [
    [P.fourth, 'driver', drive.ra, drive.zA, 6],
    [P.center, 'central', drive.ra, drive.zA, 6],
    [P.recorder, 'recorder', minute.ra, minute.zA, 3],
    [P.counter, 'counter', minute.rb, minute.zB, 5],
  ] as const
  const train: Group[] = []
  for (const [p, name, r, count, arms] of specs) {
    const node = bearing(root, name, p)
    part(node, wheelGeometry(r, count, TIERS.chrono, arms), [f.brass, f.brightGold])
    disk(node, [f.steel, f.edge], 0, 0, name === 'recorder' ? .011 : .0185, -.122, -.076, .003, 32)
    if (name === 'recorder') jewel(node, f, 0, 0, -.122, .017, true)
    if (name === 'recorder' || name === 'counter') jewel(node, f, 0, 0, -.076, .018)
    train.push(batch(node))
    yield
  }
  const column = columnWheel(root, f)
  yield
  const yoke = coupling(root, f)
  yield
  const [seconds, counter] = HEARTS.map(cam => heart(root, f, cam))
  const hammer = hammers(root, f)
  const lever = operatingLever(root, f)
  return (k: Kinematics) => {
    train[0].rotation.z = -k.train.fourth
    train[1].rotation.z = -k.chronoWheel
    train[2].rotation.z = -k.recorder
    train[3].rotation.z = -k.counter
    yoke(k)
    column.rotation.z = -k.column
    seconds.rotation.z = -k.chronoSeconds
    counter.rotation.z = -k.counter
    hammer(k)
    lever(k)
  }
}
