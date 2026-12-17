import { useEffect, useRef, useState } from 'react'
import type { Instrument } from './instrument'
import type { exteriorFields, movementFields } from './studio/grain'
import type { Annotation } from './studio/interaction'
import type { StudioState } from './studio/options'
import { PARTS } from './studio/parts'
import { Hallmark } from './ui/Icon'
import wide from './assets/opening-wide.webp'
import tall from './assets/opening-tall.webp'

interface Props {
  instrument: Instrument
  state: StudioState
  inspect: (annotation: Annotation | null) => void
  selected: Annotation | null
  clean: boolean
}

/** Both halves of the surface bake run during preview decoding. If a worker
 * fails, use the same procedural generator on the main thread. */
type SurfaceMaps = { exterior: ReturnType<typeof exteriorFields>; movement: ReturnType<typeof movementFields> }
function bake<T extends keyof SurfaceMaps>(kind: T, signal: AbortSignal) {
  return new Promise<SurfaceMaps[T] | undefined>(resolve => {
    if (signal.aborted) return resolve(undefined)
    try {
      const worker = new Worker(new URL('./studio/grain.worker.ts', import.meta.url), { type: 'module' })
      const finish = (fields?: SurfaceMaps[T]) => {
        worker.terminate()
        signal.removeEventListener('abort', cancel)
        resolve(fields)
      }
      const cancel = () => finish()
      signal.addEventListener('abort', cancel)
      worker.onmessage = (e: MessageEvent<SurfaceMaps[T]>) => finish(e.data)
      worker.onerror = e => { e.preventDefault(); finish() }
      worker.postMessage(kind)
    } catch {
      resolve(undefined)
    }
  })
}

async function prepareGrain(signal: AbortSignal) {
  const [front, back] = await Promise.all([bake('exterior', signal), bake('movement', signal)])
  return front && back ? { ...front, ...back } : undefined
}

export function WatchStage({ instrument, state, selected, inspect, clean }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const preview = useRef<HTMLImageElement>(null)
  const current = useRef(state)
  const [phase, setPhase] = useState<'loading' | 'live' | 'missing' | 'lost' | 'error'>('loading')
  const [openingFrame, setOpeningFrame] = useState(true)
  const [attempt, retry] = useState(0)
  useEffect(() => { current.current = state }, [state])
  useEffect(() => {
    const node = canvas.current!
    let dispose: (() => void) | null = null
    let stopped = false
    const lost = (event: Event) => {
      event.preventDefault()
      dispose?.()
      dispose = null
      setPhase('lost')
    }
    const restore = () => retry(n => n + 1)
    node.addEventListener('webglcontextlost', lost)
    node.addEventListener('webglcontextrestored', restore)
    setPhase('loading')
    const baking = new AbortController()
    const grain = Promise.resolve().then(() => prepareGrain(baking.signal))
    // Present the watch before the compositor has to build the blurred panels.
    // Bound the wait so a slow image never holds up the controls or WebGL.
    let timer: number
    const firstPaint = new Promise<void>(resolve => {
      timer = window.setTimeout(resolve, 300)
      preview.current?.decode().catch(() => {}).then(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }).then(() => {
      clearTimeout(timer)
      if (stopped) return
      setOpeningFrame(false)
      // Let React paint the controls before synchronous GPU setup begins.
      return new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    })
    Promise.all([import('./studio/runtime'), firstPaint]).then(([{ startStudio }]) => {
      if (stopped) return
      dispose = startStudio(node, instrument, () => current.current, inspect, () => setPhase('live'), grain)
      if (!dispose) {
        baking.abort()
        setPhase('missing')
      }
    }).catch(error => {
      if (!stopped) {
        console.error('Unable to start the 3D view', error)
        setPhase('error')
      }
    })
    return () => {
      stopped = true
      clearTimeout(timer)
      baking.abort()
      node.removeEventListener('webglcontextlost', lost)
      node.removeEventListener('webglcontextrestored', restore)
      dispose?.()
    }
  }, [attempt, instrument, inspect])
  const info = selected && PARTS[selected.part]
  return <main className="stage" data-phase={phase} data-view={state.view}
    data-opening={openingFrame || undefined} aria-label="Watch studio">
    <canvas key={attempt} ref={canvas} className="watch" tabIndex={phase === 'live' ? 0 : -1}
      role="img" aria-label={state.view + ' view of the mechanical chronograph'} aria-describedby="stage-help"/>
    <p className="sr" id="stage-help">Drag or use the arrow keys to orbit. Scroll or press plus or minus to zoom.
      Double-click a part to focus. Open Instruments for the pushers and crown.</p>
    {phase === 'loading' && <div className="opening">
      <picture>
        <source media="(aspect-ratio < 9/10)" srcSet={tall}/>
        <img ref={preview} src={wide} alt="" fetchPriority="high" {...{ elementtiming: 'watch-preview' }}/>
      </picture>
      <span role="status">Preparing 3D</span>
    </div>}
    {phase !== 'live' && phase !== 'loading' && <section className="fallback" role="status">
      <Hallmark/>
      <h2>{phase === 'missing' ? 'WebGL 2 is unavailable' : '3D view interrupted'}</h2>
      <p>{phase === 'missing' ? 'The watch needs a WebGL 2 browser with hardware acceleration and floating-point colour support.'
        : 'Your instrument settings are preserved. Restore the 3D view to continue.'}</p>
      <button type="button" onClick={() => retry(n => n + 1)}>Retry 3D view</button>
    </section>}
    {selected && info && !clean && <div className="callout" role="tooltip" style={{
      left: Math.max(12, Math.min(selected.x + 16, window.innerWidth - 292)),
      top: Math.max(window.innerWidth <= 715 ? 118 : 82, Math.min(
        selected.y < 167 ? selected.y + 22 : selected.y - 53, window.innerHeight - 62)),
    }}><span>{info.title}</span><b>{info.value}</b></div>}
  </main>
}
