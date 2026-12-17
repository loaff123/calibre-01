import {
  ACESFilmicToneMapping, AmbientLight, Color, DataTexture, DirectionalLight,
  HalfFloatType, LinearFilter, Mesh, MeshBasicMaterial, PCFShadowMap, PlaneGeometry,
  PMREMGenerator, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3,
  WebGLRenderer, WebGLRenderTarget, type PerspectiveCamera,
} from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { DEG, clamp, smooth } from '../engine/gears'
import type { XYZ } from './geometry'

/** Nothing is loaded from the network. Grade each strip across its short axis
 * for a white core, long satin rolloff and one sharply flagged edge. */
function studioMap(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
  const tent = new Scene()
  tent.background = new Color(0x020305)
  const values = new Uint8Array(256 * 64 * 4)
  for (let j = 0; j < 64; ++j) for (let i = 0; i < 256; ++i) {
    const k = 4 * (j * 256 + i)
    const v = (.05 + .95 * smooth(clamp(1 - i / 250)) ** 1.4) * (.1 + .9 * Math.sin(j / 64 * Math.PI) ** .66)
    values[k] = values[k + 1] = values[k + 2] = v * 255
    values[k + 3] = 255
  }
  const falloff = new DataTexture(values, 256, 64)
  falloff.minFilter = falloff.magFilter = LinearFilter
  falloff.needsUpdate = true
  const panels: Mesh<PlaneGeometry, MeshBasicMaterial>[] = []
  function card(position: XYZ, w: number, h: number, roll: number, tint: number, strength: number, graded = true) {
    const m = new MeshBasicMaterial({
      color: new Color(tint).multiplyScalar(strength), toneMapped: false, map: graded ? falloff : null,
    })
    const panel = new Mesh(new PlaneGeometry(w, h), m)
    panel.position.set(...position).normalize().multiplyScalar(8)
    panel.lookAt(0, 0, 0)
    panel.rotateZ(roll * DEG)
    tent.add(panel)
    panels.push(panel)
  }
  card([-.57, .94, .43], 4.6, 16.5, 68, 0xfff7eb, 10.7)
  card([-.87, -.1, .215], 1.96, 13.8, -9, 0xb9d4ff, 8.4)
  card([.96, -.26, -.12], 2.8, 12.8, 22, 0xffd8a8, 7.5)
  card([.45, .74, -.84], 4.6, 14.1, -48, 0xf8fbff, 9.1)
  card([-.8, -.62, -.75], 2.6, 8.1, 37, 0xc9ddff, 7.5)
  card([.1, -.87, .61], 1.4, 11.5, 70, 0xecf3ff, 7.6)
  // Narrow parallel flags on either side of the lens leave the centre nearly black.
  card([-.57, .48, 1], 1.83, 8, -33, 0xe2eeff, 7.4)
  card([.53, -.16, 1], 2.2, 9.2, -21, 0xfff8e9, 7.3)
  card([-.4, -.08, -1], 1.45, 7.7, 20, 0xffefd9, 7.1)
  card([.64, .58, .15], .69, 1.06, 9, 0xfffcf6, 20, false)
  card([-.29, -.41, 1], .72, 1.14, 12, 0xd7e5ff, 17, false)
  card([-.73, .34, -.64], .8, 1.1, -27, 0xffe7c8, 19, false)
  card([.19, -.85, -.47], .57, 1.22, 62, 0xeaf6ff, 22, false)
  const generator = new PMREMGenerator(renderer)
  // Three r182 always calls its GGX sampler with V = N. In tangent space
  // the basis is then exactly (X,Y,Z), and the disk radius squared is Xi.x.
  // This exact specialization avoids ANGLE folding an unused divide by zero
  // on the pole and subtracting tiny trigonometric residuals. Keep all 256
  // Hammersley samples. If the internal material changes, use stock PMREM.
  tent.onBeforeRender = () => {
    tent.onBeforeRender = () => {}
    // PMREM has allocated its linear HDR atlas. The physical programs only
    // need the mapping and dimensions to link, so start them now, in parallel
    // with filtering the atlas. No draw samples it until fromScene returns.
    const atlas = renderer.getRenderTarget()
    if (atlas) {
      scene.environment = atlas.texture
      renderer.compile(scene, camera)
    }
    const filter = (generator as PMREMGenerator & { _ggxMaterial?: ShaderMaterial })._ggxMaterial
    if (!filter?.fragmentShader.includes('importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness)')) return
    filter.fragmentShader = filter.fragmentShader.replace(/vec3 importanceSampleGGX_VNDF\([\s\S]*?\n\s*\}/, `
      vec3 importanceSampleGGX_VNDF(vec2 Xi, vec3 V, float r) {
        float phi = 2.0 * PI * Xi.y;
        vec2 xy = r * r * sqrt(Xi.x) * vec2(cos(phi), sin(phi));
        return normalize(vec3(xy, sqrt(1.0 - Xi.x)));
      }`)
  }
  const result = generator.fromScene(tent, 0, .1, 30, { size: 512 })
  generator.dispose()
  panels.forEach(p => { p.material.dispose(); p.geometry.dispose() })
  falloff.dispose()
  return result
}

/** Camera-space backdrop. Layer 1 contains optical elements and ink so that
 * the normal pass sees the physical dial through the sapphire. */
function backdrop(scene: Scene) {
  const material = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { aspect: { value: 1 }, night: { value: 0 } },
    vertexShader: `
      varying vec2 st;
      void main() { st = uv; gl_Position = vec4(position.xy, .9999, 1.); }
    `,
    fragmentShader: `
      varying vec2 st;
      uniform float aspect;
      uniform float night;
      void main() {
        vec2 v = (st - .5) * vec2(aspect, 1.);
        float haze = exp(-2.85 * dot(v + vec2(.21,-.15), v + vec2(.21,-.15)));
        float rim = exp(-7. * dot(v - vec2(.26,-.21), v - vec2(.26,-.21)));
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) - .5;
        vec3 color = vec3(.0044,.0051,.0071) + vec3(.031,.039,.055) * haze
            + vec3(.022,.019,.016) * rim;
        color *= (1. - .76 * night) * (1. + grain * .065);
        gl_FragColor = vec4(color, 1.);
      }
    `,
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.layers.set(1)
  mesh.frustumCulled = false
  mesh.renderOrder = -1000
  mesh.userData.passThrough = true
  scene.add(mesh)
  return material.uniforms
}

class MicroOcclusion extends GTAOPass {
  override render(...args: Parameters<GTAOPass['render']>) {
    const layers = this.camera.layers.mask
    this.camera.layers.set(0)
    try { super.render(...args) } finally { this.camera.layers.mask = layers }
  }
}

export class Lightbox {
  readonly renderer: WebGLRenderer
  private readonly composer: EffectComposer
  private readonly background: ReturnType<typeof backdrop>
  private readonly map: WebGLRenderTarget
  private readonly key = new DirectionalLight(0xfff6e9, 2.25)
  private readonly fill = new AmbientLight(0xc3d1ee, .045)
  private readonly ao: MicroOcclusion
  private readonly bloom: UnrealBloomPass
  private readonly direction = new Vector3()
  private readonly scene: Scene
  private readonly camera: PerspectiveCamera
  private readonly hdr: boolean
  private samples = 0
  private overBudget = 0
  private lastDraw = 0
  private resolution = 1
  private width = 1
  private height = 1

  constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, camera: PerspectiveCamera, scene: Scene) {
    this.scene = scene
    this.camera = camera
    camera.layers.enable(1)
    const renderer = this.renderer = new WebGLRenderer({ canvas, context: gl, alpha: false, antialias: false, powerPreference: 'high-performance' })
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.outputColorSpace = SRGBColorSpace
    renderer.shadowMap.enabled = true
    // r182 redirects deprecated PCFSoftShadowMap to the filtered PCF kernel below.
    renderer.shadowMap.type = PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    this.hdr = !!gl.getExtension('EXT_color_buffer_float')
    if (!this.hdr) throw new Error('HDR floating-point targets are unavailable.')
    const key = this.key
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.bias = -.000075
    key.shadow.normalBias = .0012
    key.shadow.radius = 2.35
    Object.assign(key.shadow.camera, { near: .1, far: 17 })
    scene.add(key, key.target, this.fill)
    this.background = backdrop(scene)
    const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array
    this.samples = Math.min(4, samples[0] ?? 0)
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: this.samples })
    this.composer = new EffectComposer(renderer, target)
    // Resolve multisampling once, before blending AO and bloom in linear light.
    this.composer.writeBuffer.samples = 0
    this.ao = new MicroOcclusion(scene, camera, 1, 1)
    // Repeatable interleaved-gradient rotation for the Poisson denoiser.
    // Neighbouring pixels sample different arcs without random clumping.
    const { data, width } = this.ao.pdNoiseTexture.image
    const fract = (v: number) => v - Math.floor(v)
    if (data) for (let i = 0; i < data.length; i++) {
      const x = (i >> 2) % width, y = Math.floor(i / (4 * width))
      data[i] = 256 * fract(52.982 * fract(.06711056 * x + .00583715 * y) + (i % 4) * .25)
    }
    this.ao.pdNoiseTexture.needsUpdate = true
    this.ao.updateGtaoMaterial({ radius: .084, distanceExponent: 1.6, thickness: .062, distanceFallOff: .95, scale: 1.25, samples: 16 })
    this.ao.updatePdMaterial({ radius: 5, radiusExponent: 1.45, rings: 3, samples: 16, lumaPhi: 8, depthPhi: 4, normalPhi: 4 })
    this.ao.blendIntensity = .86
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), .19, .21, 1.05)
    this.composer.addPass(new RenderPass(scene, camera))
    this.composer.addPass(this.ao)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    // Link the independent screen shaders while building the light tent.
    const screen = new Mesh(new PlaneGeometry(2, 2), [
      this.ao.gtaoMaterial, this.ao.pdMaterial, this.ao.blendMaterial, this.ao.copyMaterial,
      this.bloom.materialHighPassFilter, ...this.bloom.separableBlurMaterials,
      this.bloom.compositeMaterial, this.bloom.blendMaterial,
    ])
    renderer.setRenderTarget(this.composer.readBuffer)
    renderer.compile(screen, camera)
    renderer.setRenderTarget(null)
    screen.geometry.dispose()
    this.map = studioMap(renderer, scene, camera)
    scene.environment = this.map.texture
    canvas.dataset.samples = String(this.samples)
  }

  size(w: number, h: number) {
    this.width = w
    this.height = h
    // Exact 2:1 downsampling keeps the engraved scale crisp on a 1x screen.
    const dpr = this.resolution * Math.min(2.25, Math.max(2, window.devicePixelRatio), Math.sqrt(5280000 / (w * h)))
    const width = Math.max(2, Math.round(w * dpr)), height = Math.max(2, Math.round(h * dpr))
    if (width === this.renderer.domElement.width && height === this.renderer.domElement.height) return
    this.renderer.setSize(width, height, false)
    this.composer.setSize(width, height)
    this.background.aspect.value = width / height
    this.ao.enabled = true
    this.renderer.domElement.dataset.ao = 'on'
    this.overBudget = 0
  }

  draw(dt: number, night: number, explode: number) {
    const camera = this.camera
    const shade = 1 - .935 * night
    this.scene.environmentIntensity = .55 * shade
    this.key.intensity = 1.46 * shade
    this.fill.intensity = .045 * shade
    this.bloom.strength = .19 + .33 * night
    this.bloom.bloomTintColors.forEach((v, i) => v.setScalar((.31 - .053 * i) * (1 + 1.9 * night)))
    this.background.night.value = night
    const aim = camera.getWorldDirection(this.direction)
    this.key.position.set(-3.82, 4.85, 6.1 * clamp(-aim.z * 2, -1, 1))
    const radius = 1.94 + 4.82 * explode
    const lens = this.key.shadow.camera
    if (lens.top !== radius) {
      Object.assign(lens, { left: -radius, right: radius, top: radius, bottom: -radius })
      lens.updateProjectionMatrix()
    }
    // Measure actual presentation load independently of the engine clock.
    // A transient shader compile, tab switch or resize must not disable AO.
    const now = performance.now()
    const ms = now - this.lastDraw
    this.lastDraw = now
    if (ms < 220 && document.visibilityState === 'visible') {
      if (ms > (this.resolution > .56 ? 23 : 37)) this.overBudget = Math.min(80, this.overBudget + 1)
      else if (ms < 20) this.overBudget = Math.max(0, this.overBudget - (this.ao.enabled ? 1 : .22))
      if (this.ao.enabled && this.overBudget >= 80) {
        if (this.resolution > .56) {
          this.resolution *= .74
          this.size(this.width, this.height)
        } else {
          this.ao.enabled = false
          this.renderer.domElement.dataset.ao = 'off'
        }
      } else if (!this.ao.enabled && this.overBudget === 0) {
        this.ao.enabled = true
        this.renderer.domElement.dataset.ao = 'on'
      }
    }
    this.renderer.shadowMap.needsUpdate = true
    this.composer.readBuffer = this.composer.renderTarget2
    this.composer.writeBuffer = this.composer.renderTarget1
    this.composer.render(dt)
  }

  dispose() {
    this.key.shadow.dispose()
    this.map.dispose()
    this.composer.passes.forEach(pass => pass.dispose())
    this.composer.dispose()
    this.renderer.dispose()
  }
}
