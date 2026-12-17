import { Material, Mesh, Scene, Texture, type BufferGeometry, type Line } from 'three'
import type { Instrument } from '../instrument'
import { CameraRig } from './camera'
import { Finishes } from './finishes'
import { grainFields, type GrainFields } from './grain'
import { Lightbox } from './lightbox'
import { watch } from './model'
import { connectPointer, type Annotation } from './interaction'
import type { StudioState } from './presets'

function release(scene: Scene) {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<Material>()
  const textures = new Set<Texture>()
  scene.traverse(object => {
    const m = object as Mesh | Line
    if (m.geometry) geometries.add(m.geometry)
    if (m.material) for (const mat of [m.material].flat()) materials.add(mat)
  })
  for (const m of materials) {
    for (const t of Object.values(m)) if (t instanceof Texture) textures.add(t)
    m.dispose()
  }
  for (const g of geometries) g.dispose()
  for (const t of textures) t.dispose()
  scene.clear()
}

export function startStudio(canvas: HTMLCanvasElement, clock: Instrument, get: () => StudioState,
  onPart: (a: Annotation | null) => void, ready: () => void, grain: Promise<GrainFields | undefined>) {
  if (typeof WebGL2RenderingContext === 'undefined') return null
  // Prepare CPU geometry and procedural maps while the browser is still
  // bringing up its GPU process. getContext can block until it is ready.
  const scene = new Scene()
  const finishes = new Finishes(null)
  const model = watch(scene, finishes)
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) {
    release(scene)
    return null
  }
  const camera = new CameraRig(canvas)
  const box = new Lightbox(canvas, gl, camera.eye, scene)
  const input = connectPointer(canvas, model, camera, clock, onPart)
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    camera.resize(w, h)
    box.size(w, h)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  let cut = get().cut, night = Number(get().night)
  let first = true
  let loaded = false, disposed = false
  void grain.then(fields => {
    if (disposed) return
    finishes.populate(fields ?? grainFields())
    loaded = true
  })
  let status = ''
  const off = clock.onFrame((s, k, dt) => {
    if (!loaded) return
    const state = get()
    if (first) {
      cut = state.cut
      night = Number(state.night)
    }
    const approach = (from: number, to: number, speed: number) =>
      Math.abs(to - from) < .0005 ? to : to + (from - to) * Math.exp(-dt * (camera.reduced ? 45 : speed))
    cut = approach(cut, state.cut, 12)
    night = approach(night, Number(state.night), 8)
    model.style(state.edition, state.band)
    model.body.rotation.z = camera.advance(state, dt)
    const explode = camera.separation
    const eye = camera.eye.position
    const enclosed = cut === 0 && explode === 0 && eye.z > Math.max(.46, .58 * eye.length())
    model.update(s, k, cut, explode, night, dt, enclosed)
    box.draw(dt, night, explode)
    input.update(cut > .18 || explode > .1 || camera.eye.position.z < 0)
    if (first) {
      first = false
      ready()
    }
    const settled = !camera.moving && cut === state.cut && explode === state.explode && night === Number(state.night)
    const now = settled ? camera.userOrbit ? 'manual' : state.view : 'moving'
    if (status !== now) canvas.dataset.camera = status = now
  })
  return () => {
    off()
    disposed = true
    input.dispose()
    observer.disconnect()
    camera.dispose()
    box.dispose()
    release(scene)
  }
}
