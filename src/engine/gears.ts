import type { Point } from './types'

export const TAU = Math.PI * 2
export const DEG = Math.PI / 180
export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(v, max))
export const smooth = (x: number) => x * x * (3 - 2 * x)
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export const tachymeterAngle = (unitsPerHour: number) => (3600 / unitsPerHour) * 6 * DEG

/** One unit = the radius inside the dial rehaut. Screen y increases downwards. */
export const P = {
  barrel: { x: 0.22, y: -0.39 },
  center: { x: 0, y: 0 },
  third: { x: -0.27, y: -0.27 },
  fourth: { x: -0.46, y: 0 },
  escape: { x: -0.32, y: 0.23 },
  fork: { x: -0.12, y: 0.34 },
  balance: { x: 0.10, y: 0.47 },
  counter: { x: 0.46, y: 0 },
  recorder: { x: 0.268, y: Math.sqrt(0.2025 ** 2 - (0.46 - 0.268) ** 2) },
  column: { x: 0.54, y: -0.34 },
} as const

export function mesh(a: Point, zA: number, b: Point, zB: number) {
  const d = distance(a, b)
  const module = 2 * d / (zA + zB)
  const alpha = Math.atan2(b.y - a.y, b.x - a.x)
  let ra = module * zA / 2
  let rb = module * zB / 2
  // A moving bearing can put a product one ulp from closure. Preserve the larger
  // pitch radius and recover the smaller as the exact residual in that case.
  if (ra + rb !== d) {
    if (ra > rb) rb = d - ra
    else ra = d - rb
  }
  return { a, b, zA, zB, d, alpha, module, ra, rb }
}

export type Mesh = ReturnType<typeof mesh>
export const gearAngle = ({ alpha, zA, zB }: Mesh, driver: number) =>
  alpha + Math.PI - (driver - alpha) * (zA / zB) + Math.PI / zB

/** Half tooth width in radians at a given radius on a 20 degree involute flank. */
export function involuteAngle(radius: number, pitch: number, teeth: number) {
  const pressure = 20 * DEG
  const base = pitch * Math.cos(pressure)
  const a = Math.acos(clamp(base / radius))
  return Math.PI / (2 * teeth) + (Math.tan(pressure) - pressure) - (Math.tan(a) - a)
}

export const GOING = [
  mesh(P.barrel, 72, P.center, 12),
  mesh(P.center, 60, P.third, 8),
  mesh(P.third, 64, P.fourth, 8),
  mesh(P.fourth, 96, P.escape, 6),
] as const

// Wheel and pinion are keyed to a common arbor. Carry the tooth offset through every mesh.
export function trainAt(tickedSeconds: number) {
  const barrel = -TAU * tickedSeconds / 21600
  const center = gearAngle(GOING[0], barrel)
  const third = gearAngle(GOING[1], center)
  const fourth = gearAngle(GOING[2], third)
  const escape = gearAngle(GOING[3], fourth)
  return { barrel, center, third, fourth, escape }
}

const pivotRadius = 0.3
const engaged = -Math.acos(0.23 / pivotRadius)
export function clutchCenter(engagement: number): Point {
  const angle = engaged - (1 - clamp(engagement)) * 5 * DEG
  return {
    x: P.fourth.x + pivotRadius * Math.cos(angle),
    y: pivotRadius * Math.sin(angle),
  }
}
const minuteMesh = mesh(P.recorder, 15, P.counter, 30)
export function chronoMeshes(engagement: number) {
  const clutch = clutchCenter(engagement)
  return [
    mesh(P.fourth, 60, clutch, 40),
    mesh(clutch, 40, P.center, 60),
    minuteMesh,
  ] as const
}

export function layer3(engagement: number) {
  const [drive, , minute] = chronoMeshes(engagement)
  const wheel = (id: string, p: Point, tip: number, ...mates: string[]) => ({ ...p, id, tip, mates })
  return [
    wheel('driver', P.fourth, drive.ra + drive.module, 'coupler'),
    wheel('coupler', drive.b, drive.rb + drive.module, 'seconds'),
    wheel('seconds', P.center, drive.ra + drive.module),
    wheel('minute', P.recorder, minute.ra + minute.module, 'counter'),
    wheel('counter', P.counter, minute.rb + minute.module),
    wheel('column', P.column, 0.118),
  ]
}
