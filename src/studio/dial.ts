import { Group, Mesh, Path, Shape, type Material } from 'three'
import { DEG, TAU, clamp, smooth } from '../engine/gears'
import type { CaliberState } from '../engine/types'
import type { Kinematics } from '../engine/caliberEngine'
import { artwork, type Finishes } from './finishes'
import { batch, circleHole, disk, extrude, lathe, loft, mount, part, planar, plaque, polygon, print, ring, type XYZ } from './geometry'
import { arcLabel, divisions, label } from './lettering'
import { hallmark } from './housing'

export const REGISTERS = [
  { name: 'seconds', x: -.46, y: 0, r: .253 },
  { name: 'counter', x: .46, y: 0, r: .253 },
  { name: 'reserve', x: 0, y: -.492, r: .239 },
] as const
export const DATE = { x: .439, y: -.439, width: .135, height: .094 }
const FACE = .164
const REGISTER = .134
const datePitch = TAU / 31
export const calendarRotation = (day: number) => (day - 1) * datePitch

function mainPlate(root: Group, f: Finishes) {
  const shape = new Shape().absarc(0, 0, 1, 0, TAU, false)
  for (const { x, y, r } of REGISTERS) shape.holes.push(circleHole(x, y, r))
  const { x, y, width, height } = DATE
  const a = width / 2, b = height / 2
  shape.holes.push(new Path().moveTo(x - a, y - b).lineTo(x - a, y + b)
    .lineTo(x + a, y + b).lineTo(x + a, y - b).closePath())
  shape.holes.push(circleHole(0, 0, .035))
  const dial = part(root, planar(extrude(shape, .122, FACE, .0036, 72), 1), f.dial)
  dial.name = 'dial'
  const tracks = artwork(2048, 1, c => {
    divisions(c, 480, .972, 8, .005, .0023, .015, .012)
    divisions(c, 60, .973, 5, .012, .005, .014, .037)
    c.lineWidth = .0026
    c.beginPath()
    c.arc(0, 0, .979, 0, TAU)
    c.stroke()
    for (let i = 1; i <= 12; i++) {
      const rad = i * Math.PI / 6
      arcLabel(c, String((i * 5) % 60).padStart(2, '0'), .932, rad, .0355, 600, .016, true)
    }
    label(c, 'CALIBRE', .083, 0, -.527, 600, .19)
    label(c, 'C H R O N O G R A P H E', .0285, 0, -.447, 500, .018)
    label(c, 'N° 01', .038, 0, -.375, 500, .135)
    arcLabel(c, 'F L Y B A C K', .757, Math.PI, .024, 600, .045, true)
  })
  print(root, f.ink(tracks), 1, FACE + .0008)
}

function dateWheel(parent: Group, f: Finishes) {
  const wheel = mount(parent, 'date')
  part(wheel, ring(.491, .743, .086, .093, .002, 144), f.dateBack)
  part(wheel, ring(.493, .741, .092, .112, .003, 144), f.date)
  const dates = artwork(2048, .742, c => {
    for (let day = 1; day <= 31; day++) {
      c.save()
      c.rotate(calendarRotation(day))
      label(c, String(day), .064, DATE.x, -DATE.y, 600, .018)
      c.restore()
    }
  })
  print(wheel, f.ink(dates, [0x0b111d, 0x0b111d, 0x0c1425]), .742, .113)
  return wheel
}

function subdial(root: Group, f: Finishes, id: number) {
  const { x, y, name, r } = REGISTERS[id]
  const pivot = mount(root, name, x, y)
  disk(pivot, f.well, 0, 0, r - .007, .116, REGISTER, .002, 128)
  const marks = artwork(768, r, c => {
    if (id === 2) {
      for (let j = 0; j <= 24; j++) {
        const big = j % 6 === 0
        c.save()
        const a = (-65 + j / 24 * 130) * DEG
        c.rotate(a)
        c.fillRect(big ? -.004 : -.002, -.204, big ? .008 : .004, big ? .033 : .017)
        c.restore()
        if (big) label(c, String(j * 2), .035, Math.sin(a) * .144, -Math.cos(a) * .144, 600)
      }
      label(c, 'RESERVE', .037, 0, .082, 600, .06)
      label(c, '48 H', .029, 0, .13, 600, .085)
    } else {
      const n = id ? 30 : 60
      divisions(c, n, r - .034, 5, .007, .0039, .032, .016)
      for (let j = 0; j < 6; ++j) {
        const a = j * Math.PI / 3
        label(c, String(j ? j * n / 6 : n), .047, Math.sin(a) * .15, -Math.cos(a) * .15, 600, .015)
      }
      label(c, id ? 'MIN' : 'SEC', .026, 0, .084, 500, .08)
    }
  })
  print(pivot, f.ink(marks), r, REGISTER + .001)
  if (id === 2) {
    const low = artwork(512, r, c => {
      c.lineWidth = .009
      c.beginPath()
      c.arc(0, 0, .21, -155 * DEG, -133 * DEG)
      c.stroke()
    })
    print(pivot, f.ink(low, [0xf7483f, 0xbd1523, 0xf96565]), r, REGISTER + .002)
  }
}

function furniture(root: Group, f: Finishes) {
  for (const { x, y, r } of REGISTERS) {
    part(root, lathe([
      [r - .023, .128], [r - .003, .126], [r + .005, .16], [r + .003, .17],
      [r - .004, .174], [r - .011, .173], [r - .022, .159], [r - .023, .137], [r - .023, .128],
    ], 128, [2, 0, 1, 1, 0, 1, 2, 1]), [f.brushed, f.mirror, f.flank], x, y)
    part(root, ring(r - .031, r - .023, .133, .14, .002), f.mirror, x, y)
  }
  const { x, y, width, height } = DATE
  const a = width / 2, b = height / 2
  const frame = polygon([[-a - .019, -b - .019], [a + .019, -b - .019], [a + .019, b + .019], [-a - .019, b + .019]])
  frame.holes.push(new Path().moveTo(-a, -b).lineTo(-a, b).lineTo(a, b).lineTo(a, -b).closePath())
  part(root, extrude(frame, .153, .18, .007), [f.index, f.mirror], x, y)
  hallmark(root, f, 0, .655, FACE + .003)
  for (let i = 0; i < 12; i++) {
    const holder = mount(root)
    holder.rotation.z = -i * Math.PI / 6
    for (const off of i === 0 ? [-.042, .042] : [0]) {
      const w = i === 0 ? .033 : .038
      const end = i % 3 === 0 && i !== 0 ? .79 : .751
      const tip = .901
      const foot = polygon([[-w, tip - .006], [-w * .77, end], [w * .77, end], [w, tip - .006],
        [w * .85, tip], [-w * .85, tip]])
      part(holder, extrude(foot, FACE, .197, .008), [f.index, f.mirror], off)
      for (const sign of [-1, 1]) {
        const shoulder = polygon([[sign * .014, end + .009], [sign * (w - .012), end + .009],
          [sign * (w - .006), tip - .009], [sign * .014, tip - .009]])
        part(holder, extrude(shoulder, .19, .205, .0035), [f.index, f.mirror], off)
      }
      plaque(holder, f.lume, .025, tip - end - .033, .004, off, (tip + end) / 2, .197, .0015)
    }
  }
  batch(root)
}

/** The crown of each hand has two independent pitched faces, not a flat polygon.
 * The two slopes retain discontinuous normals along their central arris. */
function hand(parent: Group, f: Finishes, y: number, z: number, w: number, height: number, isMini = false) {
  const rows: XYZ[][] = []
  for (const [at, width] of [[-.12 * y, .38 * w], [.115 * y, w], [.76 * y, w * .72], [y, .00035]]) {
    const edge = z + .34 * height
    rows.push([[-width, at, edge], [0, at, z + height], [width, at, edge],
      [width * .95, at, z], [-width * .95, at, z]])
  }
  part(parent, loft(rows, [0, 0, 1, 1, 1]), [f.hands, f.mirror])
  if (!isMini) {
    const channel = polygon([[-.009, .32 * y], [-.009, .695 * y], [0, .817 * y], [.009, .695 * y], [.009, .32 * y]])
    part(parent, extrude(channel, z + height - .004, z + height + .0015, .0009), f.lume)
  }
}

function handset(parent: Group, f: Finishes) {
  const hour = mount(parent, 'hands'), minute = mount(parent, 'hands'), chronograph = mount(parent, 'hands')
  const minis = REGISTERS.map(({ name, x, y }, i) => {
    const node = mount(parent, name, x, y)
    hand(node, f, i === 2 ? .192 : .211, .178, .013, .013, true)
    disk(node, f.index, 0, 0, .024, .127, .195, .003, 32)
    disk(node, f.blue, 0, 0, .013, .194, .198, .0016, 24)
    return batch(node)
  })
  hand(hour, f, .603, .212, .046, .028)
  disk(hour, [f.hands, f.mirror], 0, 0, .081, .16, .246, .007)
  hand(minute, f, .879, .251, .036, .026)
  disk(minute, [f.hands, f.mirror], 0, 0, .065, .241, .283, .005)
  const lance = polygon([[-.01, -.166], [-.011, .09], [-.005, .928], [.005, .928], [.011, .09], [.01, -.166]])
  part(chronograph, extrude(lance, .29, .304, .0022), [f.chrono, f.chrono])
  part(chronograph, ring(.029, .043, .289, .306, .003, 64), f.chrono, 0, -.197)
  part(chronograph, extrude(polygon([[-.013, .818], [0, .974], [.013, .818]]), .291, .308, .002), f.tip)
  disk(chronograph, [f.chrono, f.mirror], 0, 0, .048, .277, .312, .004)
  disk(chronograph, [f.mirror, f.index], 0, 0, .034, .308, .326, .005)
  disk(chronograph, f.blue, 0, 0, .018, .323, .33, .002)
  for (const node of [hour, minute, chronograph]) batch(node)
  return (k: Kinematics) => {
    hour.rotation.z = -k.hour
    minute.rotation.z = -k.minute
    chronograph.rotation.z = -k.chronoSeconds
    minis[0].rotation.z = -k.smallSeconds
    minis[1].rotation.z = -k.counter
    minis[2].rotation.z = -k.reserve
  }
}

export function makeDial(dial: Group, hands: Group, f: Finishes) {
  const plate = mount(dial, 'plate')
  mainPlate(plate, f)
  for (let i = 0; i < REGISTERS.length; ++i) subdial(plate, f, i)
  const calendar = dateWheel(plate, f)
  furniture(mount(dial, 'indices'), f)
  const rotateHands = handset(hands, f)
  const papers = new Set<Material>()
  const calendarFinishes = new Set<Material>()
  calendar.traverse(o => { if (o instanceof Mesh) calendarFinishes.add(o.material) })
  const solids: Mesh[] = []
  plate.traverse(o => {
    if (!(o instanceof Mesh)) return
    papers.add(o.material)
    if (o.castShadow) solids.push(o)
  })
  // Keep a permanently transparent material variant so scrubbing does not recompile shaders.
  for (const m of papers) m.transparent = true
  let previous = -1
  let date = calendarRotation(1)
  let day = 0
  return (s: CaliberState, k: Kinematics, cut: number, dt: number) => {
    rotateHands(k)
    if (!day) date = calendarRotation(s.date)
    day = s.date
    const diff = calendarRotation(day) - date
    date += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 32))
    calendar.rotation.z = date
    if (previous === cut) return
    previous = cut
    plate.visible = cut < .999
    plate.position.z = .018 * cut
    // The calendar sits behind the plate. Fade it first or all 31 numerals
    // ghost through the dial together, hiding the train in the mid-cut.
    for (const m of papers) m.opacity = 1 - smooth(clamp(cut * (calendarFinishes.has(m) ? 2.9 : 1)))
    calendar.visible = cut < .345
    for (const o of solids) {
      o.castShadow = cut < .32
      o.layers.set(cut < .32 ? 0 : 1)
      o.userData.passThrough = cut > .2
      if (!Array.isArray(o.material)) o.material.depthWrite = cut < .01
    }
  }
}
