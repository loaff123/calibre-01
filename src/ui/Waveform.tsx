import { useEffect, useRef } from 'react'
import { clamp } from '../engine/gears'
import type { Instrument } from '../instrument'

export function Waveform({ instrument }: { instrument: Instrument }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const node = canvas.current!
    const c = node.getContext('2d')!
    let w = 0, h = 0
    let redraw = true
    const observer = new ResizeObserver(() => {
      redraw = true
      w = node.clientWidth
      h = node.clientHeight
      const ratio = clamp(window.devicePixelRatio, 1, 2.5)
      node.width = Math.ceil(w * ratio)
      node.height = Math.ceil(h * ratio)
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
    })
    observer.observe(node)
    const history: { at: number; height: number; delay: number }[] = []
    const span = 1.02
    let elapsed = 0
    let side = false

    // Reconstruct the preceding fraction of a second from the current escapement phase.
    const s = instrument.state
    const period = 1 / (8 * Math.min(1, s.speed))
    if (s.crown !== 2 && s.powerReserveHours > 0) {
      const age = (2 * s.oscPhase % 1) * period
      for (let i = 8; i >= 0; --i) {
        history.push({ at: -age - i * period, height: (i % 2 ? 0.88 : 1) * s.amplitude / 300, delay: 0.009 / Math.min(1, s.speed) })
      }
    }

    const off = instrument.onFrame((state, _, dt) => {
      if ((!redraw && state.paused) || !w || !h) return
      redraw = false
      if (!state.paused) elapsed += dt
      while (history.length && elapsed - history[0].at > span + 0.25) history.shift()
      if (state.beats && (state.speed <= 1 || elapsed - (history.at(-1)?.at ?? -1) >= 0.125)) {
        side = !side
        const lag = state.speed <= 1 ? (state.oscPhase * 2 % 1) / (8 * state.speed) : 0
        history.push({ at: elapsed - lag, height: (side ? 0.88 : 1) * state.amplitude / 300, delay: 0.009 / Math.min(1, state.speed) })
      }
      const y = h / 2
      c.clearRect(0, 0, w, h)
      c.beginPath()
      c.moveTo(0, y)
      for (const beat of history) {
        const x = w * (1 - (elapsed - beat.at) / span)
        const dx = w * beat.delay / span
        const a = beat.height * h * 0.415
        c.lineTo(x - 3.8, y)
        c.lineTo(x - 2.1, y - a * 0.08)
        c.lineTo(x - 1.2, y + a * 0.19)
        c.lineTo(x, y - a)
        c.lineTo(x + 0.77, y + a * 0.52)
        c.lineTo(x + 1.2, y)
        c.lineTo(x + dx, y - a * 0.37)
        c.lineTo(x + dx + 1, y + a * 0.28)
        c.lineTo(x + dx + 2, y - a * 0.115)
        c.lineTo(x + dx + 3.7, y + a * 0.1)
        c.lineTo(x + dx + 5, y - a * 0.04)
        c.lineTo(x + dx + 7, y)
      }
      c.lineTo(w, y)
      c.strokeStyle = '#d9b683'
      c.lineWidth = 1.05
      c.lineJoin = 'round'
      c.stroke()
    })
    return () => { off(); observer.disconnect() }
  }, [instrument])
  return <canvas className="scope" ref={canvas} aria-label="Live escapement impulse trace" role="img"/>
}
