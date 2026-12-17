import { PerspectiveCamera, Spherical, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { clamp, smooth } from '../engine/gears'
import { FOV, preset, scrubDistance, type Pose, type StudioState } from './presets'

const shortest = (r: number) => Math.atan2(Math.sin(r), Math.cos(r))
const mix = (a: number, b: number, t: number) => a + t * (b - a)

export class CameraRig {
  readonly eye = new PerspectiveCamera(FOV, 1, .016, 90)
  private readonly controls: OrbitControls
  private from!: Pose
  private to!: Pose
  private progress = 1
  private elapsed = 0
  private duration = 1
  private manual = false
  private shot = -1
  private aspectChanged = true
  private roll = 0
  private width = 1
  private height = 1
  private mode = ''
  private strap = ''
  private initialGap = 0
  private finalGap = 0
  private framedGap = 0
  separation = 0
  private readonly motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  get reduced() { return this.motion.matches }
  get moving() { return this.progress < 1 }
  get userOrbit() { return this.manual }

  constructor(canvas: HTMLCanvasElement) {
    const c = this.controls = new OrbitControls(this.eye, canvas)
    c.enableDamping = true
    c.dampingFactor = .06
    c.minDistance = .325
    c.maxDistance = 48
    c.minPolarAngle = 0
    c.maxPolarAngle = Math.PI
    c.rotateSpeed = .65
    c.zoomSpeed = .85
    c.zoomToCursor = true
    c.screenSpacePanning = true
    c.addEventListener('start', this.interrupt)
  }

  resize(width: number, height: number) {
    this.width = width
    this.height = height
    this.eye.aspect = width / height
    this.eye.updateProjectionMatrix()
    this.aspectChanged = true
  }

  interrupt = () => {
    this.manual = true
    this.progress = 1
  }

  private current(): Pose {
    const { target } = this.controls
    const polar = new Spherical().setFromVector3(this.eye.position.clone().sub(target))
    return { az: polar.theta, el: Math.PI / 2 - polar.phi, roll: this.roll, distance: polar.radius, target: target.toArray() }
  }

  private fly(to: Pose, duration: number) {
    this.from = this.current()
    // Flush residual OrbitControls inertia when a new preset is deliberately selected.
    this.controls.enableDamping = false
    this.controls.update()
    this.controls.enableDamping = true
    this.to = to
    this.progress = 0
    this.duration = this.reduced ? .145 : duration
  }

  focus(point: Vector3) {
    this.manual = true
    const pose = this.current()
    this.fly({ ...pose, target: point.toArray(), distance: clamp(pose.distance * .42, .41, 2.35) }, .61)
  }

  key(key: string) {
    const p = this.current()
    switch (key) {
      case 'ArrowUp': p.el = clamp(p.el + .135, -1.55, 1.55); break
      case 'ArrowDown': p.el = clamp(p.el - .135, -1.55, 1.55); break
      case 'ArrowLeft': p.az -= .145; break
      case 'ArrowRight': p.az += .145; break
      case '=': case '+': p.distance *= .83; break
      case '-': p.distance *= 1.2; break
      default: return false
    }
    this.manual = true
    this.fly(p, .18)
    return true
  }

  advance(state: StudioState, dt: number) {
    const next = state.shot !== this.shot
    if (next || ((this.aspectChanged || this.strap !== state.band && state.view === 'Explode') && !this.manual)) {
      this.initialGap = this.separation
      this.finalGap = this.framedGap = state.explode
      const to = this.frame(state)
      this.manual = false
      const first = this.shot < 0
      const flip = ['Caseback', 'Escapement'].includes(state.view) !== ['Caseback', 'Escapement'].includes(this.mode)
      this.fly(to, !next ? .35 : flip ? 1.38 : .93)
      if (first) {
        // A choice made during loading or restored after a lost context
        // must be visible even when no simulation time has elapsed.
        this.separation = state.explode
        this.progress = 1
        this.from = to
      }
      this.shot = state.shot
      this.mode = state.view
      this.strap = state.band
      this.elapsed = 0
    }
    this.aspectChanged = false
    this.elapsed += dt
    // Keep the seven assemblies in sync with the orbital sweep. A scrub or
    // orbit interrupts that choreography without changing the user's angle.
    const flying = this.progress < 1
    this.progress = Math.min(1, this.progress + dt / this.duration)
    if (!this.manual && flying && this.finalGap === state.explode && this.initialGap !== this.finalGap) {
      this.separation = mix(this.initialGap, this.finalGap, smooth(this.progress))
    } else {
      const delta = this.separation - state.explode
      this.separation = Math.abs(delta) < .0005 ? state.explode
        : state.explode + delta * Math.exp(-dt * (this.reduced ? 45 : 9))
    }
    if (!this.manual && this.progress === 1 && this.framedGap !== this.separation) {
      this.framedGap = this.separation
      this.to = this.frame(state)
    }
    if (flying || !this.manual) {
      const t = smooth(this.progress), a = this.from, b = this.to
      const free = !this.manual && !this.reduced && state.view === 'Studio'
      const az = a.az + shortest(b.az - a.az) * t + (free ? Math.sin(this.elapsed * .24) * .012 * t : 0)
      const el = mix(a.el, b.el, t) + (free ? Math.sin(this.elapsed * .33) * .006 * t : 0)
      this.roll = mix(a.roll, b.roll, t)
      const target = this.controls.target
      target.set(mix(a.target[0], b.target[0], t), mix(a.target[1], b.target[1], t), mix(a.target[2], b.target[2], t))
      // Move on an arc. Linear XYZ interpolation would pass through the watch during a flip.
      const arc = Math.abs(shortest(b.az - a.az))
      const dist = mix(a.distance, b.distance, t) + Math.sin(t * Math.PI) * Math.max(0, arc - .9) * .94
      this.eye.position.setFromSphericalCoords(dist, Math.PI / 2 - el, az).add(target)
    }
    this.controls.update()
    return this.roll
  }

  private frame(state: StudioState) {
    const p = preset(state.view, this.width, this.height, state.band, this.framedGap)
    if (state.view !== 'Explode') p.distance = scrubDistance(p, this.width, this.height, this.framedGap)
    return p
  }

  dispose() {
    this.controls.removeEventListener('start', this.interrupt)
    this.controls.dispose()
  }
}
