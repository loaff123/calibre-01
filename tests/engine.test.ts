import { describe, expect, it } from 'vitest'
import { DEG, TAU, gearAngle, chronoMeshes, trainAt } from '../src/engine/gears'
import { amplitudeAt, command, createState, formatChrono, impulse, sample, step } from '../src/engine/caliberEngine'
import type { CaliberState } from '../src/engine/types'

const at = (h = 0, m = 0, s = 0, d = 31) => createState(new Date(2026, 0, d, h, m, s))
const run = (s: CaliberState, frames: number, dt = 0.05) => {
  for (let i = 0; i < frames; ++i) s = step(s, dt)
  return s
}
const pull = (s: CaliberState) => command(s, { type: 'crown' })
const turn = (s: CaliberState, detents = 1) => command(s, { type: 'turn', detents })
const startStop = (s: CaliberState) => command(s, { type: 'chrono' })
const reset = (s: CaliberState) => command(s, { type: 'reset' })
const pause = (s: CaliberState) => command(s, { type: 'pause' })
const speed = (s: CaliberState, speed: CaliberState['speed']) => command(s, { type: 'speed', speed })

describe('the 4 Hz escapement', () => {
  it('initializes from the supplied local clock and date without mutating input', () => {
    const s = at(21, 6, 42, 16)
    expect(s).toMatchObject({ time: 76002, date: 16, speed: 1, paused: false, powerReserveHours: 36.5, crown: 0 })
    Object.freeze(s)
    expect(run(s, 20).time).toBeCloseTo(s.time + 1, 8)
    expect(s.time).toBe(76002)
  })

  it('centers the cubic impulse and locks outside it', () => {
    const samples = [-0.49, -0.18, -0.09, 0, 0.09, 0.18, 0.49].map(u => impulse((2 + u) / 2))
    for (const [i, p] of [0, 0, 0.15625, 0.5, 0.84375, 1, 1].entries()) {
      expect(samples[i].progress).toBeCloseTo(p, 12)
      expect(samples[i].fork / DEG).toBeCloseTo(-11 + 22 * p, 11)
    }
    expect(impulse(1.25).fork).toBeCloseTo(samples[6].fork, 12)
    expect(impulse(1.6).fork / DEG).toBeCloseTo(-11, 12)
    expect(samples[6].seconds - samples[0].seconds).toBeCloseTo(0.125, 12)
  })

  it('advances exactly one half tooth per beat, including a frozen dwell in slow motion', () => {
    let s = speed(startStop(at()), 0.05)
    const first = sample(s)
    let beats = 0
    for (let frame = 1; frame <= 150; frame++) {
      const prev = sample(s)
      s = step(s, 1 / 60)
      const k = sample(s)
      beats += s.beats
      expect(k.chronoSeconds - first.chronoSeconds).toBeCloseTo(k.smallSeconds - first.smallSeconds, 10)
      expect(k.train.fourth - first.train.fourth).toBeCloseTo(k.smallSeconds - first.smallSeconds, 10)
      expect(k.train.escape - first.train.escape).toBeCloseTo(-16 * (k.smallSeconds - first.smallSeconds), 10)
      expect(k.minute - first.minute).toBeCloseTo((k.smallSeconds - first.smallSeconds) / 60, 10)
      if (frame >= 30 && frame <= 120) {
        expect(k.train).toEqual(prev.train)
        expect(k.chronoSeconds).toEqual(prev.chronoSeconds)
      }
    }
    expect(beats).toBe(1)
    expect((first.train.escape - sample(s).train.escape) / DEG).toBeCloseTo(12, 9)
    expect(s.oscPhase).toBeCloseTo(0.5, 12)
  })

  it('emits an event on the zero crossing and keeps coupled teeth aligned', () => {
    let s = startStop(at())
    for (let n = 1; n <= 200; n++) {
      s = step(s, 0.005)
      expect(s.beats).toBe(n % 25 === 0 ? 1 : 0)
      if (n > 30) {
        const k = sample(s)
        const [drive, central] = chronoMeshes(k.clutch)
        expect(k.coupling).toBeCloseTo(gearAngle(drive, k.train.fourth), 10)
        expect(k.chronoWheel).toBeCloseTo(gearAngle(central, k.coupling), 10)
      }
    }
  })
})

describe('true time and display time', () => {
  it('clamps a background frame, crosses midnight, and integrates all beats analytically', () => {
    const s = step(speed(startStop(at(23, 59)), 3600), 30)
    expect(s.date).toBe(1)
    expect(s.time).toBeCloseTo(120, 9)
    expect(s.chrono).toBe(180)
    expect(s.beats).toBe(1440)
    expect(s.powerReserveHours).toBeCloseTo(36.45, 10)
    expect(s.realTime).toBe(0.05)
    expect(sample(s).minute).toBeCloseTo(120 * TAU / 3600, 8)
    expect(sample(s).counter / DEG).toBeCloseTo(36, 8)
    expect(step(s, -5).time).toBe(s.time)
    expect(step(s, Number.NaN).time).toBe(s.time)
  })

  it.each([60, 3600] as const)('limits the oscillator and sweeps across 60 fps at %ix', rate => {
    const s = speed(startStop(at()), rate)
    const a = step(s, 1 / 60)
    const b = step(a, 1 / 60)
    expect(b.visualPhase - a.visualPhase).toBeCloseTo(2.5 / 60, 12)
    expect(sample(b).fork).toBeCloseTo(impulse(b.visualPhase).fork, 12)
    expect(sample(b).balance).toBeCloseTo(Math.sin(TAU * b.visualPhase) * b.amplitude * DEG, 10)
    for (const key of ['chronoSeconds', 'smallSeconds'] as const) {
      const delta = sample(b)[key] - sample(a)[key]
      expect(delta).toBeGreaterThan(0)
      expect(delta).toBeLessThan(0.15)
      if (rate === 60) expect(delta).toBeCloseTo(TAU / 60, 12)
    }
    expect(sample(b).train.escape).not.toBe(sample(a).train.escape)
    expect(b.time).toBeCloseTo(rate / 30, 9)
    expect(sample(b).train.center).toBeCloseTo(trainAt(b.time).center, 8)
  })

  it('follows the torque curve, exhausts eight turns exactly and damps the last swing', () => {
    expect(amplitudeAt(48)).toBe(300)
    expect(amplitudeAt(5.76)).toBeCloseTo(255, 9)
    expect(amplitudeAt(0.000001)).toBeCloseTo(90, 1)
    expect(amplitudeAt(0)).toBe(0)
    const full = speed(startStop(turn(at(), 20)), 3600)
    expect(full.powerReserveHours).toBe(48)
    const empty = run(full, 960)
    expect(empty.powerReserveHours).toBe(0)
    expect(empty.time).toBeCloseTo(0, 7)
    expect(empty.date).toBe(2)
    expect(empty.chrono).toBeCloseTo(48 * 3600, 6)
    const later = run(empty, 12)
    expect(later.amplitude).toBeCloseTo(empty.amplitude / Math.E, 8)
    expect(later.time).toBe(empty.time)
    expect(later.chrono).toBe(empty.chrono)
    expect(later.oscPhase).toBe(empty.oscPhase)
    expect(sample(later).clutch).toBe(1)
    expect(step(turn(later), 0.05).chrono).toBeGreaterThan(later.chrono)
    const partial = step({ ...full, powerReserveHours: 1 / 3600 }, 0.05)
    expect(partial.powerReserveHours).toBe(0)
    expect(partial.time).toBe(1)
    expect(partial.chrono).toBe(1)
  })
})

describe('keyless works and chronograph', () => {
  it('winds, quick-sets both ways, hacks, and rolls the date only at midnight', () => {
    let s = turn(at(23, 59))
    expect(s.powerReserveHours).toBe(38.3)
    s = turn(pull(s))
    expect(s.date).toBe(1)
    s = turn(s, -1)
    expect(s.date).toBe(31)
    s = pull(s)
    expect(s.crown).toBe(2)
    expect(run(s, 20).time).toBe(s.time)
    s = turn(s)
    expect(s.date).toBe(1)
    expect(s.time).toBe(240)
    expect(turn(s, -1).date).toBe(31)
    expect(pull(s).crown).toBe(0)
    const wound = command(s, { type: 'wind' })
    expect(wound.crown).toBe(0)
    expect(wound.powerReserveHours).toBeCloseTo(40.1, 10)
    expect(turn(pull(pull(at(11, 59)))).date).toBe(31)
    expect(run(at(11, 59, 59), 21).date).toBe(31)
    expect(run(at(23, 59, 59), 21).date).toBe(1)
  })

  it('syncs the 24-hour display, restores a stalled watch and preserves elapsed time', () => {
    const start = { ...pause(pull(pull(startStop(at())))), powerReserveHours: 0, chrono: 9 }
    const s = command(start, { type: 'sync', now: new Date(2026, 3, 6, 13, 4, 7) })
    expect(s).toMatchObject({ crown: 0, time: 47047, date: 6, paused: false, chrono: 9, chronoRunning: true })
    expect(s.powerReserveHours).toBeGreaterThanOrEqual(12)
    expect(step(s, 0.05).chrono).toBeGreaterThan(9)
  })

  it('keeps the clutch engaged during hacking, and runs tactile springs on real time', () => {
    const started = startStop(at())
    const s = pull(pull(run(started, 20)))
    const h = run(s, 20)
    expect(h.chrono).toBe(s.chrono)
    expect(h.powerReserveHours).toBe(s.powerReserveHours)
    expect(h.amplitude).toBeLessThan(0.01)
    expect(h.chronoRunning).toBe(true)
    expect(sample(h).clutch).toBe(1)
    expect(sample(h).column / DEG).toBeCloseTo(22.5, 9)
    expect(run(pull(h), 20).chrono).toBeCloseTo(s.chrono + 1, 9)
    const stopped = startStop(h)
    expect(sample(stopped).topPress).toBe(6)
    expect(sample(run(stopped, 8)).topPress).toBe(0)
    expect(sample(run(stopped, 8)).column / DEG).toBeCloseTo(45, 9)
    expect(sample(run(stopped, 8)).clutch).toBe(0)
    expect(run(pull(stopped), 20).chrono).toBe(h.chrono)
  })

  it('returns along the shortest path and immediately counts again after a flyback', () => {
    const s = run(speed(startStop(at()), 60), 39)
    const real = speed(s, 1)
    expect(real.chrono).toBeCloseTo(117, 9)
    expect(sample(real).counter / DEG).toBeCloseTo(12, 8)
    const fly = reset(real)
    expect(fly.chrono).toBe(0)
    expect(sample(fly).chronoSeconds / DEG).toBeCloseTo(-18, 7)
    expect(sample(fly).bottomPress).toBe(6)
    expect(sample(step(fly, 0.04)).chronoSeconds).toBeGreaterThan(sample(fly).chronoSeconds)
    const returned = run(fly, 4)
    expect(returned.chrono).toBeCloseTo(0.2, 9)
    expect(sample(returned).counter).toBe(0)
    expect(sample(returned).chronoSeconds).toBeCloseTo(sample(returned).smallSeconds - sample(real).smallSeconds, 9)
  })

  it('can reset when stopped, paused, hacked, or out of power', () => {
    const s = run(startStop(at()), 80)
    for (const inert of [startStop(s), pause(s), pull(pull(s)), { ...s, powerReserveHours: 0 }]) {
      const after = run(reset(inert), 4)
      expect(after.chrono).toBe(0)
      expect(sample(after).chronoSeconds).toBe(0)
      expect(sample(after).counter).toBe(0)
      expect(after.chronoRunning).toBe(inert.chronoRunning)
    }
    const held = pause(startStop(at()))
    expect(sample(run(held, 10)).clutch).toBe(1)
    expect(run(held, 10).oscPhase).toBe(0)
  })
})

describe('long runs and interrupted controls', () => {
  it('holds every displayed time hand still through a dwell late in the day', () => {
    const s = speed(at(23, 48, 11), 0.05)
    const before = run(s, 47, 1 / 60)
    const after = run(before, 45, 1 / 60)
    expect(sample(before).minute).toBe(sample(after).minute)
    expect(sample(before).hour).toBe(sample(after).hour)
    expect(sample(before).smallSeconds).toBe(sample(after).smallSeconds)
    expect(sample(before).train).toEqual(sample(after).train)
  })

  it('keeps elapsed minutes beyond the two digit boundary', () => {
    expect(formatChrono(0)).toBe('00:00.0')
    expect(formatChrono(12.349)).toBe('00:12.3')
    expect(formatChrono(60)).toBe('01:00.0')
    expect(formatChrono(6000)).toBe('100:00.0')
    expect(formatChrono(48 * 3600)).toBe('2880:00.0')
  })

  it('winds the knurling smoothly under pause and leaves virtual time untouched', () => {
    const s = turn(pause(at()))
    const a = sample(s)
    const b = sample(step(s, 0.02))
    const c = sample(run(s, 20))
    expect(b.crownAngle).toBeGreaterThan(a.crownAngle)
    expect(b.crownAngle).toBeLessThan(c.crownAngle)
    expect(c.crownAngle).toBeCloseTo(30 * DEG, 7)
    expect(c.smallSeconds).toBe(0)
    expect(c.wind).not.toBe(0)
  })

  it('does not introduce a second return impulse if the reset pusher is tapped twice', () => {
    const timed = startStop(run(startStop(at()), 120))
    const mid = step(reset(timed), 0.028)
    expect(sample(reset(mid)).chronoWheel).toBeCloseTo(sample(mid).chronoWheel, 10)
  })

  it('restores the true hand angles when leaving fast mode', () => {
    const s = speed(startStop(at(12, 55, 0)), 3600)
    const elapsed = run(s, 34, 1 / 60)
    const normal = speed(elapsed, 1)
    const k = sample(normal)
    expect(k.chronoSeconds).toBeCloseTo(34 * TAU, 8)
    expect(k.counter).toBeCloseTo(34 * 12 * DEG, 9)
    expect(k.smallSeconds).toBeCloseTo((12 * 3600 + 89 * 60) / 60 * TAU, 8)
    expect(normal.time).toBe(13 * 3600 + 29 * 60)
  })

  it('conserves barrel energy, chrono time and oscillator phase over mixed rates and step sizes', () => {
    let s = startStop(at(23, 59, 12))
    let elapsed = 0
    let count = 0
    const rates = [0.05, 0.25, 1, 60, 3600] as const
    for (let i = 1; i <= 4000; i++) {
      s = speed(s, rates[Math.floor(i / 79) % 5])
      const dt = (i % 57) / 1000
      elapsed += s.speed * Math.min(dt, 0.05)
      s = step(s, dt)
      count += s.beats
    }
    expect(s.powerReserveHours).toBeCloseTo(36.5 - elapsed / 3600, 8)
    expect(s.chrono).toBeCloseTo(elapsed, 7)
    expect(s.time).toBeCloseTo((86352 + elapsed) % 86400, 7)
    expect(s.oscPhase).toBeCloseTo(4 * (86352 + elapsed), 7)
    expect(count).toBe(Math.floor(elapsed * 8))
  })
})

describe('horizontal clutch indexing and readable accelerated stops', () => {
  it('picks up the closest tooth without a spoke jump after a long stop', () => {
    const stopped = pause(run(at(9, 28, 9), 507))
    const before = sample(stopped)
    const started = startStop(stopped)
    expect(sample(started).chronoWheel).toBeCloseTo(before.chronoWheel, 9)
    const seated = sample(run(started, 4))
    expect(Math.abs(seated.chronoWheel - before.chronoWheel)).toBeLessThanOrEqual(3 * DEG + 1e-9)
    const [, pair] = chronoMeshes(1)
    const shift = (seated.chronoWheel - gearAngle(pair, seated.coupling)) * 60 / TAU
    expect(shift).toBeCloseTo(Math.round(shift), 9)
    const stoppedAgain = startStop(run(started, 4))
    expect(sample(stoppedAgain).chronoWheel).toBeCloseTo(seated.chronoWheel, 9)
    expect(sample(run(stoppedAgain, 4)).chronoWheel).toBeCloseTo(seated.chronoWheel, 9)
  })

  it('settles on the actual tachymeter reading after stopping an accelerated sweep', () => {
    const running = step(speed(startStop(at()), 3600), 15 / 3600)
    const stopped = startStop(running)
    expect(sample(stopped).chronoSeconds).toBeCloseTo(sample(running).chronoSeconds, 9)
    expect(sample(run(stopped, 4)).chronoSeconds / DEG).toBeCloseTo(90, 9)
    const backedOff = speed(running, 60)
    expect(sample(backedOff).smallSeconds / DEG).toBeCloseTo(90, 9)
    expect(sample(backedOff).chronoSeconds / DEG).toBeCloseTo(90, 9)
  })

  it('interrupts an accelerated stop with a manual reset without reintroducing the sweep', () => {
    const running = step(speed(startStop(at()), 3600), 22 / 3600)
    const braking = step(startStop(running), 0.038)
    const returning = reset(braking)
    expect(sample(returning).chronoSeconds).toBeCloseTo(sample(braking).chronoSeconds, 9)
    expect(sample(run(returning, 4)).chronoSeconds).toBe(0)
  })
})
