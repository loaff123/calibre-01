import { Mesh, Raycaster, Vector2, Vector3, type Object3D } from 'three'
import { CROWN_PARTS, PARTS, type Part } from './parts'
import type { CameraRig } from './camera'
import type { Watch } from './model'
import type { Instrument } from '../instrument'

export interface Annotation {
  part: Part
  x: number
  y: number
}

const aliases: Record<string, Part> = {
  hull: 'case', knob: 'wind', rear: 'bridge', driver: 'fourth', yoke: 'clutch',
  coupler: 'clutch', fork: 'escape', recorder: 'minute', hammer: 'heart', 'operating-lever': 'column',
  indices: 'dial', 'balance-cock': 'balance', 'balance-wheel': 'balance', handset: 'hands', bezel: 'case',
}
function identify(o: Object3D | null): Part | null {
  while (o) {
    if (o.name === 'crown') return 'wind'
    if (Object.hasOwn(PARTS, o.name)) return o.name as Part
    if (Object.hasOwn(aliases, o.name)) return aliases[o.name]
    o = o.parent
  }
  return null
}

type Actuator = 'wind' | 'start' | 'reset'
interface Hold { id: number; y: number; x: number; originY: number; part: Actuator; moved: boolean }
const physical = (p: Part | null): p is Actuator => p === 'start' || p === 'reset' || p === 'wind'

export function connectPointer(canvas: HTMLCanvasElement, watch: Watch, camera: CameraRig, clock: Instrument,
  show: (annotation: Annotation | null) => void) {
  const events = new AbortController()
  const ray = new Raycaster(), pointer = new Vector2()
  const all: Mesh[] = []
  const actions: Actuator[] = ['start', 'wind', 'reset']
  const targets = actions.map(part => {
    const obj = watch.body.getObjectByName(part === 'wind' ? 'knob' : part)!
    return { part, obj: part === 'wind' ? obj : obj.getObjectByName('piston')! }
  })
  let active: Hold | null = null
  let previous: Part | null = null
  let lastCrown = clock.state.crown, lastX = 0, lastY = 0
  let pending: PointerEvent | null = null
  let exposed = false
  const pick = (x: number, y: number, touch = false) => {
    const rect = canvas.getBoundingClientRect()
    pointer.set((x - rect.left) * 2 / rect.width - 1, 1 - (y - rect.top) * 2 / rect.height)
    ray.setFromCamera(pointer, camera.eye)
    all.length = 0
    watch.body.traverseVisible(o => {
      if (o instanceof Mesh && !o.userData.passThrough) all.push(o)
    })
    const hit = ray.intersectObjects(all, false)[0]
    const part = identify(hit?.object)
    if (touch && !physical(part) && (!hit || part === 'case')) {
      // Small screens get a little extra touch clearance around each projected cap.
      for (const t of targets) {
        const v = t.obj.localToWorld(new Vector3(0, 0, .06))
        if (hit && camera.eye.position.distanceTo(v) > hit.distance + .12) continue
        v.project(camera.eye)
        if (v.z < 1 && Math.hypot((v.x - pointer.x) * rect.width, (v.y - pointer.y) * rect.height) < 42)
          return { part: t.part, hit }
      }
    }
    return { part, hit }
  }
  const clear = () => {
    pending = null
    if (previous) show(null)
    previous = null
    canvas.style.cursor = ''
  }
  const label = (part: Part, x: number, y: number) => {
    previous = part
    lastCrown = clock.state.crown
    lastX = x
    lastY = y
    canvas.style.cursor = part === 'wind' ? 'ns-resize' : physical(part) ? 'pointer' : 'help'
    show({ part: part === 'wind' ? CROWN_PARTS[clock.state.crown] : part, x, y })
  }
  const click = (part: Actuator) => {
    if (part === 'wind') clock.send({ type: 'crown' })
    else clock.send({ type: part === 'start' ? 'chrono' : 'reset' })
  }
  const own = (e: Event) => {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  const opts = { signal: events.signal, capture: true, passive: false }
  canvas.addEventListener('pointerdown', e => {
    clear()
    if (active) { own(e); return }
    const { part } = pick(e.clientX, e.clientY, e.pointerType === 'touch')
    if (!physical(part) || e.button !== 0 || !e.isPrimary) {
      canvas.style.cursor = 'grabbing'
      return
    }
    own(e)
    camera.interrupt()
    canvas.setPointerCapture(e.pointerId)
    active = { id: e.pointerId, part, y: e.clientY, originY: e.clientY, x: e.clientX, moved: false }
    label(part, e.clientX, e.clientY)
  }, opts)
  canvas.addEventListener('pointermove', e => {
    if (active) {
      own(e)
      if (active.id !== e.pointerId) return
      if (Math.hypot(active.x - e.clientX, active.originY - e.clientY) > 5) active.moved = true
      if (active.part === 'wind') {
        const detents = Math.trunc((active.y - e.clientY) / 13)
        if (detents) {
          clock.send({ type: 'turn', detents })
          active.y -= 13 * detents
          label('wind', e.clientX, e.clientY)
        }
      }
    } else if (!e.buttons && e.pointerType !== 'touch') pending = e
  }, opts)
  canvas.addEventListener('pointerup', e => {
    if (!active) { clear(); return }
    own(e)
    if (e.pointerId !== active.id) return
    if (!active.moved) click(active.part)
    if (e.pointerType === 'touch') clear()
    else label(active.part, e.clientX, e.clientY)
    active = null
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
  }, opts)
  canvas.addEventListener('pointerleave', () => { if (!active) clear() }, opts)
  canvas.addEventListener('pointercancel', () => { active = null; clear() }, opts)
  canvas.addEventListener('wheel', e => {
    if (!e.deltaY || pick(e.clientX, e.clientY).part !== 'wind') { clear(); return }
    own(e)
    camera.interrupt()
    clock.send({ type: 'turn', detents: -Math.sign(e.deltaY) })
    label('wind', e.clientX, e.clientY)
  }, opts)
  canvas.addEventListener('dblclick', e => {
    const { part, hit } = pick(e.clientX, e.clientY)
    if (hit && !physical(part)) camera.focus(hit.point)
  }, opts)
  canvas.addEventListener('keydown', e => {
    if (camera.key(e.key)) { e.preventDefault(); clear() }
  }, opts)
  return {
    update(inspection: boolean) {
      if (exposed !== inspection || camera.moving) clear()
      exposed = inspection
      if (previous === 'wind' && lastCrown !== clock.state.crown) label('wind', lastX, lastY)
      if (!pending || active) return
      const { clientX: x, clientY: y } = pending
      pending = null
      const { part } = pick(x, y)
      if (part && (exposed || physical(part))) label(part, x, y)
      else clear()
    },
    dispose() { events.abort(); clear() },
  }
}
