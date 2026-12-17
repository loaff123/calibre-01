export const SPEEDS = [0.05, 0.25, 1, 60, 3600] as const
export type Speed = typeof SPEEDS[number]
export type Crown = 0 | 1 | 2
export type Point = Readonly<{ x: number; y: number }>

export type Command =
  | { type: 'chrono' | 'reset' | 'pause' | 'wind' | 'crown' }
  | { type: 'turn'; detents: number }
  | { type: 'speed'; speed: Speed }
  | { type: 'sync'; now: Date }

/** Scalar state only. All elapsed times are seconds, reserve is hours, phase is cycles. */
export interface CaliberState {
  time: number
  date: number
  speed: Speed
  paused: boolean
  crown: Crown
  powerReserveHours: number
  oscPhase: number
  phaseError: number
  amplitude: number
  beats: number
  chronoRunning: boolean
  chrono: number
  chronoTicks: number
  visualPhase: number
  visualSeconds: number
  visualChrono: number
  realTime: number
  topAt: number
  bottomAt: number
  clutchFrom: number
  columnSteps: number
  parkedWheel: number
  toothIndex: number
  pickupOffset: number
  stopOffset: number
  resetSeconds: number
  resetCounter: number
  clockCorrection: number
  settingOffset: number
  pull: number
  brake: number
  crownAngle: number
  knurl: number
  windingAngle: number
  arbor: number
}
