import { Path, Shape, Vector2 } from 'three'
import { DEG, GOING, TAU, chronoMeshes, involuteAngle } from '../engine/gears'
import { circleHole, extrude, type XY } from './geometry'

// Front is +Z. Each mating pair shares a full-depth section. Shafts, plate
// lands, levers and the second train occupy distinct axial intervals.
export const TIERS = {
  barrel: [.028, .044], center: [-.005, .01], third: [-.034, -.018],
  fourth: [-.064, -.048], escape: [-.086, -.072], chrono: [-.114, -.093],
  balance: [-.134, -.106], hairspring: [-.16, -.149], yoke: [-.144, -.123],
  lever: [-.179, -.155], bridge: [-.247, -.207],
} as const
export const TRAIN = GOING.map((pair, i) => ({
  ...pair, tier: [TIERS.barrel, TIERS.center, TIERS.third, TIERS.fourth][i],
}))
export const CHRONO = chronoMeshes(1)

export type Profile = 'involute' | 'club' | 'column'
export function toothOutline(pitch: number, teeth: number, profile: Profile = 'involute') {
  const step = TAU / teeth, m = 2 * pitch / teeth
  const root = profile === 'club' ? .084 : profile === 'column' ? .096 : pitch - 1.26 * m
  const tip = profile === 'club' ? .133 : profile === 'column' ? .118 : pitch + (teeth <= 8 ? .86 : .94) * m
  const base = Math.max(root, pitch * Math.cos(20 * DEG))
  const vertices: XY[] = []
  const point = (a: number, r: number) => vertices.push([Math.cos(a) * r, Math.sin(a) * r])
  const small = teeth <= 15
  const half = (r: number) => Math.max(.023 * step, involuteAngle(r, pitch, teeth) - .039 * m / r)
  for (let i = 0; i < teeth; i++) {
    const a = step * i
    if (profile === 'club') {
      // A club tooth has a narrow shank, a locking face and a broad impulse plane.
      point(a - .47 * step, root)
      point(a - .21 * step, root)
      point(a - .09 * step, .122)
      point(a + .15 * step, tip)
      point(a + .3 * step, tip - .001)
      point(a + .27 * step, .124)
      point(a + .16 * step, .121)
      point(a + .01 * step, root)
    } else if (profile === 'column') {
      point(a - .48 * step, root)
      point(a - .28 * step, tip)
      point(a - .17 * step, tip)
      point(a + .49 * step, root)
    } else {
      point(a - .5 * step, root)
      // Relief below the base circle keeps short pinion leaves clear of the
      // approaching tooth. The pitch section follows the engine involute.
      const foot = small ? half(base) * .72 : half(base) + step * .025
      if (base > root) point(a - foot, root)
      const n = small ? 6 : 3
      for (let j = 0; j <= n; ++j) {
        const r = base + (tip - base) * j / n
        point(a - half(r), r)
      }
      for (let j = n; j >= 0; --j) {
        const r = base + (tip - base) * j / n
        point(a + half(r), r)
      }
      if (base > root) point(a + foot, root)
    }
  }
  return { vertices, root, tip }
}

function pierce(blank: Shape, arms: number, inner: number, outer: number) {
  for (let i = 0; i < arms; ++i) {
    const start = TAU * i / arms, end = start + TAU / arms
    const hole = new Path()
    const fillet = Math.min((outer - inner) * .13, outer * .057)
    const a = .051, b = Math.min(.28, .7 / arms)
    hole.absarc(0, 0, outer, end - a - .055, start + a + .055, true)
    const corner = (r: number, phi: number): XY => [r * Math.cos(phi), r * Math.sin(phi)]
    hole.quadraticCurveTo(...corner(outer, start + a), ...corner(outer - fillet, start + a))
    hole.lineTo(...corner(inner + fillet, start + b))
    hole.quadraticCurveTo(...corner(inner, start + b), ...corner(inner, start + b + .1))
    hole.absarc(0, 0, inner, start + b + .1, end - b - .1, false)
    hole.quadraticCurveTo(...corner(inner, end - b), ...corner(inner + fillet, end - b))
    hole.lineTo(...corner(outer - fillet, end - a))
    hole.quadraticCurveTo(...corner(outer, end - a), ...corner(outer, end - a - .055))
    hole.closePath()
    blank.holes.push(hole)
  }
}

/** A negative arm count denotes the hollow barrel. */
export function wheelGeometry(pitch: number, teeth: number, tier: readonly [number, number],
  arms = 5, profile: Profile = 'involute') {
  const { vertices, root } = toothOutline(pitch, teeth, profile)
  const blank = new Shape(vertices.map(([x, y]) => new Vector2(x, y)))
  if (arms > 0) pierce(blank, arms, Math.max(root * .21, .018), root * .861)
  if (arms < 0) blank.holes.push(circleHole(0, 0, root * .909))
  const b = profile === 'involute' ? Math.min(.0014, .115 * 2 * pitch / teeth) : .0017
  return extrude(blank, tier[0], tier[1], b, arms < 0 ? 48 : 6)
}
