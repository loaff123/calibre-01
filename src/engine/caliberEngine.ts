import { DEG, TAU, chronoMeshes, clamp, gearAngle, smooth, trainAt } from './gears'
import type { CaliberState, Command, Crown } from './types'

const DAY = 86400
const secondAngle = TAU / 60
const [engagedDriver, engagedCoupler] = chronoMeshes(1)
const toothPitch = TAU / engagedCoupler.zB
const seatedWheel = (fourth: number) => gearAngle(engagedCoupler, gearAngle(engagedDriver, fourth))
const wrap = (v: number, max: number) => v - Math.floor(v / max) * max
const wrappedDate = (date: number) => 1 + wrap(date - 1, 31)
const shortest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const localTime = (now: Date) => 3600 * now.getHours() + 60 * now.getMinutes() + now.getSeconds() + now.getMilliseconds() / 1000
const nearInteger = (v: number) => Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v

export function amplitudeAt(hours: number): number {
  const r = clamp(hours / 48)
  if (r === 0) return 0
  if (r < 0.12) return 90 + 165 * (r / 0.12) ** 1.65
  return 255 + 45 * ((r - 0.12) / 0.88) ** 0.45
}

/** Zero crossings are the middle of each impulse. The half-beat origin makes t(0) = 0. */
export function impulse(phase: number) {
  const beat = phase * 2
  const n = Math.round(beat)
  const u = beat - n
  const progress = smooth(clamp((u + 0.18) / 0.36))
  return {
    progress,
    seconds: (n + progress - 0.5) / 8,
    fork: (n % 2 === 0 ? 1 : -1) * (2 * progress - 1) * 11 * DEG,
  }
}

export function createState(now: Date): CaliberState {
  const time = localTime(now)
  const ticks = impulse(time * 4).seconds
  return {
    time, date: now.getDate(), speed: 1, paused: false, crown: 0,
    powerReserveHours: 36.5, amplitude: amplitudeAt(36.5),
    oscPhase: time * 4, phaseError: 0, beats: 0,
    chronoRunning: false, chrono: 0, chronoTicks: 0,
    visualPhase: time * 4, visualSeconds: ticks, visualChrono: 0,
    realTime: 0, topAt: -1, bottomAt: -1, clutchFrom: 0,
    columnSteps: 0, parkedWheel: seatedWheel(trainAt(ticks).fourth), toothIndex: 0,
    pickupOffset: 0, stopOffset: 0, resetSeconds: 0, resetCounter: 0,
    clockCorrection: 0, settingOffset: 0, pull: 0, brake: 0,
    crownAngle: 0, knurl: 0, windingAngle: 0, arbor: 0,
  }
}

export const isRunning = (s: CaliberState) => !s.paused && s.crown !== 2 && s.powerReserveHours > 0

function calendar(s: CaliberState, delta: number) {
  const t = nearInteger(s.time + delta)
  const days = Math.floor(t / DAY)
  return { time: t - days * DAY, date: wrappedDate(s.date + days) }
}

/** Constant work per frame, including a frame that crosses thousands of beats. */
export function step(s: CaliberState, dt: number): CaliberState {
  const realDt = Number.isFinite(dt) ? clamp(dt, 0, 0.05) : 0
  const available = s.powerReserveHours * 3600
  const simDt = isRunning(s) ? Math.min(realDt * s.speed, available) : 0
  const left = available - simDt
  const powerReserveHours = simDt === 0 ? s.powerReserveHours : left < 1e-6 ? 0 : left / 3600
  const target = s.crown === 2 ? 0 : amplitudeAt(powerReserveHours)
  const tau = s.crown === 2 ? 0.08 : target === 0 ? 0.6 : 0.12
  const amplitude = target + (s.amplitude - target) * Math.exp(-realDt / tau)
  const follow = (value: number, target: number, decay: number) => {
    const gap = (value - target) * Math.exp(-realDt / decay)
    return Math.abs(gap) < 1e-9 ? target : target + gap
  }
  const next: CaliberState = {
    ...s, realTime: s.realTime + realDt, powerReserveHours,
    amplitude: amplitude < 0.0001 ? 0 : amplitude,
    beats: 0, pull: follow(s.pull, s.crown, 0.046),
    brake: follow(s.brake, Number(s.crown === 2), 0.08),
    settingOffset: follow(s.settingOffset, 0, 0.052),
    knurl: follow(s.knurl, s.crownAngle, 0.028), arbor: follow(s.arbor, s.windingAngle, 0.045),
  }
  if (simDt === 0) return next

  // Compensated addition keeps the eighth-second boundaries stable at small time steps.
  const advance = 4 * simDt - s.phaseError
  const oscPhase = s.oscPhase + advance
  const phaseError = (oscPhase - s.oscPhase) - advance
  const beats = Math.floor(oscPhase * 2) - Math.floor(s.oscPhase * 2)
  const ticked = impulse(oscPhase).seconds
  const tickDelta = ticked - impulse(s.oscPhase).seconds
  const chrono = s.chronoRunning ? nearInteger(s.chrono + simDt) : s.chrono
  const chronoTicks = s.chronoRunning ? s.chronoTicks + tickDelta : s.chronoTicks
  const fast = s.speed > 1
  const runningRealDt = simDt / s.speed
  // One real turn per second at 60x is already a smooth sweep. Only 3600x needs a proxy for the seconds hands.
  const sweep = runningRealDt * (s.speed === 60 ? 60 : 83)
  return {
    ...next, ...calendar(s, simDt), oscPhase, phaseError, beats, chrono, chronoTicks,
    visualPhase: fast ? s.visualPhase + 2.5 * runningRealDt : oscPhase,
    visualSeconds: fast ? s.visualSeconds + sweep : ticked,
    visualChrono: fast ? s.visualChrono + (s.chronoRunning ? sweep : 0) : chronoTicks,
  }
}

function wind(s: CaliberState, detents: number): CaliberState {
  const added = Math.min(48 - s.powerReserveHours, 1.8 * Math.abs(detents))
  return {
    ...s, crown: 0, powerReserveHours: s.powerReserveHours + added,
    crownAngle: s.crownAngle + detents * 30 * DEG,
    windingAngle: s.windingAngle - added * TAU / 6,
  }
}

/** All user input, including time synchronization, is explicit and replayable. */
export function command(s: CaliberState, action: Command): CaliberState {
  switch (action.type) {
    case 'pause': return { ...s, paused: !s.paused }
    case 'speed': return {
      ...s, speed: action.speed,
      ...(action.speed <= 1 && {
        visualPhase: s.oscPhase, visualSeconds: impulse(s.oscPhase).seconds, visualChrono: s.chronoTicks, stopOffset: 0,
      }),
      ...(action.speed === 60 && {
        visualSeconds: s.oscPhase / 4, visualChrono: s.chrono, stopOffset: 0,
      }),
    }
    case 'crown': return { ...s, crown: (s.crown + 1) % 3 as Crown }
    case 'wind': return wind(s, 1)
    case 'turn': {
      const n = Math.trunc(action.detents)
      if (!n || !Number.isFinite(n)) return s
      if (s.crown === 0) return wind(s, n)
      const crownAngle = s.crownAngle + n * 30 * DEG
      if (s.crown === 1) return { ...s, crownAngle, date: wrappedDate(s.date + n) }
      const delta = n * 300
      return {
        ...s, ...calendar(s, delta), crownAngle,
        clockCorrection: wrap(s.clockCorrection + delta, DAY), settingOffset: s.settingOffset - delta,
      }
    }
    case 'sync': {
      const time = localTime(action.now)
      return {
        ...s, time, date: action.now.getDate(), paused: false, crown: 0, clockCorrection: 0, settingOffset: 0,
        powerReserveHours: s.powerReserveHours === 0 ? 12 : s.powerReserveHours,
        oscPhase: time * 4, phaseError: 0, visualPhase: time * 4,
        visualSeconds: impulse(time * 4).seconds, beats: 0,
      }
    }
    case 'chrono': {
      const k = sample(s)
      // A wheel with 60 equal teeth has 60 equivalent mesh phases. Select the
      // nearest valley to the parked rim before the yoke closes, preserving spoke continuity.
      const seated = seatedWheel(k.train.fourth)
      const toothIndex = Math.round((k.chronoWheel - seated) / toothPitch)
      const pickupOffset = k.chronoWheel - (seated + toothIndex * toothPitch)
      const returning = s.resetSeconds * flyback(s.realTime - s.bottomAt)
      // The 3600x sweep is illustrative. Once braked, show the measured interval
      // on the reciprocal scale, easing out the difference as the clutch opens.
      const visualChrono = s.chronoRunning && s.speed === 3600 ? s.chrono : s.visualChrono
      const stopOffset = shortest(k.chronoSeconds - returning - visualChrono * secondAngle)
      return {
        ...s, chronoRunning: !s.chronoRunning, columnSteps: s.columnSteps + 1,
        topAt: s.realTime, clutchFrom: k.clutch, toothIndex, pickupOffset,
        visualChrono, stopOffset, parkedWheel: k.chronoWheel - returning,
      }
    }
    case 'reset': {
      const k = sample(s)
      return {
        ...s, bottomAt: s.realTime, chrono: 0, chronoTicks: 0, visualChrono: 0, stopOffset: 0,
        resetSeconds: shortest(k.chronoSeconds), resetCounter: shortest(k.counter),
        parkedWheel: k.chronoWheel - shortest(k.chronoSeconds),
      }
    }
  }
}

const press = (age: number) => 6 * (1 - smooth(clamp((age - 0.034) / 0.122)))
const flyback = (age: number) => {
  const u = clamp(age / 0.14)
  return (1 - smooth(u)) * Math.exp(-2 * u) * Math.cos(3.2 * u)
}

/** Angles are clockwise in screen space. Gears start at +X and hands at 12 o'clock. */
export function sample(s: CaliberState) {
  const fast = s.speed > 1
  const ticks = impulse(s.oscPhase).seconds
  const oscillator = impulse(s.visualPhase)
  const trueTrain = trainAt(fast ? s.oscPhase / 4 : ticks)
  const train = fast ? {
    ...trueTrain,
    fourth: trainAt(s.visualSeconds).fourth,
    escape: trainAt(s.visualPhase / 4).escape,
  } : trueTrain
  const topAge = s.realTime - s.topAt
  const bottomAge = s.realTime - s.bottomAt
  const slide = smooth(clamp(topAge / 0.105))
  const clutch = s.clutchFrom + (Number(s.chronoRunning) - s.clutchFrom) * slide
  const [drive, , minuteMesh] = chronoMeshes(clutch)
  const coupling = gearAngle(drive, train.fourth)
  const returnFactor = flyback(bottomAge)
  const chronoSeconds = s.visualChrono * secondAngle + s.resetSeconds * returnFactor + s.stopOffset * (1 - slide)
  const counter = Math.floor(s.chrono / 60) * 12 * DEG + s.resetCounter * returnFactor
  // A friction fit lets the hand and heart return without changing the tooth phase
  // of the continuously driven rim. The stopped rim follows the hammer on reset.
  const chronoWheel = s.chronoRunning
    ? seatedWheel(train.fourth) + s.toothIndex * toothPitch + s.pickupOffset * (1 - slide)
    : s.parkedWheel + s.resetSeconds * returnFactor
  // Use the stepped coordinate directly during a lock. Subtracting two independently
  // accumulated clocks here would introduce sub-picoradian motion between impulses.
  const time = wrap((fast ? s.oscPhase / 4 : ticks) + s.clockCorrection, DAY) + s.settingOffset
  const balance = Math.sin(TAU * s.visualPhase) * s.amplitude * DEG
  return {
    train, ticks, balance, fork: oscillator.fork,
    springScale: 1 + 0.105 * balance / (300 * DEG),
    barrelTurns: s.powerReserveHours / 6 + (s.windingAngle - s.arbor) / TAU, wind: s.arbor,
    clutch, coupling, couplingCenter: drive.b, chronoWheel,
    column: (s.columnSteps - 1 + smooth(clamp(topAge / 0.09))) * 22.5 * DEG,
    recorder: gearAngle({ ...minuteMesh, alpha: minuteMesh.alpha + Math.PI, zA: 30, zB: 15 }, counter),
    hour: time * TAU / 43200, minute: time * TAU / 3600,
    smallSeconds: s.visualSeconds * secondAngle, chronoSeconds, counter,
    reserve: (-65 + s.powerReserveHours / 48 * 130) * DEG,
    topPress: press(topAge), bottomPress: press(bottomAge),
    hammer: Math.sin(Math.PI * clamp(bottomAge / 0.16)),
    crownPull: s.pull, crownAngle: s.knurl,
    blur: fast && isRunning(s), brake: s.brake,
  }
}

export type Kinematics = ReturnType<typeof sample>

export function formatClock(time: number) {
  const seconds = Math.floor(time)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':')
}

export function formatChrono(seconds: number) {
  const tenths = Math.floor(nearInteger(seconds * 10))
  const mm = String(Math.floor(tenths / 600)).padStart(2, '0')
  const ss = String(Math.floor(tenths / 10) % 60).padStart(2, '0')
  return mm + ':' + ss + '.' + tenths % 10
}
