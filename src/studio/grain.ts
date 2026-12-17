import { TAU, clamp } from '../engine/gears'

// Surface fields use linear channels. The noise seed is fixed across reloads.
function generator(seed: number) {
  let state = seed
  return () => {
    state = Math.imul(state, 1664525) + 1013904223 | 0
    return (state >>> 0) / 4294967296
  }
}

type Grain = 'satin' | 'sunray' | 'azurage' | 'leather' | 'geneva' | 'perlage'
function finishField(kind: Grain, n: number) {
  const random = generator(768)
  const raw = new Uint8Array(n * n * 4)
  const tangents = kind === 'sunray' ? new Uint8Array(n * n * 4) : null
  const lines = Float32Array.from({ length: 8192 }, () => random() - .5)
  const byte = (v: number) => Math.round(255 * clamp(v))
  // Perlage repeats sixteen times per row. Compute one circular tool
  // impression per row, leaving the fine random grain unique per texel.
  const tool = new Float64Array(n / 16)
  for (let j = 0; j < n; j++) {
    const y = (j + .5) / n - .5
    if (kind === 'perlage') {
      const row = Math.floor(y * 21)
      const dy = (y * 21 - row) * .76 - .335
      for (let i = 0; i < tool.length; i++) {
        const u = ((i + .5) / n - .5) * 16 + row * .5
        const dx = u - Math.floor(u) - .5
        tool[i] = Math.sin(Math.hypot(dx, dy) * TAU * 14 + Math.atan2(dy, dx))
      }
    }
    for (let i = 0; i < n; ++i) {
      const x = (i + .5) / n - .5, k = 4 * (i + j * n)
      const grain = random() - .5
      let height = 0, rough = 0
      if (kind === 'sunray') {
        const phi = Math.atan2(y, x)
        const fiber = lines[Math.floor(8192 * (phi / TAU + .5)) % 8192]
        height = fiber * .55 + grain * .21
        rough = .8 + fiber * .27 + grain * .08
        const r = Math.sqrt(x * x + y * y)
        tangents![k] = byte(.5 + .5 * x / r)
        tangents![k + 1] = byte(.5 + .5 * y / r)
        tangents![k + 2] = tangents![k + 3] = 255
      } else if (kind === 'azurage') {
        const r = Math.sqrt(x * x + y * y)
        const stripe = Math.sin(r * TAU * 112)
        height = .37 * stripe + .06 * grain
        rough = .76 + .12 * stripe + .09 * grain
      } else if (kind === 'satin') {
        const scratch = lines[i] * .55 + lines[(i * 5 + (j >> 5)) & 8191] * .19
        height = scratch + grain * .13
        rough = .82 + .26 * scratch + .08 * grain
      } else if (kind === 'leather') {
        // Fine pebbled calfskin. Jittered cell boundaries, pores and wandering creases.
        const u = x * 46 + .36 * Math.sin(y * 23), v = y * 43 + .32 * Math.sin(x * 28)
        const a = Math.floor(u), b = Math.floor(v)
        let d = 4, e = 4
        for (let yy = b - 1; yy <= b + 1; ++yy) for (let xx = a - 1; xx <= a + 1; ++xx) {
          const q = ((xx + 46) % 46 + 46 * ((yy + 43) % 43)) * 2
          const dx = xx + .5 + lines[q] * .87 - u
          const dy = yy + .5 + lines[q + 1] * .9 - v
          const l = dx * dx + dy * dy
          if (l < d) { e = d; d = l } else if (l < e) e = l
        }
        const pore = clamp(1 - (Math.sqrt(e) - Math.sqrt(d)) * 8)
        height = .14 - pore * .46 - d * .35 + grain * .29
        rough = .8 + .18 * pore + .24 * grain - .14 * d
      } else if (kind === 'geneva') {
        const u = (x + .22 * y) * 15
        const wave = u - Math.floor(u)
        const file = Math.sin(1890 * (y - .18 * x + .038 * (wave - .5) ** 2))
        height = .23 * Math.cos(wave * TAU) + .12 * file + .13 * grain
        rough = .54 + .39 * wave + .14 * grain
      } else {
        const swirl = tool[i % tool.length]
        height = .11 * swirl + .17 * grain
        rough = .76 + .096 * swirl + .16 * grain
      }
      raw[k] = byte(.5 + height)
      raw[k + 1] = byte(rough)
      raw[k + 2] = raw[k + 3] = 255
    }
  }

  const image = (data: Uint8Array<ArrayBuffer>) => ({ data, width: n, height: n })
  // Tangent-space normals preserve long directional scratches when the case is at grazing incidence.
  function normals(strength: number) {
    const rgba = new Uint8Array(raw.length)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; ++i) {
      const k = 4 * (i + j * n)
      const dx = raw[4 * ((i + 1) % n + j * n)] - raw[k]
      const dy = raw[4 * (i + ((j + 1) % n) * n)] - raw[k]
      const mill = kind === 'geneva' ? ((i / n + .22 * j / n) * 15 % 1 - .5) * .28 : 0
      rgba[k] = clamp(128 - dx * strength + mill * 127, 0, 255)
      rgba[k + 1] = clamp(128 - dy * strength + mill * 28, 0, 255)
      rgba[k + 2] = rgba[k + 3] = 255
    }
    return image(rgba)
  }
  return { map: image(raw), normals, tangents: tangents && image(tangents) }
}

/** Each channel buffer has a single owner and can go straight to WebGL
 * after transfer from the worker. No image decoding or colour conversion. */
export function exteriorFields() {
  const satin = finishField('satin', 512)
  const radial = finishField('sunray', 1024)
  const grooves = finishField('azurage', 512)
  const hide = finishField('leather', 512)
  return {
    satin: satin.map, hair: satin.normals(.16),
    radial: radial.map, tangents: radial.tangents!,
    grooves: grooves.map, circles: grooves.normals(.24),
    hide: hide.map, pebble: hide.normals(.87),
  }
}

export function movementFields() {
  const stripes = finishField('geneva', 1024)
  const swirls = finishField('perlage', 1024)
  return {
    stripes: stripes.map, bands: stripes.normals(.34),
    swirls: swirls.map, stipple: swirls.normals(.14),
  }
}

export function grainFields() {
  return { ...exteriorFields(), ...movementFields() }
}

export type GrainFields = ReturnType<typeof grainFields>
