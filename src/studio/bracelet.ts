import { CatmullRomCurve3, Group, TubeGeometry, Vector3 } from 'three'
import type { Band, Finishes } from './finishes'
import { batch, disk, loft, mount, part, type XYZ } from './geometry'
import { clamp } from '../engine/gears'

/** Arc length on the wrist side of a lug, continued along a more relaxed curve.
 * A common tangent seats end links and the shaped calfskin against the barrel. */
export function strapPath(s: number) {
  const knee = .64, a = Math.min(s, knee), b = Math.max(0, s - knee)
  const bend = .24 + a * .49, angle = bend + .307 * b
  return {
    y: 1.16 + (Math.sin(bend) - Math.sin(.24)) / .49 + (Math.sin(angle) - Math.sin(bend)) / .307,
    z: -.068 + (Math.cos(bend) - Math.cos(.24)) / .49 + (Math.cos(angle) - Math.cos(bend)) / .307,
    angle,
  }
}
function onStrap(s: number, x: number, z: number): XYZ {
  const a = strapPath(s)
  return [x, a.y + z * Math.sin(a.angle), a.z + z * Math.cos(a.angle)]
}
const taper = (s: number) => .586 - .115 * clamp((s - .25) / 1.08)
const track = [1, 0, 0, 1, 2, 1, 0, 1, 2]

/** Convex links have polished shoulders and rounded noses. The central
 * row alternates by half a pitch with the outer rows. */
function link(parent: Group, f: Finishes, s: number, length: number, lane: number) {
  const end = s + length
  const rows: XYZ[][] = []
  const divisions = 10
  for (let step = 0; step <= divisions; step++) {
    const t = [0, .042, .115, .21, .34, .5, .66, .79, .885, .958, 1][step]
    const u = s + length * t
    const width = taper(u)
    const gap = .0047, outer = width - gap
    const mid = width * .414
    const edge = Math.min(t, 1 - t)
    const inset = .017 * Math.max(0, 1 - edge * 14) ** 2
    const a = (lane < 0 ? -outer : lane === 0 ? -mid + gap : mid + gap) + inset
    const b = (lane > 0 ? outer : lane === 0 ? mid - gap : -mid - gap) - inset
    const c = (a + b) / 2
    const rise = lane === 0 ? .022 : 0
    const top = .094 + rise + .011 * Math.sin(Math.PI * t) - .036 * Math.max(0, 1 - edge * 7) ** 2
    const bottom = -.081 + .026 * Math.max(0, 1 - edge * 9) ** 2
    const chamfer = lane === 0 ? .027 : .019
    const q = (x: number, h: number) => onStrap(
      s === 0 ? Math.max(u, (Math.sqrt(1.245 ** 2 - x ** 2) - 1.16) * (1 - t) + t * end) : u, x, h)
    rows.push([
      q(a, top - chamfer), q(a + chamfer, top), q(c, top + .009), q(b - chamfer, top),
      q(b, top - chamfer), q(b, bottom + .018), q(b - .019, bottom), q(a + .019, bottom),
      q(a, bottom + .018),
    ])
  }
  part(parent, loft(rows, track, 1, [2]), [lane === 0 ? f.centreLink : f.brushed, f.mirror, f.flank])
}

function bracelet(parent: Group, f: Finishes) {
  const pitch = .268
  for (const lane of [-1, 0, 1]) {
    const length = lane === 0 ? pitch * 1.67 : pitch * 1.17
    link(parent, f, 0, length - .013, lane)
    for (let k = 0; k < 8; k++) {
      const terminal = lane === 0 && k === 7
      link(parent, f, length + k * pitch, pitch * (terminal ? .5 : 1) - .013, lane)
    }
  }
  for (let i = 1; i <= 8; i++) {
    const s = (i + .66) * pitch - .006
    const { y, z } = strapPath(s)
    const shaft = mount(parent, '', 0, y, z)
    shaft.rotation.y = Math.PI / 2
    const w = taper(s) - .004
    disk(shaft, f.flank, 0, 0, .036, -w, w, .004, 20)
    for (const sign of [-1, 1]) disk(shaft, f.mirror, 0, 0, .021, sign * w - .003, sign * w + .003, .002, 20)
  }
  batch(parent)
}

function leather(parent: Group, f: Finishes) {
  const rows: XYZ[][] = []
  for (let j = 0; j <= 60; j++) {
    const s = j * .041
    const w = taper(s) - .005 - .056 * Math.max(0, j - 57) ** 2 / 9
    const q = (x: number, h: number) => onStrap(s + Math.max(0, .097 - s) * (1 - x * x * 2.4), x, h)
    const pad = .135 - .034 * clamp(s / 1.3)
    rows.push([
      q(-w, .032), q(-w + .021, .056), q(-w + .034, .061), q(-w + .105, .061), q(-w + .122, .065),
      q(-w + .174, pad - .018), q(-w * .38, pad), q(0, pad + .007), q(w * .38, pad), q(w - .174, pad - .018),
      q(w - .122, .065), q(w - .105, .061), q(w - .034, .061), q(w - .021, .056), q(w, .032),
      q(w, -.053), q(w - .022, -.075), q(-w + .022, -.075), q(-w, -.053),
    ])
  }
  part(parent, loft(rows, [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1], 1.08,
    [5, 6, 7, 8, 9]), [f.leather, f.welt])
  for (const sign of [-1, 1]) for (let i = 0; i < 22; i++) {
    const s = .12 + i * .104
    const stitches = [0, .08, .5, .9, 1].map(t => {
      const u = s + t * .081
      return new Vector3(...onStrap(u, sign * (taper(u) - .076 + .007 * t), .057 + .013 * Math.sin(Math.PI * t) ** .28))
    })
    part(parent, new TubeGeometry(new CatmullRomCurve3(stitches), 8, .0066, 6, false), f.thread)
  }
  batch(parent)
}

export function straps(parent: Group, f: Finishes) {
  const links = mount(parent, 'bracelet')
  const hide = mount(parent, 'calfskin')
  const fit = (root: Group, sculpt: typeof bracelet) => {
    const first = mount(root)
    sculpt(first, f)
    const second = first.clone()
    second.rotation.z = Math.PI
    root.add(second)
  }
  fit(links, bracelet)
  return (band: Band) => {
    // Keep one pair of articulated ends. The optional calfskin and all
    // 88 thread loops are made once on first selection.
    if (band === 'Leather' && !hide.children.length) fit(hide, leather)
    links.visible = band === 'Bracelet'
    hide.visible = band === 'Leather'
  }
}
