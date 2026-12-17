import { DEG, clamp, smooth } from '../engine/gears'
import type { Band, View } from './options'
import type { XYZ } from './geometry'
import { LAYERS } from './model'
import { strapPath } from './bracelet'

export type { StudioState } from './options'
export const FOV = 32
const half = Math.tan(FOV * DEG / 2)
export interface Pose {
  az: number
  el: number
  distance: number
  roll: number
  target: XYZ
}
export function pose(az: number, el: number, roll: number, distance: number, target: XYZ): Pose {
  return { az: az * DEG, el: el * DEG, roll: roll * DEG, distance, target }
}

type Extent = [x: number, y: number, z: number, offset: number]
const plates: Extent[] = []
const lugs: Extent[] = []
const straps: Extent[] = []
LAYERS.forEach(([, offset], i) => {
  const r = [1.205, .95, 1, 1.266, 1, .982, 1.265][i]
  const z = [-.327, -.179, -.04, 0, .16, .25, .312][i]
  for (let k = 0; k < 36; ++k)
    plates.push([r * Math.cos(k * 10 * DEG), r * Math.sin(k * 10 * DEG), z, offset])
})
for (const sign of [-1, 1]) for (const side of [-1, 1]) {
  lugs.push([side * .8, sign * 1.54, -.38, 0])
  for (const s of [.43, 1, 1.75, 2.46]) {
    const a = strapPath(s)
    straps.push([side * .586, sign * (a.y + .12), a.z, 0])
  }
}

/** Frame a perspective stack in an asymmetric safe rectangle. For an extent
 * (x,y,q) in camera axes the screen ordinate is (y - aimY) / (distance - q).
 * Intersect the four frustum constraints to find the closest possible eye. */
export function explodedPose(w: number, h: number, band: Band, amount = 1): Pose {
  const portrait = w / h < 1.04
  const p = portrait ? pose(14, 66, 71, 0, [0, 0, 0]) : pose(60, -22, -24, 0, [0, 0, 0])
  const ca = Math.cos(p.az), sa = Math.sin(p.az), ce = Math.cos(p.el), se = Math.sin(p.el)
  const cr = Math.cos(p.roll), sr = Math.sin(p.roll)
  const short = w > h && h <= 500
  const topPad = short ? 54 : w <= 715 ? 113 : w <= 1110 ? 65 : 83
  const basePad = short ? 67 : w <= 825 ? 190 : w <= 1110 ? (portrait ? 151 : 94) : 112
  const side = half * w / h * .922
  const top = half * Math.max(.24, 1 - topPad * 2 / h)
  const bottom = half * Math.min(-.18, basePad * 2 / h - 1)
  const centre = (LAYERS[0][1] + LAYERS[6][1]) * .5 * amount
  let left = Infinity, right = -Infinity, upper = -Infinity, lower = Infinity
  for (const points of [plates, lugs, straps]) {
    if (points === straps && band === 'Head') continue
    for (const [u, v, z0, offset] of points) {
      const x = cr * u - sr * v, y = sr * u + cr * v, z = z0 + offset * amount - centre
      const d = sa * x + ca * z
      const q = d * ce + y * se, across = x * ca - z * sa, up = y * ce - d * se
      right = Math.max(right, across + side * q)
      left = Math.min(left, across - side * q)
      upper = Math.max(upper, up + top * q)
      lower = Math.min(lower, up + bottom * q)
    }
  }
  p.distance = Math.max((right - left) / (2 * side), (upper - lower) / (top - bottom))
  const dx = (right + left) / 2, dy = (upper + lower - (top + bottom) * p.distance) / 2
  p.target = [dx * ca - dy * se * sa, dy * ce, centre - dx * sa - dy * se * ca]
  return p
}

/** Preserve the selected angle when the user separates the parts from a
 * normal preset. Never reframe a freely orbited or zoomed-in camera. */
export function scrubDistance(p: Pose, w: number, h: number, amount: number) {
  if (!amount) return p.distance
  const ca = Math.cos(p.az), sa = Math.sin(p.az), ce = Math.cos(p.el), se = Math.sin(p.el)
  const cr = Math.cos(p.roll), sr = Math.sin(p.roll)
  let distance = p.distance
  for (const [u, v, z0, offset] of plates) {
    const x = cr * u - sr * v - p.target[0], y = sr * u + cr * v - p.target[1]
    const z = z0 + offset * amount - p.target[2], d = sa * x + ca * z
    distance = Math.max(distance, d * ce + y * se + Math.max(
      Math.abs(x * ca - z * sa) * h / w / .906, Math.abs(y * ce - d * se) / .788,
    ) / half)
  }
  return p.distance + (distance - p.distance) * smooth(clamp(amount / .35))
}

export function preset(view: View, w: number, h: number, band: Band, amount = Number(view === 'Explode')) {
  const aspect = w / h
  const mobileLift = w <= 700 ? -.24 * clamp((1 - aspect) / .5) : 0
  const vertical = h < 500 ? 7.2 : 6.23
  const distance = Math.max(vertical, 5.62 / aspect)
  switch (view) {
    case 'Studio': return pose(21, -15, 14, distance, [.05, mobileLift - .024, .07])
    case 'Dial': return pose(0, 0, 0, Math.max(vertical, 5.78 / aspect), [.035, mobileLift, .074])
    case 'Escapement': return pose(195, -13, 0, Math.max(1.52, 1.66 / aspect), [-.085, -.399 + mobileLift / 4, -.149])
    case 'Caseback': return pose(171, 9, 4, distance, [.027, mobileLift, -.16])
    case 'Explode': return explodedPose(w, h, band, amount)
  }
}
