import {
  BufferAttribute, BufferGeometry, CircleGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, LatheGeometry, Matrix3, Matrix4, Mesh, Path, Shape, Vector2, Vector3,
  type Material, type Object3D,
} from 'three'
import { TAU } from '../engine/gears'

export type XY = [number, number]
export type XYZ = [number, number, number]
export type Metal = Material | Material[]

export function mount(parent: Object3D, name = '', x = 0, y = 0, z = 0) {
  const node = new Group()
  node.name = name
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

export function part(parent: Object3D, geo: BufferGeometry, finish: Metal, x = 0, y = 0, z = 0) {
  const item = new Mesh(geo, finish)
  item.position.set(x, y, z)
  item.castShadow = item.receiveShadow = true
  parent.add(item)
  return item
}

/** The axial section travels counterclockwise, from the underside towards the outside.
 * Separate normals at each tool change keep the lathe tracks and bevels razor sharp. */
export function lathe(profile: XY[], segments = 128, tracks?: number[], planarRadius?: number) {
  const pairs: Vector2[] = []
  for (let i = 1; i < profile.length; ++i) {
    pairs.push(new Vector2(...profile[i - 1]), new Vector2(...profile[i]))
  }
  const body = new LatheGeometry(pairs, segments)
  const { normal, uv, position } = body.attributes
  const indices: number[] = []
  const n = pairs.length
  body.clearGroups()
  for (let j = 0; j < n; j += 2) {
    const a = pairs[j], b = pairs[j + 1]
    const r = b.y - a.y, z = a.x - b.x
    const len = Math.hypot(r, z) || 1
    const first = indices.length
    for (let i = 0; i <= segments; ++i) {
      const phase = i / segments * TAU
      const k = i * n + j
      for (const h of [k, k + 1]) {
        normal.setXYZ(h, r * Math.sin(phase) / len, z / len, r * Math.cos(phase) / len)
        if (planarRadius) uv.setXY(h, .5 + position.getX(h) / (2 * planarRadius), .5 - position.getZ(h) / (2 * planarRadius))
        else uv.setXY(h, i / segments, pairs[j + h - k].y + pairs[j + h - k].x)
      }
      if (i < segments) {
        if (a.x > 0) indices.push(k, k + n, k + 1)
        if (b.x > 0) indices.push(k + n, k + n + 1, k + 1)
      }
    }
    if (tracks) body.addGroup(first, indices.length - first, tracks[j / 2] ?? 0)
  }
  body.setIndex(indices)
  return body.rotateX(Math.PI / 2)
}

export function ring(inner: number, outer: number, lo: number, hi: number, bevel = .004, segments = 96) {
  const b = Math.min(bevel, (hi - lo) * .46, (outer - inner) * .4)
  const rim: XY[] = [[outer - b, lo], [outer, lo + b], [outer, hi - b], [outer - b, hi]]
  const p: XY[] = inner > 0
    ? [[inner + b, lo], ...rim, [inner + b, hi], [inner, hi - b], [inner, lo + b], [inner + b, lo]]
    : [[0, lo], ...rim, [0, hi]]
  return lathe(p, segments, [0, 1, 0, 1, 0, 1, 0, 1], outer)
}

export function disk(parent: Object3D, mat: Metal, x: number, y: number, r: number,
  lo: number, hi: number, bevel = .004, detail = 48) {
  return part(parent, ring(0, r, lo, hi, bevel, detail), mat, x, y)
}

export const polygon = (points: XY[]) => new Shape(points.map(p => new Vector2(...p)))
export function circleHole(x: number, y: number, radius: number, clockwise = true) {
  return new Path().absarc(x, y, radius, 0, TAU, clockwise)
}

/** ExtrudeGeometry emits two triangles (a,b,d and b,c,d) per side quad.
 * Smooth the highlight along each continuous machined edge. Never average
 * across the width of a bevel, a sharp corner, a drilled hole or a tooth. */
function polishContour(geo: ExtrudeGeometry, rounds: number) {
  const { normal, position } = geo.attributes
  const stride = (1 + 2 * rounds) * 6
  const start = geo.groups[1].start
  const a = new Vector3(), b = new Vector3()
  let seam = start
  for (let i = start; i < position.count; i += stride) {
    const close = position.getX(i + 1) === position.getX(seam) && position.getY(i + 1) === position.getY(seam)
    const next = close ? seam : i + stride
    if (close) seam = i + stride
    if (next >= position.count) continue
    a.fromBufferAttribute(normal, i + rounds * 6 + 1)
    b.fromBufferAttribute(normal, next + rounds * 6)
    if (a.dot(b) < .94) continue
    for (let j = 0; j < stride; j += 6) {
      const u = i + j, v = next + j
      a.fromBufferAttribute(normal, u + 1).add(b.fromBufferAttribute(normal, v)).normalize()
      for (const k of [u + 1, u + 3, u + 4, v, v + 2, v + 5]) normal.setXYZ(k, a.x, a.y, a.z)
    }
  }
}

/** Extrusion heights include both bevels. The engine's gear pitch is measured at
 * the full section. A negative offset keeps the outer silhouette on the design line. */
export function extrude(shape: Shape, lo: number, hi: number, bevel = .004, curves = 16, rounds = 1) {
  const b = Math.min((hi - lo) * .45, bevel)
  const geometry = new ExtrudeGeometry(shape, {
    depth: hi - lo - b * 2, bevelEnabled: true, bevelSegments: rounds, bevelSize: b, bevelOffset: -b,
    bevelThickness: b, curveSegments: curves, steps: 1,
  }).translate(0, 0, lo + b)
  if (curves >= 12) polishContour(geometry, rounds)
  // A uniform tool pitch on the cut metal faces. Planar artwork provides
  // its own registration after extrusion.
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 2.4 * uv.getX(i), 2.4 * uv.getY(i))
  return geometry
}

export function planar(geo: BufferGeometry, radius: number) {
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, .5 + position.getX(i) / (2 * radius), .5 + position.getY(i) / (2 * radius))
  return geo
}

export function plaque(parent: Object3D, mat: Metal, width: number, height: number, depth: number,
  x: number, y: number, z: number, b = .002) {
  const w = width / 2, h = height / 2
  return part(parent, extrude(polygon([[-w, -h], [w, -h], [w, h], [-w, h]]), 0, depth, b), mat, x, y, z)
}

/** Thin ink or enamel on a machined surface. Never contributes to the AO depth prepass. */
export function print(parent: Object3D, mat: Material, radius: number, z: number, x = 0, y = 0) {
  const m = part(parent, new CircleGeometry(radius, 160), mat, x, y, z)
  m.castShadow = false
  m.layers.set(1)
  m.userData.passThrough = true
  return m
}

/** Loft cross sections along the length of the bracelet. Keep a smooth normal
 * along each track and a separate pair of vertices on either side of a facet. */
export function loft(rows: XYZ[][], tracks: number[], uvScale = 1, smoothJoints: number[] = []) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const geo = new BufferGeometry()
  const n = rows[0].length
  for (let j = 0; j < n; ++j) {
    const start = idx.length
    for (let i = 0; i < rows.length; ++i) {
      const k = pos.length / 3
      for (const p of [rows[i][j], rows[i][(j + 1) % n]]) {
        pos.push(...p)
        uv.push((p[0] + .6) * uvScale, (p[1] - p[2]) * uvScale)
      }
      if (i) idx.push(k - 2, k - 1, k, k - 1, k + 1, k)
    }
    geo.addGroup(start, idx.length - start, tracks[j])
  }
  for (const end of [0, rows.length - 1]) {
    const k = pos.length / 3, start = idx.length
    for (const p of rows[end]) { pos.push(...p); uv.push(p[0] * uvScale, p[2] * uvScale) }
    for (let i = 1; i < n - 1; i++) {
      if (end === 0) idx.push(k, k + i + 1, k + i)
      else idx.push(k, k + i, k + i + 1)
    }
    geo.addGroup(start, idx.length - start, 1)
  }
  geo.setIndex(idx)
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  // Use continuous highlights across arched surfaces but retain tool-cut edges.
  const normals = geo.attributes.normal
  const l = new Vector3(), r = new Vector3()
  for (const j of smoothJoints) for (let i = 0; i < rows.length; ++i) {
    const a = 2 * ((j - 1) * rows.length + i) + 1, b = 2 * (j * rows.length + i)
    l.fromBufferAttribute(normals, a).add(r.fromBufferAttribute(normals, b)).normalize()
    for (const v of [a, b]) normals.setXYZ(v, l.x, l.y, l.z)
  }
  return geo
}

/** Fold a rigid subassembly into one indexed draw per finish. Split only on
 * actual articulation boundaries. Reuse vertices within a given material group. */
export function batch(root: Group) {
  interface Chunk {
    p: number[]; n: number[]; uv: number[]; idx: number[]
  }
  const chunks = new Map<Material, Chunk>()
  root.updateWorldMatrix(true, true)
  const inverse = new Matrix4().copy(root.matrixWorld).invert()
  const v = new Vector3()
  const owned = new Set<BufferGeometry>()
  root.traverse(o => {
    if (!(o instanceof Mesh)) return
    const g: BufferGeometry = o.geometry
    const transform = new Matrix4().multiplyMatrices(inverse, o.matrixWorld)
    const normals = new Matrix3().getNormalMatrix(transform)
    const { position, normal, uv } = g.attributes
    const mats: Material[] = Array.isArray(o.material) ? o.material : [o.material]
    const groups = Array.isArray(o.material) && g.groups.length ? g.groups :
      [{ start: 0, count: g.index?.count ?? position.count, materialIndex: 0 }]
    // The source index is dense. A zero entry denotes a new vertex, with
    // already transformed indices stored plus one. Non-indexed extrusions
    // never reuse a vertex and need no lookup table.
    const lookups = new Map<Material, Uint32Array>()
    for (const group of groups) {
      const mat = mats[group.materialIndex ?? 0]
      if (!chunks.has(mat)) chunks.set(mat, { p: [], n: [], uv: [], idx: [] })
      const dest = chunks.get(mat)!
      let seen = lookups.get(mat)
      if (!seen && g.index) {
        seen = new Uint32Array(position.count)
        lookups.set(mat, seen)
      }
      for (let k = group.start; k < group.start + group.count; k++) {
        const id = g.index ? g.index.getX(k) : k
        if (seen && seen[id]) {
          dest.idx.push(seen[id] - 1)
          continue
        }
        const target = dest.p.length / 3
        if (seen) seen[id] = target + 1
        v.fromBufferAttribute(position, id).applyMatrix4(transform)
        dest.p.push(v.x, v.y, v.z)
        v.fromBufferAttribute(normal, id).applyNormalMatrix(normals)
        dest.n.push(v.x, v.y, v.z)
        dest.uv.push(uv.getX(id), uv.getY(id))
        dest.idx.push(target)
      }
    }
    owned.add(g)
  })
  root.clear()
  owned.forEach(g => g.dispose())
  for (const [mat, data] of chunks) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(data.p), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(data.n), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(data.uv), 2))
    g.setIndex(data.idx)
    if ('anisotropy' in mat && mat.anisotropy) stableTangents(g)
    part(root, g, mat)
  }
  return root
}

/** UV derivatives collapse on edge-on cuts. Never pass a zero bitangent to the
 * anisotropic GGX shader. Its NaNs would propagate across the HDR bloom pyramid. */
export function stableTangents(geo: BufferGeometry) {
  geo.computeTangents()
  const { normal, tangent } = geo.attributes
  const n = new Vector3(), t = new Vector3()
  for (let i = 0; i < normal.count; ++i) {
    t.fromBufferAttribute(tangent, i)
    if (t.lengthSq() > .8) continue
    n.fromBufferAttribute(normal, i)
    if (Math.abs(n.x) < .9) t.set(1, 0, 0)
    else t.set(0, 1, 0)
    t.addScaledVector(n, -t.dot(n)).normalize()
    tangent.setXYZW(i, t.x, t.y, t.z, 1)
  }
  return geo
}
