import { clamp, distance, P } from '../src/engine/gears'
import type { Point } from '../src/engine/types'

import type { Part } from '../src/studio/parts'

// Historical projection and hit-test math, retained for the original regression suite only.
export const MODES = ['dial', 'loupe', 'cutaway', 'exploded', 'caseback'] as const
export type Mode = typeof MODES[number]
export const MARGIN = 24
export const FORESHORTENING = 0.64
// Larger clearances around the lugs, the recording lever and the minute hand.
// Offsets run from the exhibition back to the sapphire crystal.
const STACK_Y = [3.32, 1.98, 1.02, -0.59, -2, -3.32] as const
export const STACK_HALF_HEIGHT = STACK_Y[0] + 0.82

/** Width and height come from the inner grid cell, after the header, controls and panels. */
export function fitStage(width: number, height: number, mode: Mode, ratio: number) {
  const exploded = mode === 'exploded'
  const h = Math.max(0, height - MARGIN * 2)
  const w = Math.max(0, width - MARGIN * 2)
  const halfHeight = exploded ? STACK_HALF_HEIGHT : 1.62
  const halfWidth = exploded ? 2.1 : 1.58
  const tagWidth = w < 300 ? 32 : 36
  const clearance = exploded ? Infinity : (w / 2 - tagWidth - 4) / 1.215
  const scale = Math.max(1, Math.min(h / (2 * halfHeight), w / (2 * halfWidth), clearance))
  const dpr = clamp(ratio || 1, 1, 2.5)
  const pillBeside = scale * 1.51 + 57 <= w / 2
  const lensRadius = Math.min(105, scale * 0.595, w * 0.29, h * 0.3)
  return { width, height, dpr, scale, lensRadius, pillBeside, tagWidth, halfWidth, halfHeight }
}
export type Layout = ReturnType<typeof fitStage>

export function lensPoint(p: Point, layout: Layout): Point {
  const { width, height, scale, lensRadius } = layout
  const f = Math.max(1, Math.hypot(p.x, p.y) / 0.84)
  const xmax = Math.max(0, (width / 2 - lensRadius - 6) / scale)
  const ymax = Math.max(0, (height / 2 - lensRadius - 6) / scale)
  const y = clamp(p.y / f, -ymax, ymax)
  // Tangents normal to the crown and the 30° pushers keep both caps in sight.
  const r = lensRadius / scale
  const safeRight = Math.min(xmax, 1.225 - r, (1.244 - r - 0.5 * Math.abs(y)) / Math.cos(Math.PI / 6))
  return { x: clamp(p.x / f, -xmax, safeRight), y }
}

export const layerY = (index: number) => STACK_Y[index]

export function partAt(p: Point, mode: Mode, coupling: Point): Part {
  const r = Math.hypot(p.x, p.y)
  if (mode === 'dial') {
    if (r > 0.99) return 'case'
    if (distance(p, P.fourth) < 0.27) return 'seconds'
    if (distance(p, P.counter) < 0.27) return 'counter'
    if (distance(p, { x: 0, y: 0.47 }) < 0.245) return 'reserve'
    if (distance(p, { x: 0.38, y: 0.38 }) < 0.12) return 'date'
    if (r < 0.21) return 'hands'
    return 'dial'
  }
  const rear = mode === 'caseback'
  const q = rear ? { x: -p.x, y: p.y } : p
  if (r > 0.922) return rear ? 'bridge' : 'case'
  if (distance(q, P.balance) < 0.246) return 'balance'
  if (distance(q, P.escape) < 0.153 || distance(q, P.fork) < 0.114) return 'escape'
  if (rear) {
    if (distance(q, P.barrel) < 0.195) return 'barrel'
    if (distance(q, P.third) < 0.16) return 'third'
    return 'bridge'
  }
  if (distance(q, P.column) < 0.136) return 'column'
  if (distance(q, coupling) < 0.13) return 'clutch'
  if (distance(q, P.recorder) < 0.084) return 'minute'
  if (distance(q, P.counter) < 0.149 || (q.y > 0.13 && q.y < 0.28 && q.x > 0.02 && q.x < 0.64)) return 'heart'
  if (r < 0.19) return 'central'
  if (distance(q, P.fourth) < 0.2) return 'fourth'
  if (distance(q, P.barrel) < 0.39) return 'barrel'
  if (distance(q, P.third) < 0.295) return 'third'
  return r > 0.71 ? 'plate' : 'bridge'
}
