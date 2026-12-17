import { command, createState, sample, step, type Kinematics } from './engine/caliberEngine'
import type { CaliberState, Command } from './engine/types'
import { WatchAudio } from './audio/watchAudio'

export type FrameListener = (state: CaliberState, angles: Kinematics, dt: number) => void

/** Single requestAnimationFrame clock shared by canvases, readouts and acoustics. */
export class Instrument {
  private current = createState(new Date())
  private frames = new Set<FrameListener>()
  private events = new Set<() => void>()
  private audio = new WatchAudio()
  private raf = 0
  private last = 0
  audible = false

  get state() { return this.current }

  onFrame = (f: FrameListener) => {
    this.frames.add(f)
    return () => { this.frames.delete(f) }
  }

  onCommand = (f: () => void) => {
    this.events.add(f)
    return () => { this.events.delete(f) }
  }

  send = (action: Command) => {
    this.current = command(this.current, action)
    if (this.audible) this.audio.actuate(action)
    for (const notify of this.events) notify()
  }

  toggleSound = async () => {
    if (this.audible) this.audio.mute()
    else await this.audio.enable()
    this.audible = !this.audible
    for (const notify of this.events) notify()
  }

  private tick = (ms: number) => {
    const before = this.current
    this.current = step(before, this.last ? (ms - this.last) / 1000 : 0)
    this.last = ms
    if (this.audible) this.audio.beat(this.current)
    const k = sample(this.current)
    for (const draw of this.frames) draw(this.current, k, this.current.realTime - before.realTime)
    this.raf = requestAnimationFrame(this.tick)
  }

  start = () => {
    this.last = 0
    this.raf = requestAnimationFrame(this.tick)
    return () => {
      cancelAnimationFrame(this.raf)
      this.audio.close()
    }
  }
}
