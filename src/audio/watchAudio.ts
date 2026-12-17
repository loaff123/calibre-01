import type { CaliberState, Command } from '../engine/types'
import { isRunning } from '../engine/caliberEngine'

/** Brief, high-passed contact noise with a reproducible attack. Generated at the device rate. */
function impact(ctx: AudioContext) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.014), ctx.sampleRate)
  const data = b.getChannelData(0)
  let seed = 28800, previous = 0
  for (let i = 0; i < data.length; ++i) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const white = seed / 2147483648 - 1
    const t = i / ctx.sampleRate
    data[i] = (white - 0.72 * previous) * Math.min(1, t * 8000) * Math.exp(-t * 550)
    previous = white
  }
  return b
}

/** Modal resonances plus a transient at each mechanical contact. No audio work before opt-in. */
export class WatchAudio {
  private ctx?: AudioContext
  private bus?: GainNode
  private lastBeat = -1
  private tickSide = false
  private noise?: AudioBuffer
  private pending = new Map<AudioScheduledSourceNode, boolean>()

  async enable() {
    const ctx = this.ctx ??= new AudioContext()
    if (!this.bus) {
      this.bus = ctx.createGain()
      this.bus.connect(ctx.destination)
      this.noise = impact(ctx)
    }
    await ctx.resume()
    this.bus.gain.setValueAtTime(0.34, ctx.currentTime)
    this.lastBeat = -1
  }

  mute() {
    this.cancel(true)
    if (this.ctx && this.bus) {
      this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.006)
      void this.ctx.suspend()
    }
  }

  close() {
    if (this.ctx) void this.ctx.close()
    this.ctx = undefined
    this.bus = undefined
    this.noise = undefined
    this.pending.clear()
  }

  private cancel(all = false) {
    for (const [source, isBeat] of this.pending) {
      if (all || isBeat) {
        source.stop()
        this.pending.delete(source)
      }
    }
  }

  private schedule(source: AudioScheduledSourceNode, at: number, beat: boolean) {
    this.pending.set(source, beat)
    source.onended = () => this.pending.delete(source)
    source.start(at)
  }

  private contact(volume: number, rate: number, delay = 0, beat = false) {
    const ctx = this.ctx
    if (!ctx || !this.bus || !this.noise || ctx.state !== 'running') return
    const at = ctx.currentTime + delay
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = this.noise
    source.playbackRate.setValueAtTime(rate, at)
    gain.gain.setValueAtTime(volume, at)
    source.connect(gain).connect(this.bus)
    this.schedule(source, at, beat)
  }

  private partial(hz: number, volume: number, duration: number, delay = 0, endPitch = 0.88, beat = false) {
    const ctx = this.ctx
    if (!ctx || !this.bus || ctx.state !== 'running') return
    const at = ctx.currentTime + delay
    const oscillator = ctx.createOscillator()
    const envelope = ctx.createGain()
    oscillator.frequency.setValueAtTime(hz, at)
    oscillator.frequency.exponentialRampToValueAtTime(hz * endPitch, at + duration)
    envelope.gain.setValueAtTime(0.00001, at)
    envelope.gain.exponentialRampToValueAtTime(volume, at + 0.00045)
    envelope.gain.exponentialRampToValueAtTime(0.00001, at + duration)
    oscillator.connect(envelope).connect(this.bus)
    this.schedule(oscillator, at, beat)
    oscillator.stop(at + duration + 0.001)
  }

  beat(s: CaliberState) {
    if (!s.beats || !this.ctx || !isRunning(s)) return
    const fast = s.speed > 1
    if (fast && s.realTime - this.lastBeat < 0.125) return
    this.lastBeat = s.realTime
    this.tickSide = !this.tickSide
    const h = this.tickSide ? 1 : 0.88
    const v = (fast ? 0.28 : 0.74) * s.amplitude / 300
    const gap = 0.009 / Math.min(s.speed, 1)
    this.contact(0.038 * v, h * 1.1, 0, true)
    this.contact(0.026 * v, h * 0.68, gap, true)
    this.partial(4430 * h, 0.079 * v, 0.012, 0, 0.81, true)
    this.partial(7400 * h, 0.044 * v, 0.006, 0, 0.76, true)
    this.partial(2250 * h, 0.059 * v, 0.022, gap, 0.91, true)
    this.partial(5510 * h, 0.037 * v, 0.011, gap + 0.0008, 0.79, true)
  }

  actuate(action: Command) {
    if (!this.ctx) return
    switch (action.type) {
      case 'speed':
      case 'pause':
      case 'sync':
        this.cancel()
        break
      case 'turn':
      case 'wind':
      case 'crown':
        if (action.type === 'crown') this.cancel()
        this.contact(0.072, 0.84)
        this.partial(3060, 0.11, 0.021)
        this.partial(7180, 0.072, 0.013, 0.003, 0.65)
        this.partial(1130, 0.065, 0.023, 0.006)
        break
      case 'chrono':
      case 'reset':
        this.contact(0.115, 0.59)
        this.partial(1810, 0.15, 0.031)
        this.partial(5540, 0.095, 0.017, 0.002)
        this.partial(3270, 0.127, 0.038, 0.023)
        this.partial(760, 0.1, 0.044, 0.021, 0.67)
        if (action.type === 'reset') {
          this.contact(0.14, 0.27, 0.054)
          this.partial(580, 0.25, 0.066, 0.054, 0.38)
          this.partial(1890, 0.094, 0.041, 0.057)
        }
    }
  }
}
