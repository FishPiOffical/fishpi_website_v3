import type { CultivationFace } from '@/api/v3-cultivation'
import { hairPaint, irisPaint } from './faceColors'

export type PortraitHeadVariant = 'male' | 'female'
type RGB = [number, number, number]
type Eye = { x: number; y: number; iris: number; width: number }
type Rect = [number, number, number, number]

// All registrations use the same face drawing board. Hairstyles retain their native crop and resolution.
const hairRects: Record<CultivationFace['hair'], Rect> = {
  knot: [-121, -93, 712, 804], short: [12, -35, 583, 545], silver: [-35, -18, 630, 720],
  twin: [-2, -12, 589, 583], braid: [4, -34, 587, 806], pony: [-245, -78, 834, 822], wave: [-130, -17, 758, 698],
}
const eyes: Record<PortraitHeadVariant, Eye[]> = {
  male: [{ x: 299, y: 268, iris: 14, width: 48 }, { x: 435, y: 252, iris: 13, width: 39 }],
  female: [{ x: 310, y: 287, iris: 15, width: 49 }, { x: 441, y: 267, iris: 14, width: 40 }],
}
export const portraitSkinMultipliers: Record<CultivationFace['skin'], RGB> = {
  wheat: [1, 1, 1], fair: [1.07, 1.10, 1.13], honey: [.96, .87, .77],
  umber: [.70, .60, .55], rose: [1.045, .965, 1.025],
}
const art = import.meta.glob<string>('../../assets/cultivation-portraits/heads/*.webp', { eager: true, import: 'default' })
const images = new Map<string, Promise<HTMLImageElement>>()

function load(name: string) {
  let ready = images.get(name)
  if (!ready) {
    const source = new Image()
    source.src = art[`../../assets/cultivation-portraits/heads/${name}.webp`]!
    ready = source.decode().then(() => source).catch(error => {
      images.delete(name)
      throw error
    })
    images.set(name, ready)
  }
  return ready
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('无法绘制立绘')
  return context
}

function rgb(hex: string): RGB {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5), 16)]
}

function ramp(points: [number, string][]) {
  const rgbPoints = points.map(([stop, hex]) => ({ stop, color: rgb(hex) }))
  let upper = 1
  return Array.from({ length: 256 }, (_, level) => {
    while (upper < rgbPoints.length - 1 && level > rgbPoints[upper]!.stop) upper++
    const a = rgbPoints[upper - 1]!, b = rgbPoints[upper]!
    const f = (level - a.stop) / (b.stop - a.stop)
    return a.color.map((v, i) => v + (b.color[i]! - v) * f)
  })
}

function coloredHair(image: HTMLImageElement, face: CultivationFace) {
  const c = surface(image.width, image.height)
  c.drawImage(image, 0, 0)
  const pixels = c.getImageData(0, 0, image.width, image.height)
  const d = pixels.data
  const palette = hairPaint(face.hair, face.hairColor)
  const colors = ramp([[0, palette.line], [25, palette.dark], [58, palette.mid], [112, palette.light], [214, palette.glint], [255, '#fff9ea']])
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const red = d[i]!, green = d[i + 1]!, blue = d[i + 2]!
    // Leave the warm metallic hairpin and woven bands in their painted colours.
    if (red > 95 && red > blue * 1.65 && red - green > 19) continue
    const color = colors[Math.round(red * .299 + green * .587 + blue * .114)]!
    d[i] = color[0]!
    d[i + 1] = color[1]!
    d[i + 2] = color[2]!
  }
  c.putImageData(pixels, 0, 0)
  return c.canvas
}

// The painted closed eyelids are registered to the open head. Feather only the sockets,
// preserving the original eyebrows, face contour and the bridge of the nose.
function closedEyes(c: CanvasRenderingContext2D, image: HTMLImageElement, sockets: Eye[]) {
  const patch = surface(270, 134)
  patch.drawImage(image, 0, 0)
  const pixels = patch.getImageData(0, 0, 270, 134)
  for (let y = 0; y < 134; y++) {
    for (let x = 0; x < 270; x++) {
      const distance = Math.min(...sockets.map(e => ((x + 220 - e.x) / (e.width + 10)) ** 2 + ((y + 182 - e.y) / 30) ** 2))
      pixels.data[(y * 270 + x) * 4 + 3] = 255 * Math.min(1, Math.max(0, (1 - distance) * 4))
    }
  }
  patch.putImageData(pixels, 0, 0)
  c.drawImage(patch.canvas, 220, 182)
}

function paintFace(base: HTMLImageElement, closed: HTMLImageElement | undefined, variant: PortraitHeadVariant, face: CultivationFace) {
  const c = surface(627, 615)
  c.drawImage(base, 115, 15)
  const sockets = eyes[variant]
  if (closed) closedEyes(c, closed, sockets)
  const pixels = c.getImageData(0, 0, 627, 615), d = pixels.data
  const skin = portraitSkinMultipliers[face.skin]
  if (face.skin !== 'wheat') {
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue
      for (let k = 0; k < 3; k++) d[i + k] = d[i + k]! * skin[k]!
    }
  }
  if (!closed) {
    const [dark, mid, light] = irisPaint(face.eyes, face.irisColor)
    const iris = ramp([[0, '#151319'], [22, dark], [73, mid], [165, light], [255, '#fff8ef']])
    for (const e of sockets) {
      for (let y = e.y - e.iris; y <= e.y + e.iris; y++) {
        for (let x = e.x - e.iris; x <= e.x + e.iris; x++) {
          const radius = ((x - e.x) / e.iris) ** 2 + ((y - e.y) / (e.iris * .82)) ** 2
          if (radius >= 1) continue
          const i = (y * 627 + x) * 4
          const luma = Math.round(d[i]! * .299 + d[i + 1]! * .587 + d[i + 2]! * .114)
          if (luma > 186) continue // corneal catchlight
          const mix = Math.min(1, (1 - radius) * 4) * Math.min(1, (187 - luma) / 22)
          const tone = iris[luma]!
          for (let k = 0; k < 3; k++) d[i + k] = d[i + k]! * (1 - mix) + tone[k]! * mix
        }
      }
    }
    // Resample the original painted folds locally, tapering to zero at the edges of each socket.
    if (face.eyes !== 'calm') {
      const original = new Uint8ClampedArray(d)
      const open = face.eyes === 'apricot' ? 1.42 : face.eyes === 'keen' ? .70 : 1.06
      const tilt = face.eyes === 'peach' ? .17 : face.eyes === 'keen' ? .085 : -.025
      for (const e of sockets) {
        for (let y = e.y - 30; y <= e.y + 30; y++) {
          for (let x = e.x - e.width; x <= e.x + e.width; x++) {
            const dx = x - e.x, dy = y - e.y
            const depth = 1 - (dx / e.width) ** 2 - (dy / 30) ** 2
            if (depth <= 0) continue
            const direction = e === sockets[0] ? -1 : 1
            const sy = y + depth * (dy * (1 / open - 1) + direction * dx * tilt)
            const row = Math.floor(sy), f = sy - row
            const from = (row * 627 + x) * 4, to = (y * 627 + x) * 4
            for (let k = 0; k < 3; k++) d[to + k] = original[from + k]! * (1 - f) + original[from + 627 * 4 + k]! * f
          }
        }
      }
    }
  }
  c.putImageData(pixels, 0, 0)
  if (face.shape === 'oval') return c.canvas
  const shaped = surface(627, 615)
  shaped.drawImage(c.canvas, 0, 0)
  const jawStart = 275, jawEnd = 507
  shaped.clearRect(0, jawStart, 627, jawEnd - jawStart)
  for (let y = jawStart; y < jawEnd; y++) {
    const t = (y - jawStart) / (jawEnd - jawStart)
    const swell = face.shape === 'round' ? .115 * Math.sin(Math.PI * t) :
      (face.shape === 'square' ? .24 : -.16) * Math.sin(Math.PI * t) * t
    const chin = 363
    shaped.drawImage(c.canvas, 0, y, 627, 1, -chin * swell, y, 627 * (1 + swell), 1)
  }
  return shaped.canvas
}

async function composeHead(variant: PortraitHeadVariant, face: CultivationFace) {
  const [base, hair, closed] = await Promise.all([
    load(variant + '-face'), load(face.hair), face.eyes === 'smile' ? load(variant + '-closed') : undefined,
  ])
  const head = paintFace(base, closed, variant, face)
  const locks = coloredHair(hair, face)
  const draw = (c: CanvasRenderingContext2D, neck: CanvasRenderingContext2D) => {
    // The fashion plates have different open collars. Extend the painted neck underneath the
    // cloth; the collar itself then covers it at exactly the correct height and angle.
    neck.clearRect(0, 0, neck.canvas.width, neck.canvas.height)
    neck.drawImage(head, 0, 507, 627, 18, 0, 0, neck.canvas.width, neck.canvas.height)
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    c.save()
    if (c.canvas.width < 920) c.imageSmoothingQuality = 'high'
    c.scale(c.canvas.width / 920, c.canvas.height / 900)
    c.translate(252, 100)
    c.drawImage(head, 0, 0, 627, 509, 0, 0, 627, 509)
    // Only the back seam of a collar passes behind the cylinder of the neck.
    // Its raised left edge should disappear first; the near lapel stays on top.
    c.save()
    c.beginPath()
    c.moveTo(0, 505)
    c.lineTo(627, 505)
    c.lineTo(627, 621)
    c.lineTo(210, 547)
    c.lineTo(0, 547)
    c.closePath()
    c.clip()
    c.drawImage(head, 0, 507, 627, 18, 0, 506, 627, 168)
    c.restore()
    c.drawImage(locks, ...hairRects[face.hair])
    c.restore()
  }
  let thumbnail: { head: HTMLCanvasElement; neck: HTMLCanvasElement } | undefined
  return (c: CanvasRenderingContext2D, neck: CanvasRenderingContext2D) => {
    if (c.canvas.width !== 230) return draw(c, neck)
    // A group of map markers can share one resampled face. Copying at native size
    // also preserves the same antialiasing when a marker is recycled or resized.
    if (!thumbnail) {
      const small = surface(230, 225), collar = surface(157, 42)
      draw(small, collar)
      thumbnail = { head: small.canvas, neck: collar.canvas }
    }
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    c.drawImage(thumbnail.head, 0, 0)
    neck.clearRect(0, 0, neck.canvas.width, neck.canvas.height)
    neck.drawImage(thumbnail.neck, 0, 0)
  }
}

// The fitting mirror and its four outfit thumbnails all share the same face.
// Keep only three recent combinations, including in-flight preparations.
const faces = new Map<string, ReturnType<typeof composeHead>>()

export function preparePortraitHead(variant: PortraitHeadVariant, face: CultivationFace) {
  const key = [variant, face.shape, face.skin, face.hair, face.eyes, face.hairColor, face.irisColor].join('|')
  const found = faces.get(key)
  if (found) {
    faces.delete(key)
    faces.set(key, found)
    return found
  }
  const work = composeHead(variant, face).catch(error => {
    if (faces.get(key) === work) faces.delete(key)
    throw error
  })
  faces.set(key, work)
  if (faces.size > 3) faces.delete(faces.keys().next().value!)
  return work
}
