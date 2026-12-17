import {
  BufferGeometry, Curve, DynamicDrawUsage, Float32BufferAttribute, Group, Sphere,
  TubeGeometry, Vector3, type BufferAttribute,
} from 'three'
import { TAU, clamp } from '../engine/gears'
import { part } from './geometry'
import type { Finishes } from './finishes'

/** Keep both hooks seated and the ribbon inextensible. A linear lower bound
 * on pitch leaves room for the .0054-wide strip. The exponential term moves
 * the remaining slack between the wall and the arbor. Solve its curvature
 * once per reserve change, using Simpson integration of polar arc length. */
export function drumCurve(turns: number) {
  const winding = 5.3 + clamp(turns, 0, 8)
  const omega = winding * TAU
  const pitch = .00665 * winding, slack = .3073 - .0497 - pitch
  const length = (q: number) => {
    const steps = 64
    const scale = q ? slack / Math.expm1(q) : 0
    let sum = 0
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, e = Math.exp(q * t)
      const r = .0497 + pitch * t + (q ? scale * (e - 1) : slack * t)
      const dr = pitch + (q ? scale * q * e : slack)
      const weight = (i === 0 || i === steps) ? 1 : i % 2 ? 4 : 2
      sum += weight * Math.sqrt(dr * dr + omega * omega * r * r)
    }
    return sum / (3 * steps)
  }
  let lo = -16, hi = 16
  for (let i = 0; i < 23; i++) {
    const mid = (lo + hi) / 2
    if (length(mid) > 8.91) lo = mid
    else hi = mid
  }
  const q = (lo + hi) / 2, k = slack / Math.expm1(q)
  return (t: number) => ({
    r: .0497 + pitch * t + k * Math.expm1(q * t),
    a: (1 - t) * omega + .48,
  })
}

export function mainspring(parent: Group, f: Finishes) {
  const segments = 1024
  const shape = [
    [-.0027, .027], [-.0027, .058], [-.0017, .0595], [.0017, .0595],
    [.0027, .058], [.0027, .027], [.0017, .026], [-.0017, .026],
  ]
  const n = shape.length
  const index: number[] = []
  const g = new BufferGeometry()
  const vertices = new Float32BufferAttribute(new Float32Array((segments + 1) * n * 3), 3)
  vertices.setUsage(DynamicDrawUsage)
  g.setAttribute('position', vertices)
  for (let i = 0; i < segments; i++) for (let j = 0; j < n; ++j) {
    const a = i * n + j, b = i * n + (j + 1) % n
    index.push(a, a + n, b, a + n, b + n, b)
  }
  g.setIndex(index)
  g.boundingSphere = new Sphere(new Vector3(0, 0, .04), .32)
  part(parent, g, f.edge)
  let previous = -Infinity
  let angle = 0
  return (turns: number) => {
    if (Math.abs(turns - previous) < 1e-5) return angle
    previous = turns
    const curve = drumCurve(turns)
    angle = curve(0).a
    for (let i = 0; i <= segments; ++i) {
      const { r, a } = curve(i / segments)
      const c = Math.cos(a), s = Math.sin(a)
      for (let j = 0; j < n; ++j) {
        const [dr, z] = shape[j]
        vertices.setXYZ(i * n + j, (r + dr) * c, (r + dr) * s, z)
      }
    }
    vertices.needsUpdate = true
    g.computeVertexNormals()
    return angle
  }
}

// Compensate for angular travel by distributing the change in mean
// radius over a half-sine. Neither end of the spiral moves radially.
function breath(scale: number, angle: number) {
  return .13525 * (scale - 1) / (1 + angle / (TAU * 10))
}

export function hairPoint(t: number, scale: number, angle: number) {
  // The two ends remain on the stud and the moving collet respectively.
  const r = .033 + .151 * t + breath(scale, angle) * Math.sin(t * Math.PI)
  const a = -.61 + TAU * (t - 1) * 10 - (1 - t) * angle
  return { r, a }
}

class Spiral extends Curve<Vector3> {
  constructor() { super() }
  override getPoint(t: number, v = new Vector3()) {
    const { a, r } = hairPoint(t, 1, 0)
    return v.set(r * Math.cos(a), r * Math.sin(a), -.155)
  }
}

export function hairspring(parent: Group, f: Finishes) {
  const slices = 448, sides = 6, radius = .0028
  const tube = new TubeGeometry(new Spiral(), slices, radius, sides, false)
  const pos = tube.attributes.position as BufferAttribute, normals = tube.attributes.normal as BufferAttribute
  pos.setUsage(DynamicDrawUsage)
  normals.setUsage(DynamicDrawUsage)
  tube.boundingSphere = new Sphere(new Vector3(0, 0, -.155), .195)
  const mesh = part(parent, tube, f.blue)
  mesh.castShadow = true
  const cross = Array.from({ length: sides + 1 }, (_, i) => [Math.cos(TAU * i / sides), Math.sin(TAU * i / sides)])
  let previous = -Infinity
  return (scale: number, angle: number) => {
    if (Math.abs(previous - angle) < 1e-6) return
    previous = angle
    // A shared dynamic vertex buffer keeps the tube circular as the spiral
    // tightens. Nothing is allocated on the GPU during an oscillation.
    for (let j = 0; j <= slices; ++j) {
      const t = j / slices
      const { r, a } = hairPoint(t, scale, angle)
      const c = Math.cos(a), s = Math.sin(a)
      const dr = .151 + breath(scale, angle) * Math.PI * Math.cos(t * Math.PI)
      const tangent = Math.atan2(-dr, (TAU * 10 + angle) * r)
      const nx = Math.cos(a + tangent), ny = Math.sin(a + tangent)
      for (let k = 0; k <= sides; k++) {
        const index = j * (sides + 1) + k
        const [p, z] = cross[k]
        normals.setXYZ(index, p * nx, p * ny, z)
        pos.setXYZ(index, r * c + p * nx * radius, r * s + p * ny * radius, -.155 + z * radius)
      }
    }
    pos.needsUpdate = normals.needsUpdate = true
  }
}
