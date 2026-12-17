import {
  CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, Vector2,
  type MeshPhysicalMaterialParameters, type Texture,
} from 'three'
import { grainFields, type GrainFields } from './grain'

import type { Edition } from './options'
export type { Band, Edition } from './options'

function field() {
  const t = new DataTexture()
  t.generateMipmaps = true
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 4
  return t
}

export function artwork(size: number, radius: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  c.translate(size / 2, size / 2)
  c.scale(size / (2 * radius), size / (2 * radius))
  c.fillStyle = c.strokeStyle = '#fff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  paint(c)
  // White coverage on transparent black. The material supplies the actual
  // enamel colour. Filter this mask and its relief in linear space, avoiding
  // an expensive sRGB mip conversion for each full-resolution inscription.
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 12
  return texture
}

// Flag the ends of the curved strap. World-space radial distance is invariant
// under the studio's axial separation and roll, even during a free orbit.
function flagEnds(shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0]) {
  shader.vertexShader = 'varying float vTent;\n' + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    float span = length((modelMatrix * vec4(transformed, 1.)).xy);
    float falloff = 1.0 - smoothstep(1.82, 3.03, span);
    vTent = .0007 + .9993 * falloff * falloff;
  `)
  shader.fragmentShader = 'varying float vTent;\n' + shader.fragmentShader
    .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(8.)) * vTent;\n#include <opaque_fragment>')
}

function metal(color: number, roughness: number, extra: MeshPhysicalMaterialParameters = {}) {
  const m = new MeshPhysicalMaterial({ color, metalness: 1, roughness, ...extra })
  m.onBeforeCompile = shader => {
    // The key softbox is also the dominant source in the baked tent. Attenuate
    // that component under real shadow casters, including the reflective substrate.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        float shade = mix(0.42, 1.0, getShadowMask());
        reflectedLight.indirectDiffuse *= shade;
        reflectedLight.indirectSpecular *= shade;
      `)
      .replace('#include <opaque_fragment>', `
        // Protect the whole frame from undefined grazing derivatives on very fine cuts.
        if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb * .12;
        #ifdef POLARISED_CERAMIC
          // Partial cross-polarisation of specular glare keeps the enamel
          // graduations readable on the ceramic and satin inserts.
          float brightest = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
          outgoingLight /= 1. + brightest * mix(.55, 4.3, clearcoat);
        #endif
        #include <opaque_fragment>
      `)
    flagEnds(shader)
  }
  return m
}

/** A physical dielectric with a clear optical path. Limit opacity to reflected
 * radiance and the perimeter of the cap. No framebuffer refraction blur. */
function sapphire() {
  const glass = new MeshPhysicalMaterial({
    color: 0x000000, roughness: .02, metalness: 0, ior: 1.77, iridescence: .35,
    iridescenceIOR: 1.38, iridescenceThicknessRange: [260, 410],
    transparent: true, depthWrite: false, specularColor: 0x9fbbff,
  })
  glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float grazing = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float edge = pow(grazing, 2.1);
      // Retain the light tent in the glass. The parallel shadow key alone
      // would appear as a second, hard round source reflected on the dome.
      outgoingLight = reflectedLight.indirectSpecular;
      float glint = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
      // A coated crystal reflects an area, even though the shadow key is directional.
      // Compress its infinitesimal peak so it cannot burn a white hole through the dial.
      outgoingLight /= 1. + glint * 1.15;
      diffuseColor.a = clamp(.028 + .55 * edge + .28 * min(glint,1.), 0.0, 0.56);
      outgoingLight = outgoingLight * vec3(.92,1.08,1.45) + vec3(.063,.082,.24) * (edge + .06);
      #include <opaque_fragment>
    `)
  }
  return glass
}

export class Finishes {
  // Stable handles let the renderer link physical shaders during the bake.
  private readonly maps: Record<keyof GrainFields, DataTexture> = {
    satin: field(), hair: field(), radial: field(), tangents: field(),
    grooves: field(), circles: field(), hide: field(), pebble: field(),
    stripes: field(), bands: field(), swirls: field(), stipple: field(),
  }
  private readonly filed = {
    roughnessMap: this.maps.satin, normalMap: this.maps.hair, normalScale: new Vector2(.46, .46),
  }
  readonly brushed = metal(0xcbd0d5, .356, { ...this.filed, anisotropy: .42, anisotropyRotation: Math.PI / 2 })
  readonly centreLink = metal(0xadb6c4, .278, { ...this.filed, anisotropy: .28, anisotropyRotation: Math.PI / 2 })
  readonly mirror = metal(0xe6e8ec, .108)
  readonly edge = metal(0xf8f9fd, .145)
  readonly steel = metal(0xc2c6cf, .305, this.filed)
  readonly flank = metal(0x808a92, .32, this.filed)
  readonly chapter = metal(0x898f98, .31, this.filed)
  readonly black = metal(0x101217, .38, { metalness: .72 })
  readonly seal = new MeshStandardMaterial({ color: 0x0b0c10, roughness: .74 })
  readonly bezel = metal(0x101419, .08, { clearcoat: 1, clearcoatRoughness: .08, metalness: .47,
    specularIntensity: .68, normalScale: new Vector2(.18,.18) })
  readonly glass = sapphire()
  readonly dial = metal(0x353c49, .4, {
    metalness: .84, anisotropy: .92, anisotropyMap: this.maps.tangents,
    bumpMap: this.maps.radial, bumpScale: .00072, roughnessMap: this.maps.radial,
  })
  readonly well = metal(0x252b35, .48, {
    metalness: .75, roughnessMap: this.maps.grooves, normalMap: this.maps.circles,
  })
  readonly date = new MeshStandardMaterial({ color: 0xf4f4ed, metalness: .08, roughness: .55 })
  readonly dateBack = metal(0x30353e, .56, { ...this.filed, metalness: .9 })
  readonly index = metal(0xe8eaf2, .189, { metalness: .855 })
  readonly hands = metal(0xe8ebf1, .226)
  readonly chrono = metal(0x328bd9, .213, { metalness: .7 })
  readonly tip = metal(0x40a6ec, .235, { metalness: .48 })
  readonly lume = new MeshStandardMaterial({ color: 0xeff8f1, roughness: .49, emissive: 0x72deff, emissiveIntensity: 0 })
  readonly leather = new MeshPhysicalMaterial({
    color: 0x281f1e, roughness: .78, roughnessMap: this.maps.hide, normalMap: this.maps.pebble,
    clearcoat: .12, clearcoatRoughness: .62, sheen: .12, sheenColor: 0x654739,
  })
  readonly welt = new MeshStandardMaterial({ color: 0x392920, roughness: .73, normalMap: this.leather.normalMap })
  readonly thread = new MeshStandardMaterial({ color: 0xd2b790, roughness: .86 })
  readonly gold = metal(0xf3b75d, .265, this.filed)
  readonly brass = metal(0xd89a4e, .418, this.filed)
  readonly brightGold = metal(0xffd990, .16)
  readonly blue = metal(0x174eaa, .205, { metalness: .86, clearcoat: .45 })
  readonly ruby = new MeshPhysicalMaterial({
    color: 0xc01040, ior: 1.77, transparent: true, opacity: .86,
    metalness: .06, roughness: .081, clearcoat: 1, clearcoatRoughness: .038,
    emissive: 0x67000f, emissiveIntensity: .44, thickness: .012,
  })
  readonly bridge = metal(0xbec2c8, .51, {
    roughnessMap: this.maps.stripes, normalMap: this.maps.bands, anisotropy: .35,
  })
  readonly plate = metal(0x787979, .56, {
    normalMap: this.maps.stipple, roughnessMap: this.maps.swirls,
  })
  private readonly printing: { mat: MeshStandardMaterial; colors: number[] }[] = []
  private edition: Edition = 0

  constructor(data: GrainFields | null = grainFields()) {
    if (data) this.populate(data)
    this.bezel.defines = { ...this.bezel.defines, POLARISED_CERAMIC: 1 }
    this.leather.onBeforeCompile = this.welt.onBeforeCompile = this.thread.onBeforeCompile = flagEnds
  }

  populate(fields: GrainFields) {
    for (const k of Object.keys(fields) as (keyof GrainFields)[]) {
      const map = this.maps[k]
      map.image = fields[k]
      map.needsUpdate = true
    }
  }

  ink(map: Texture, colors = [0xe5e6e5, 0x181f30, 0xffdfb6], emissive = .24) {
    const mat = new MeshStandardMaterial({
      map, metalness: .18, roughness: .39, transparent: true, depthWrite: false, alphaTest: .025,
      color: colors[this.edition], emissive: colors[this.edition], emissiveIntensity: emissive,
    })
    this.printing.push({ mat, colors })
    return mat
  }

  select(e: Edition) {
    this.edition = e
    const light = e === 1, rose = e === 2
    this.brushed.color.set(rose ? 0xde9d7b : light ? 0xd5d7de : 0xbec3ca)
    this.centreLink.color.set(rose ? 0xf6b18e : light ? 0xc3cad2 : 0xa0abba)
    this.mirror.color.set(rose ? 0xffc9a0 : 0xe6e8ec)
    this.flank.color.set(rose ? 0xba7452 : 0x808a92)
    this.chapter.color.set(rose ? 0xc18763 : 0x898f98)
    this.bezel.color.set([0x101419, 0xc7cbd0, 0x0c162b][e])
    this.bezel.roughness = light ? .41 : .08
    this.bezel.clearcoatRoughness = light ? .39 : .08
    this.bezel.metalness = light ? .96 : .47
    this.bezel.clearcoat = light ? .08 : 1
    this.bezel.normalMap = light ? this.maps.hair : null
    this.bezel.needsUpdate = true
    this.dial.color.set([0x3f4652, 0xe4e5e1, 0x1b3c73][e])
    this.dial.metalness = light ? .54 : .84
    this.well.color.set([0x222931, 0xb8bdc2, 0x11233f][e])
    this.index.color.set(rose ? 0xffc6a1 : light ? 0x46516a : 0xe8ebf4)
    this.hands.color.set([0xf0f2f6, 0x123e82, 0xffc196][e])
    this.chrono.color.set([0x328bd9, 0x194074, 0xffbe94][e])
    this.tip.color.set([0x40a6ec, 0xd31732, 0xffdcc2][e])
    this.lume.emissive.set([0x72deff, 0x79ffbf, 0x62fff3][e])
    this.leather.color.set([0x241c1b, 0x603324, 0x101d34][e])
    this.welt.color.set([0x392920, 0x4b271c, 0x171c26][e])
    this.thread.color.set([0xccb594, 0xf0dac0, 0xb29881][e])
    this.bridge.color.set([0xa8adb8, 0xdaa353, 0x505361][e])
    this.printing.forEach(({ mat, colors }) => {
      mat.color.set(colors[e])
      mat.emissive.set(colors[e])
    })
  }

  night(amount: number) {
    this.lume.emissiveIntensity = 2.2 * amount
    this.ruby.emissiveIntensity = .44 * (1 - amount)
    this.printing.forEach(({ mat }) => { mat.emissiveIntensity = .24 * (1 - amount) })
  }
}
