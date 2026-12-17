import { Group, LatheGeometry, Shape, Vector2 } from 'three'
import { DEG, TAU, tachymeterAngle } from '../engine/gears'
import type { Kinematics } from '../engine/caliberEngine'
import { straps } from './bracelet'
import { artwork, type Finishes } from './finishes'
import { batch, circleHole, disk, extrude, lathe, loft, mount, part, plaque, polygon, print, ring, type XY, type XYZ } from './geometry'
import { arcLabel } from './lettering'

function lugs(parent: Group, f: Finishes) {
  const rows: XYZ[][] = []
  for (let step = 0; step <= 28; step++) {
    const t = step / 28
    const inner = .576 + .015 * t, outer = .983 - .342 * t + .119 * t * t
    const y = .747 + .793 * t
    const z = .185 - .36 * t ** 2.6
    const base = -.235 - .145 * t ** 2
    const lip = .038 + .012 * (1 - t)
    const round = .018 * Math.max(0, 1 - (1 - t) * 16)
    const q = (x: number, h: number): XYZ => [x, y, h]
    rows.push([
      q(inner, z - .033 - round), q(inner + .016, z - .012 - round), q((inner + outer) / 2, z - round),
      q(outer - lip, z - .006 - round), q(outer - .007, z - lip - round),
      q(outer, base + .06 + round), q(outer - .044, base + round),
      q(inner + .022, base + round), q(inner, base + .022 + round),
    ])
  }
  const g = loft(rows, [1, 0, 0, 1, 0, 1, 2, 1, 2], 1, [2])
  for (const side of [-1, 1]) for (const sign of [-1, 1]) {
    const lug = part(parent, g, [f.brushed, f.mirror, f.flank])
    // Mirrored positions with positive determinant preserve the winding during batching.
    if (side !== sign) {
      lug.geometry = g.clone().scale(-1, 1, 1)
      const indices = lug.geometry.index!
      for (let j = 0; j < indices.count; j += 3) {
        const a = indices.getX(j)
        indices.setX(j, indices.getX(j + 2))
        indices.setX(j + 2, a)
      }
    }
    if (sign < 0) lug.rotation.z = Math.PI
    const pin = mount(parent, '', side * .792, sign * 1.365, -.195)
    pin.rotation.y = side * Math.PI / 2
    disk(pin, f.flank, 0, 0, .04, -.016, .008, .003, 32)
    disk(pin, f.mirror, 0, 0, .032, .004, .012, .003, 32)
  }
}

/** A raised double peak, repeated on the dial and crown. */
export function hallmark(parent: Group, f: Finishes, x: number, y: number, z: number, scale = 1) {
  const mark = mount(parent, '', x, y, z)
  mark.scale.setScalar(scale)
  const shape = polygon([[-.088, -.037], [-.043, .042], [-.014, -.007], [.016, .042], [.067, -.037],
    [.044, -.037], [.016, .008], [-.013, -.041], [-.042, .009], [-.067, -.037]])
  part(mark, extrude(shape, 0, .01, .002), [f.index, f.mirror])
  plaque(mark, f.index, .012, .049, .009, .079, .005, 0)
}

function actuators(parent: Group, f: Finishes) {
  // Local +Z becomes the outward radial vector for each actuator.
  const hardware = (name: string, angle: number) => {
    const node = mount(parent, name, 0, 0, -.044)
    node.rotation.z = angle * DEG
    const radial = mount(node)
    radial.rotation.y = Math.PI / 2
    return radial
  }
  const crown = hardware('crown', 0)
  const collar = mount(crown)
  disk(collar, [f.brushed, f.mirror], 0, 0, .151, 1.215, 1.283, .015, 72)
  disk(collar, f.black, 0, 0, .126, 1.28, 1.303)
  disk(collar, f.mirror, 0, 0, .089, 1.274, 1.418)
  for (let j = 0; j < 5; j++) part(collar, ring(.083, .097, 1.31 + .019 * j, 1.32 + .019 * j, .003, 40), f.flank)
  batch(collar)
  const head = mount(crown, 'knob')
  disk(head, f.mirror, 0, 0, .151, 0, .175, .013, 72)
  const flutes: XY[] = []
  for (let i = 0; i < 24; ++i) {
    for (const [t, r] of [[0, .155], [.14, .173], [.5, .173], [.67, .155]]) {
      const a = (i + t) / 24 * TAU
      flutes.push([r * Math.cos(a), r * Math.sin(a)])
    }
  }
  part(head, extrude(polygon(flutes), .012, .159, .005), [f.brushed, f.mirror])
  part(head, ring(.103, .139, .165, .184, .006, 64), [f.brushed, f.mirror])
  disk(head, f.flank, 0, 0, .106, .17, .179)
  hallmark(head, f, 0, 0, .18, .86)
  batch(head)

  function pusher(name: string, angle: number) {
    const p = hardware(name, angle)
    const fixed = mount(p)
    disk(fixed, [f.brushed, f.mirror], 0, 0, .124, 1.213, 1.324, .013, 64)
    disk(fixed, f.black, 0, 0, .098, 1.32, 1.34)
    for (let j = 0; j < 4; j++)
      part(fixed, ring(.118, .131, 1.257 + .015 * j, 1.266 + .015 * j, .003, 48), f.mirror)
    batch(fixed)
    const piston = mount(p, 'piston')
    disk(piston, f.mirror, 0, 0, .083, -.126, .008)
    disk(piston, f.mirror, 0, 0, .132, 0, .084, .013, 64)
    disk(piston, f.brushed, 0, 0, .114, .081, .09, .004, 64)
    batch(piston)
    return piston
  }
  const start = pusher('start', 30), reset = pusher('reset', -30)
  return (k: Kinematics) => {
    head.position.z = 1.302 + k.crownPull * .056
    head.rotation.z = -k.crownAngle
    start.position.z = 1.401 - k.topPress * .0094
    reset.position.z = 1.401 - k.bottomPress * .0094
  }
}

export function makeCase(parent: Group, f: Finishes) {
  const metal = mount(parent, 'hull')
  part(metal, lathe([
    [1.014, -.243], [1.163, -.243], [1.218, -.209], [1.247, -.153], [1.26, -.104],
    [1.26, .083], [1.248, .116], [1.197, .167], [1.174, .178], [1.014, .178], [.994, .158],
    [.994, -.227], [1.014, -.243],
  ], 160, [2, 1, 0, 1, 0, 1, 1, 0, 0, 1, 2, 1]), [f.brushed, f.mirror, f.flank])
  part(metal, ring(1.025, 1.213, .16, .19), f.black)
  lugs(metal, f)
  batch(metal)
  return { drive: actuators(parent, f), band: straps(parent, f) }
}

const markings = [500, 400, 350, 300, 275, 240, 220, 200, 190, 180, 170, 160, 150,
  140, 130, 120, 110, 105, 100, 95, 90, 85, 80, 75, 70, 65, 60]
export function bezelArt() {
  return artwork(2048, 1.235, c => {
    for (const t of markings) {
      const a = tachymeterAngle(t)
      arcLabel(c, String(t), 1.153, a, t > 200 ? .050 : .058, 600, .008, true)
      c.save()
      c.rotate(a)
      c.fillRect(-.0047, -1.112, .0094, .029)
      c.restore()
    }
    arcLabel(c, 'TACHYMÈTRE', 1.147, .373, .05, 600, .075)
    for (let t = 61; t < 500; t++) {
      if (t > 300 && t % 10 || t > 200 && t % 5 || t > 150 && t % 2 || markings.includes(t)) continue
      c.save()
      c.rotate(tachymeterAngle(t))
      c.fillRect(-.0023, -1.097, .0046, .012)
      c.restore()
    }
  })
}

export function makeBezel(parent: Group, f: Finishes) {
  const bezel = mount(parent, 'case')
  const bezelPrint = bezelArt()
  f.bezel.bumpMap = bezelPrint
  f.bezel.bumpScale = -.00175
  part(bezel, lathe([
    [1.002, .181], [1.215, .181], [1.252, .204], [1.252, .244], [1.237, .267], [1.216, .275],
    [1.071, .348], [1.049, .35], [1.037, .338], [1.034, .273], [.988, .207], [.988, .176], [1.002, .181],
  ], 192, [2, 1, 0, 1, 1, 2, 1, 0, 2, 3, 2, 2]), [f.brushed, f.mirror, f.black, f.chapter])
  const profile: XY[] = [[1.066, .31], [1.222, .261], [1.226, .27], [1.221, .28], [1.071, .349], [1.066, .345], [1.066, .31]]
  part(bezel, lathe(profile, 192, undefined, 1.235), f.bezel)
  part(bezel, ring(.983, 1.031, .164, .183, .004, 160), [f.black, f.mirror])
  part(bezel, ring(1.037, 1.058, .335, .352, .004, 160), f.mirror)
  batch(bezel)
  const enamel = f.ink(bezelPrint, [0xf4f3eb, 0x131b28, 0xffdfb8])
  const lettering = part(parent, lathe([[1.221, .2811], [1.071, .3501]], 192, undefined, 1.235), enamel)
  lettering.castShadow = false
  lettering.layers.set(1)
  lettering.userData.passThrough = true
  const points = [new Vector2(1.044, .341), new Vector2(1.044, .363), new Vector2(1.04, .376), new Vector2(1.033, .382)]
  const radius = 7.45
  for (let i = 0; i <= 36; ++i) {
    const x = 1.025 * (1 - i / 36)
    points.push(new Vector2(x, .456 + Math.sqrt(radius ** 2 - x ** 2) - radius))
  }
  const crystal = part(parent, new LatheGeometry(points, 192).rotateX(Math.PI / 2), f.glass)
  crystal.name = 'sapphire'
  crystal.layers.set(1)
  crystal.renderOrder = 10
  crystal.castShadow = false
  crystal.userData.passThrough = true
}

export function makeBack(parent: Group, f: Finishes) {
  const back = mount(parent, 'caseback')
  back.rotation.y = Math.PI
  const cover = mount(back)
  part(cover, lathe([
    [.956, .238], [1.176, .238], [1.201, .255], [1.201, .274], [1.179, .292], [1.15, .295],
    [1.136, .319], [.961, .319], [.93, .289], [.93, .261], [.956, .238],
  ], 160, [2, 1, 0, 1, 0, 1, 2, 1, 2, 0]), [f.brushed, f.mirror, f.flank])
  part(cover, ring(.921, .966, .281, .348, .009, 160), [f.chapter, f.mirror])
  part(cover, ring(.914, .935, .302, .325, .003, 160), f.seal)
  batch(cover)
  const glass = part(back, lathe([[.923, .31], [.914, .318], [0, .318]], 160), f.glass)
  glass.castShadow = false
  glass.renderOrder = 10
  glass.layers.set(1)
  glass.userData.passThrough = true
  return back
}

/** The turned flank is already visible in Studio. Its reverse tooling
 * and inscription are occluded until the camera leaves the front. */
export function* finishBack(back: Group, f: Finishes) {
  const rim = new Shape()
  // Six spanner recesses are part of the cut perimeter, with the bed visible below.
  for (let j = 0; j < 6; ++j) {
    const a = (j - .5) * TAU / 6
    rim.absarc(0, 0, 1.148, a + .045, a + TAU / 6 - .045, false)
    rim.absarc(0, 0, 1.086, a + TAU / 6 - .041, a + TAU / 6 + .041, false)
  }
  rim.closePath()
  rim.holes.push(circleHole(0, 0, .96))
  const blank = extrude(rim, .314, .362, .0065, 54)
  yield
  const cap = mount(back)
  part(cap, blank, [f.brushed, f.mirror])
  batch(cap)
  yield
  const marks = artwork(2048, 1.15, c => {
    const words = ['CALIBRE 01', '32 JEWELS', '28,800 VPH', 'SAPPHIRE CRYSTAL']
    const centers = [0, Math.PI / 2, Math.PI, Math.PI * 1.5]
    words.forEach((word, i) => arcLabel(c, word, 1.026, centers[i], .054, 600, .16, true))
    for (let i = 0; i < 4; i++) arcLabel(c, '·', 1.023, (i + .5) * Math.PI / 2, .115, 700)
    c.lineWidth = .0025
    for (const r of [.98, 1.074]) {
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      c.stroke()
    }
  })
  print(back, f.ink(marks, [0x161820, 0x111620, 0x451d18]), 1.15, .363)
  yield
}
