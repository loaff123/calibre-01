import { TAU } from '../engine/gears'

export type Pen = CanvasRenderingContext2D

/** Font shaping is performed at 100 px even for lettering only a fraction of
 * a model unit tall. Tracking and optical alignment are specified in em. */
export function label(c: Pen, text: string, size: number, x = 0, y = 0,
  weight = 500, tracking = 0, family = 'Arial, sans-serif') {
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  c.font = weight + ' 100px ' + family
  c.textBaseline = 'alphabetic'
  const cap = c.measureText('H').actualBoundingBoxAscent || 72
  if (tracking) {
    const letters = [...text].map(char => ({ char, w: c.measureText(char).width }))
    let dx = -(letters.reduce((a, glyph) => a + glyph.w, 0) + (letters.length - 1) * tracking * 100) / 2
    for (const { char, w } of letters) {
      c.fillText(char, dx + w / 2, cap / 2)
      dx += w + tracking * 100
    }
  } else c.fillText(text, 0, cap / 2)
  c.restore()
}

export function arcLabel(c: Pen, text: string, r: number, mid: number, size: number,
  weight = 600, tracking = .08, upright = false) {
  const dir = upright && Math.cos(mid) < -.02 ? -1 : 1
  c.save()
  c.font = weight + ' 100px Arial, sans-serif'
  const glyphs = [...text].map(char => ({ char, advance: (c.measureText(char).width / 100 + tracking) * size / r }))
  c.rotate(mid - dir * glyphs.reduce((sum, g) => sum + g.advance, 0) * .5)
  for (const { char, advance } of glyphs) {
    c.rotate(dir * advance / 2)
    c.save()
    c.translate(0, -r)
    if (dir < 0) c.rotate(Math.PI)
    label(c, char, size, 0, 0, weight)
    c.restore()
    c.rotate(dir * advance / 2)
  }
  c.restore()
}

export function divisions(c: Pen, n: number, radius: number, major: number, thick: number, thin: number,
  long: number, short: number, arc = TAU, start = 0) {
  for (let j = 0; j < n; j++) {
    const big = j % major === 0
    const w = big ? thick : thin
    c.save()
    c.rotate(j * arc / n + start)
    c.fillRect(-w / 2, -radius, w, big ? long : short)
    c.restore()
  }
}
