import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WatchAudio } from '../src/audio/watchAudio'
import { createState } from '../src/engine/caliberEngine'

const toneStarts: number[] = []
const contactStarts: number[] = []
const stops: number[] = []
let contexts = 0
const beat = () => ({ ...createState(new Date(2026, 0, 1)), beats: 1 })
const param = {
  setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {},
}

// Record the graph schedule independently of sound hardware and the operating system mix.
class AudioProbe {
  state = 'suspended'
  destination = {}
  sampleRate = 48000
  currentTime = 0
  constructor() { ++contexts }
  async resume() { this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
  createGain() { return { gain: param, connect: () => this.destination } }
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }
  private source(log: number[]) {
    return {
      connect: (other: unknown) => other,
      start: (when: number) => log.push(when),
      stop: (when: number = 0) => stops.push(when),
      playbackRate: param, frequency: param,
    }
  }
  createOscillator() { return this.source(toneStarts) }
  createBufferSource() { return this.source(contactStarts) }
}

beforeEach(() => {
  vi.stubGlobal('AudioContext', AudioProbe)
  contexts = toneStarts.length = contactStarts.length = stops.length = 0
})
afterEach(() => vi.unstubAllGlobals())

describe('mechanical sound schedule', () => {
  it('does no audio work until opt-in and reuses the graph after muting', async () => {
    const audio = new WatchAudio()
    audio.beat(beat())
    audio.actuate({ type: 'chrono' })
    expect(contexts).toBe(0)
    await audio.enable()
    audio.mute()
    audio.beat(beat())
    expect(toneStarts).toEqual([])
    await audio.enable()
    expect(contexts).toBe(1)
    audio.close()
  })

  it.each([[1, 0.009], [0.25, 0.036], [0.05, 0.18]] as const)(
    'separates the unlock and impulse at %sx and cancels pending transients on pause', async (speed, gap) => {
      const audio = new WatchAudio()
      await audio.enable()
      audio.beat({ ...beat(), speed })
      expect(toneStarts[0]).toBe(0)
      expect(toneStarts[2]).toBeCloseTo(gap, 8)
      expect(contactStarts).toHaveLength(2)
      expect(contactStarts[1] - contactStarts[0]).toBeCloseTo(gap, 8)
      audio.actuate({ type: 'pause' })
      expect(stops.filter(t => !t)).toHaveLength(toneStarts.length + contactStarts.length)
    })

  it.each([60, 3600] as const)('limits accelerated beat clusters to 8 Hz at %ix', async speed => {
    const audio = new WatchAudio()
    await audio.enable()
    for (let frame = 0; frame < 240; ++frame) {
      audio.beat({ ...beat(), speed, realTime: frame / 240, beats: 120 })
    }
    expect(toneStarts).toHaveLength(8 * 4)
  })

  it('silences a locked, braked or depleted train while preserving manual clicks and hammer strikes', async () => {
    const audio = new WatchAudio()
    await audio.enable()
    for (const state of [{ beats: 0 }, { crown: 2 as const }, { powerReserveHours: 0 }, { paused: true }]) {
      audio.beat({ ...beat(), ...state })
    }
    expect(toneStarts).toEqual([])
    audio.actuate({ type: 'turn', detents: 1 })
    expect(toneStarts).toHaveLength(3)
    audio.actuate({ type: 'chrono' })
    expect(toneStarts).toHaveLength(7)
    audio.actuate({ type: 'reset' })
    expect(toneStarts).toContain(0.054)
    expect(contactStarts).toHaveLength(4)
  })
})
