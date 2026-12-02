import type { CultivationFace } from '@/api/v3-cultivation'
import type { AvatarDirection } from './paperDoll'
import { hairPaint, irisPaint, type HairPaint } from './faceColors'

type Brush = CanvasRenderingContext2D
type Paint = string | CanvasGradient

// Local origin is the bridge of the nose. The hat, collar and walking poses share this anchor.
export const illustratedSkinTones = {
  wheat: { light: '#ffdec0', base: '#efb78f', shadow: '#cb9276', line: '#9a685e', blush: '#d87f72' },
  fair:  { light: '#fff0d8', base: '#ffe2cb', shadow: '#eab59e', line: '#b98275', blush: '#e99891' },
  umber: { light: '#d19872', base: '#ae7257', shadow: '#885042', line: '#68433d', blush: '#bb665f' },
  honey: { light: '#f3c38a', base: '#d99e64', shadow: '#bd825a', line: '#905f4b', blush: '#c77c65' },
  rose:  { light: '#ffe0cf', base: '#f5c0b3', shadow: '#d59a94', line: '#a77473', blush: '#df8990' },
}
type SkinPaint = (typeof illustratedSkinTones)[keyof typeof illustratedSkinTones]

const paths = new Map<string, Path2D>()
// Cache the small fixed library of ink shapes; animated positions are canvas transforms.
function shape(c: Brush, d: string, fill?: Paint, stroke?: Paint, width = 1.65) {
  let path = paths.get(d)
  if (!path) { path = new Path2D(d); paths.set(d, path) }
  if (fill) { c.fillStyle = fill; c.fill(path) }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path) }
}
function wash(c: Brush, x1: number, y1: number, x2: number, y2: number, ...colors: string[]) {
  const g = c.createLinearGradient(x1, y1, x2, y2)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}
function oval(c: Brush, x: number, y: number, rx: number, ry: number, color: Paint, tilt = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, tilt, 0, 2 * Math.PI); c.fillStyle = color; c.fill()
}
function pin(c: Brush, x: number, y: number, metal = '#e6c780') {
  c.save(); c.translate(x, y)
  shape(c, 'M-10 4L14 -6', undefined, '#6a5251', 2.6)
  shape(c, 'M-9 3L14 -7', undefined, metal, 1.45)
  shape(c, 'M14 -7Q15 -12 19 -12Q22 -9 18 -6Q16 -5 14 -7Z', '#89bfb0', '#516e69', 0.85)
  oval(c, 18, -10, 1.5, .75, '#e2edce', -.4)
  c.restore()
}

// The plait and ribbon follow their attachment around the head as it turns.
function braid(c: Brush, x: number, y: number, p: HairPaint) {
  c.save(); c.translate(x, y); c.rotate(-.13)
  for (let i = 0; i < 6; i++) {
    c.save(); c.translate(i * 1.15, 10 * i); const taper = 1 - i * .07; c.scale(taper, taper)
    shape(c, 'M-3 -3C-15 0 -10 11 0 16C11 12 12 3 4 -3L0 1Z', p.mid, p.line, 1.45)
    shape(c, 'M-7 0Q-9 5 1 11Q7 6 7 2Q3 7 2 7Q-3 4 -7 0Z', p.light)
    shape(c, 'M-7 2Q-5 6 2 10', undefined, p.dark, 1.05); c.restore()
  }
  c.translate(5, 20)
  shape(c, 'M-3 38Q0 43 -5 51Q5 50 8 43Q8 40 4 38Z', p.mid, p.line, 1.1)
  shape(c, 'M-4 37Q0 39 6 36L6 40Q1 43 -4 40Z', '#ba655d', '#794e4e', 1)
  c.restore()
}
function sideLocks(c: Brush, hair: CultivationFace['hair'], p: HairPaint, turn: number, hat: boolean) {
  const sheen = wash(c, -33, -22, 26, 57, p.light, p.mid, p.dark)
  if (hair === 'twin') {
    for (const side of [-1, 1]) {
      c.save(); c.translate(side * ((hat ? 43 : 48) - turn * 6) - turn * 7, (hat ? -17 : -24) + side * turn * 5); c.scale(side, 1)
      shape(c, 'M-10 -9C-11 -24 9 -29 17 -16C26 -15 26 2 16 6C25 9 22 23 12 29Q13 20 6 15C-2 10 -2 3 -10 -9Z', sheen, p.line, 1.9)
      shape(c, 'M-8 -11C-10 -23 8 -25 14 -15C5 -20 -3 -14 -5 -7Z', p.light)
      shape(c, 'M1 -16Q13 -15 17 -6M6 -18Q17 -16 18 -11', undefined, p.dark, 1.1)
      shape(c, 'M2 3Q9 1 12 4L10 9Q7 7 2 8Z', '#d3ae70', '#7d5a54', .85)
      shape(c, 'M8 8Q12 20 7 30Q12 27 13 21L14 31Q19 21 12 9Z', '#b26567', '#89565b', .8)
      oval(c, 11, 7, 2.5, 2.5, '#add4bb'); c.restore()
    }
  } else if (hair === 'pony') {
    c.save()
    // Bind the ponytail low under the bamboo brim, keeping its loose end visible.
    if (hat) { c.translate(-turn * 8 - 2, 6); c.scale(.88, .82) }
    else { c.translate(-turn * 15 - 2, -5); c.scale(1.06, 1.3) }
    shape(c, 'M-10 -43C-26 -59 -48 -41 -48 -24C-55 -5 -66 6 -62 21Q-59 13 -54 13C-58 25 -53 34 -61 40C-45 44 -34 31 -35 19C-29 6 -18 7 -14 -7Q-9 -20 -4 -27Z', sheen, p.line, 2)
    shape(c, 'M-13 -43C-29 -50 -42 -38 -44 -24Q-45 -8 -53 1Q-45 -3 -41 -14C-36 -30 -31 -42 -13 -43Z', p.light)
    shape(c, 'M-47 0Q-58 20 -49 29M-41 -22Q-44 -10 -47 -6', undefined, p.light, 1.25)
    shape(c, 'M-1 -42C-15 -43 -20 -26 -31 -24Q-22 -22 -21 -24Q-22 -19 -26 -15C-11 -24 -12 -36 -1 -37Z', '#83b5ae', '#496c71', .9); c.restore()
  } else if (hair === 'silver' || hair === 'wave') {
    c.save(); c.translate(-turn * 4, -1); c.scale(1.02, hair === 'silver' ? 1.27 : 1.11)
    const mane = hair === 'silver'
      ? 'M-32 -25C-60 -3 -45 28 -58 55Q-49 54 -44 46Q-48 61 -42 66Q-41 56 -28 53Q-19 53 -14 36H18Q27 58 41 60Q36 54 39 48Q43 53 51 53C46 43 52 36 48 23Q49 -4 34 -26Z'
      : 'M-32 -24C-53 -21 -55 0 -48 12C-42 27 -66 27 -57 45Q-59 36 -51 37C-56 56 -40 62 -28 53Q-38 55 -37 47Q-27 49 -18 36H16Q28 47 25 55Q41 60 46 45Q52 50 49 55C62 46 58 37 52 31C46 21 54 16 52 5Q50 -16 34 -23Z'
    if (hair === 'wave') {
      for (const side of [-1, 1]) {
        c.save(); c.translate(side * (35 - turn * 3), 0); c.scale(side, side > 0 ? 1 : .88)
        shape(c, 'M-6 0C22 7 -2 26 14 38C32 50 13 58 19 70Q21 76 27 73C24 83 9 81 6 71Q2 65 9 57Q18 49 7 46C-11 40 -5 27 -4 21Q0 13 -6 8Z', sheen, p.line, 1.6)
        shape(c, 'M8 9Q13 16 7 27Q4 33 8 38M19 48Q23 52 16 59Q9 67 15 74', undefined, p.light, 2)
        c.restore()
      }
    }
    shape(c, mane, sheen, p.line, 1.85)
    shape(c, 'M-38 3Q-40 21 -45 31Q-49 42 -47 46M35 15Q45 31 41 39', undefined, p.light, 2)
    c.restore()
  }
}

function knot(c: Brush, p: HairPaint, x: number, compact: boolean) {
  c.save(); c.translate(x, compact ? -40 : -54); c.rotate(-.19); if (compact) c.scale(.7, .7)
  shape(c, 'M-16 3C-24 -13 -11 -23 2 -19C18 -22 25 -7 14 4Q1 10 -16 3Z',
    wash(c, -6, -19, 3, 6, p.light, p.mid, p.dark), p.line, 1.8)
  shape(c, 'M-14 -2C-17 -14 -3 -21 5 -15Q-8 -15 -10 -4ZM0 -16Q12 -17 16 -7Q8 -12 4 -11Z', p.light)
  shape(c, 'M-13 3Q0 -3 13 -10M-7 4Q8 0 14 -7', undefined, p.dark, 1.1)
  shape(c, 'M-17 3Q-1 6 13 1L14 6Q-2 11 -14 8Z', '#8db9ab', '#4a6e70', .95)
  pin(c, 7, 2); c.restore()
}

const jaws = {
  oval: 'M-42 -12C-44 6 -40 24 -30 35C-22 43 -10 50 0 50C11 50 23 42 31 34C40 24 44 6 40 -12Z',
  square: 'M-43 -12C-45 4 -43 24 -38 33C-35 38 -28 41 -21 44Q-11 48 -3 48Q5 48.6 12 46.5C25 43 34 38 38 31Q45 16 41 -13Z',
  round: 'M-43 -12C-49 5 -47 21 -40 31C-32 41 -18 47 -2 47C14 47.8 32 42 40 32Q49 20 43 -12Z',
  heart: 'M-44 -12C-48 4 -44 21 -34 30C-25 37 -15 42 -8 47Q-2 51.2 1.5 51Q6 50.5 12 45.7C23 38 35 31 40 22Q45 11 40 -13Z',
}
// The nose, philtrum, two lips and chin are a single uninterrupted side silhouette.
const profileCheek = 'C39.6 36 38.4 35.1 39.5 34.1C40.5 33 41.5 32.3 40.8 31.2Q40.5 30.1 39.6 29.4Q41.6 27.7 41.1 24.9C44.7 24.7 46.1 23.5 44.9 21.5C43.2 19.5 41.6 17.8 41.4 15.2Q43.6 3.8 39 -13Z'
const profileJaws = {
  oval: 'M-34 -22C-42 6 -23 34 -3 42Q10 49 21 48.5C29 48.2 34 44.2 37.3 39.8Q39 37.9 39.6 36.2' + profileCheek,
  square: 'M-34 -22C-41 8 -27 31 -15 38Q5 49 20 47.8Q30 47.4 36.8 41.7Q39 39.2 39.6 36.2' + profileCheek,
  round: 'M-35 -22C-44 5 -35 29 -17 39C-3 47 13 49 24 46.6Q34.5 44.8 38.1 39.3Q39 38.4 39.6 36.2' + profileCheek,
  heart: 'M-34 -22C-41 5 -27 28 -13 36C-3 41 12 50.5 21 49.7Q29 49.1 36.7 40.3Q39 38.4 39.6 36.2' + profileCheek,
}
function ear(c: Brush, x: number, y: number, scaleX: number, p: SkinPaint) {
  c.save(); c.translate(x, y); c.scale(scaleX, 1)
  shape(c, 'M5 -6C-1 -15 -14 -11 -12 -1C-11 7 -3 12 4 9Q8 7 7 3Z',
    wash(c, -8, -9, 2, 11, p.light, p.base, p.shadow), p.line, 1.3)
  shape(c, 'M-8 -3C-7 -9 0 -8 2 -2Q-4 -4 -4 1Q-4 5 -1 6Q-6 6 -7 1Q-3 -3 -8 -3Z', p.shadow)
  shape(c, 'M-9 -4Q-6 -10 -2 -7', undefined, p.light, 1); c.restore()
}
function blush(c: Brush, x: number, y: number, width: number, color: string, angle = 0) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(width, Math.min(7.8, width * .6))
  const tint = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  tint.addColorStop(0, color + '63'); tint.addColorStop(.5, color + '37'); tint.addColorStop(1, color + '00')
  oval(c, 0, 0, 1, 1, tint); c.restore()
}

// Draw the upper contour twice: it bounds the white first, then a tapered brush edge sits over the iris.
const eyes = {
  calm: { top: 'M-11.2 .9C-8.6 -3.9 -3.6 -6.3 2 -5.6Q7.8 -5 10.9 .6', bottom: 'Q8.1 5 2.8 5.9Q-5.7 7.1 -11.2 .9Z', ink: 'Q6.8 -3.9 2.2 -4.2C-3.3 -4.8 -7.2 -2.6 -10 1.3Q-11 2.3 -12.1 .2Z' },
  keen: { top: 'M-12.4 -3.1Q-7.5 -5.9 -2.4 -5.2C2.7 -4.6 7.3 -2.7 11.3 1.7', bottom: 'Q6.7 5.1 .5 4.9Q-7.6 4.8 -12.4 -3.1Z', ink: 'Q5.1 -2.9 -2.5 -3.8Q-7.5 -4.6 -11.4 -2Q-12.1 -1.9 -13 -3.5Z' },
  apricot: { top: 'M-11.8 1C-9.1 -5.1 -3.7 -7.8 1.8 -7.3Q8.3 -7 10.8 .8', bottom: 'Q8.1 7.4 2.5 8Q-5.5 9.4 -11.8 1Z', ink: 'Q8 -5.6 2.2 -5.8C-3.5 -6.6 -7.4 -3.5 -10.5 1.8Q-11.7 2.1 -12.7 .6Z' },
  peach: { top: 'M-14 -3.6C-12.1 -2.9 -10.6 -3.6 -8 -4.6C-1.9 -6.9 5.1 -4.8 10.9 1.6', bottom: 'Q7.3 5.5 1.5 5.7C-5.3 5.8 -9.5 2.7 -14 -3.6Z', ink: 'Q5 -3.2 .3 -3.6C-5.2 -4.6 -8.6 -1.4 -11 -1.8Q-13.1 -1.9 -14 -3.6Z' },
}
function eye(c: Brush, face: CultivationFace, x: number, y: number, sx: number, sy: number, gaze: number, lightSide: number, closed: boolean) {
  const skin = illustratedSkinTones[face.skin]
  c.save(); c.translate(x, y); c.scale(sx, sy)
  const lash = wash(c, -11, -2, 10, 1, '#564242', '#3f3538', '#8d675b')
  if (closed || face.eyes === 'smile') {
    const line = closed
      ? 'M-11 -.8C-7 2.7 -3.5 4.3 1 4Q6 3.8 10.8 .7Q6.2 5.4 .9 5.6Q-6.2 5.7 -11 -.8Z'
      : 'M-11.7 1.2C-8.4 -2.9 -4.8 -5.3 -.8 -5.2Q6.3 -5 10.2 .4Q4.8 -3.6 -.7 -3.6Q-5 -3.6 -10 .8Z'
    shape(c, line, lash)
    shape(c, closed ? 'M-7.9 4.9Q-5 6.4 -2.6 6.4' : 'M-8.7 4Q-6.5 5.7 -4.3 5.8', undefined, skin.line + '86', .75)
    c.restore(); return
  }
  const contour = eyes[face.eyes]
  const opening = contour.top + contour.bottom
  shape(c, opening, wash(c, 0, -7, 0, 7, '#d4c4b9', '#fff4e1', '#fff9ec'),
    wash(c, -12, 0, 11, 0, skin.line + 'bd', skin.line + '74', skin.base), .85)
  c.save(); c.clip(paths.get(opening)!)
  const [rim, hue, glow] = irisPaint(face.eyes, face.irisColor)
  c.translate(gaze + .9, -.55)
  const radius = face.eyes === 'apricot' ? 6.8 : 6.45
  oval(c, 0, 0, radius, radius * 1.14, rim)
  const iris = c.createLinearGradient(0, -7, 0, 7)
  iris.addColorStop(0, rim); iris.addColorStop(.37, rim); iris.addColorStop(.62, hue); iris.addColorStop(1, glow)
  oval(c, 0, 0, radius - .65, radius * 1.14 - .7, iris)
  oval(c, lightSide * .15, -.6, 3.05, 3.28, wash(c, 0, -3.8, .4, 3.5, '#342c31', rim, rim))
  shape(c, 'M-4.2 3.4Q-1.1 6.1 3.5 3.9Q1.4 6.9 -1.3 5.8Q-3.6 5.2 -4.2 3.4Z', glow + 'd2')
  oval(c, lightSide * 2.2, -2.35, 1.75, 1.38, '#fff9e9', lightSide * .27)
  oval(c, -lightSide * 3.2, 3.05, .83, .6, glow)
  c.restore()
  shape(c, contour.top + contour.ink, lash)
  const crease = face.eyes === 'apricot' ? 'M-8.8 -5.8Q-4.1 -10 .1 -9.4' : 'M-9 -5.9Q-5.6 -8 -2.3 -7.7'
  shape(c, crease, undefined, wash(c, -10, -6, 1, -8, skin.line + '24', skin.line + '90', skin.line + '12'), .74)
  c.restore()
}
const brows = {
  calm: 'M-10.8 .5C-7.1 -2.7 -1.4 -3.4 4.5 -2.1Q8.5 -1.4 9 -.4Q8.8 .3 7.4 .2C1.3 -1.2 -5 -2.4 -10.8 .5Z',
  keen: 'M-11.6 -2.3Q-5.7 -4.5 -.8 -3Q6 -.6 9.7 .4Q10.4 1.3 8.5 1.8Q4.3 1.2 -1.6 -1Q-6.3 -2.8 -11.6 -2.3Z',
  apricot: 'M-10.6 .5C-6.8 -3.7 -2 -5.1 3.4 -3.8Q7.3 -2.8 8.3 -1.8Q7.9 -.9 6.2 -1.5C-.6 -3.9 -5.2 -3.3 -10.6 .5Z',
  smile: 'M-10.7 -.3Q-5.1 -6 .4 -5Q6.6 -4.4 8.4 -2.1Q7.9 -1.4 6.3 -2.2Q-1.3 -6 -10.7 -.3Z',
  peach: 'M-10.6 .3C-7.9 -3.5 -2.5 -4.2 2.5 -3.3Q6.4 -2.7 9 -1.7Q9.6 -.8 7.8 -.6C1.2 -2 -4.6 -3.5 -10.6 .3Z',
}
function brow(c: Brush, face: CultivationFace, x: number, y: number, sx: number, p: HairPaint) {
  c.save(); c.translate(x, y); c.scale(sx, 1.12)
  shape(c, brows[face.eyes], wash(c, -10, -2, 9, -1, p.mid + '99', p.line + 'e4', p.mid + 'cf')); c.restore()
}
const lips = {
  calm: { seam: 'M-5 .1Q-2.8 -.15 -.2 .25Q2.8 .65 5.2 -.35', lower: 'M-3.5 .4Q-.5 3.1 2.8 1.6L4.3 .2Q.2 1.1 -3.5 .4Z' },
  keen: { seam: 'M-4.8 .4Q-1.7 -.65 .3 -.35Q2.8 -.05 4.8 -.3', lower: 'M-3.3 .35Q-.4 2.3 2.6 1.5L3.8 .2Q-.1 .1 -3.3 .35Z' },
  apricot: { seam: 'M-4.1 .1Q-1 -1 .2 -.6Q2.6 -.1 4.4 .4', lower: 'M-4.1 .2Q-1.8 3.8 .7 3.4Q3.1 3.1 4.4 .4Q-.4 -.1 -4.1 .2Z' },
  peach: { seam: 'M-5.7 -.4C-3 .3 -1.4 1.1 .4 .9Q3.1 .8 5.7 -.9', lower: 'M-4.8 .15Q-1.5 3.4 1.1 2.6Q3.1 2.3 4.4 .3Q.7 1.8 -4.8 .15Z' },
  smile: { seam: 'M-6.5 -1Q-1.5 .8 1 .4Q4.1 .2 6.2 -1', lower: 'M-6.5 -1Q-4.2 4.9 .1 5.2Q3.7 5.5 6.2 -1Q.2 1.5 -6.5 -1Z' },
}
function mouth(c: Brush, face: CultivationFace, x: number, y: number, sx: number, closed: boolean, skin: SkinPaint) {
  c.save(); c.translate(x, y); c.scale(sx, 1)
  const expression = closed ? 'calm' : face.eyes
  const lip = lips[expression]
  shape(c, lip.lower, expression === 'smile' ? '#bd7a72' : skin.blush + 'a6')
  shape(c, lip.seam, undefined, wash(c, -6, 0, 6, 0, skin.line + 'ae', '#925c56', skin.line + 'aa'), 1.05)
  if (expression === 'smile') shape(c, 'M-2.3 3.4Q1.5 1.6 3.5 2.2Q.7 5.7 -2.3 3.4Z', '#e4a196')
  c.restore()
}
// At 48 cells a painted catchlight covers less than a quarter of a pixel. Give each open eye
// a whole light cell, an ink lash and a coloured iris, at exactly the normal portrait anchors.
const spriteEye: typeof eye = (c, face, x, y, sx, sy, gaze, _lightSide, closed) => {
  const transform = c.getTransform()
  const center = transform.transformPoint({ x: x + sx * gaze, y })
  const unit = Math.max(1, Math.round(Math.abs(transform.d * sy) * 4))
  const width = Math.max(3 * unit, Math.round(Math.abs(transform.a * sx) * 22))
  const left = -Math.floor(width / 2)
  const ink = '#392e38'
  c.save()
  c.setTransform(Math.sign(transform.a * sx), 0, 0, 1, Math.round(center.x), Math.round(center.y))
  c.fillStyle = ink
  if (closed || face.eyes === 'smile') {
    c.fillRect(left, 0, width, unit)
    c.fillRect(left, closed ? -unit : unit, unit, unit)
  } else {
    const iris = irisPaint(face.eyes, face.irisColor)
    const tall = face.eyes === 'keen' || face.eyes === 'peach' ? unit : 2 * unit
    const irisWidth = Math.min(3 * unit, width - unit)
    c.fillStyle = '#ddcbb5'; c.fillRect(left + unit, -unit, width - unit, tall + unit)
    c.fillStyle = ink; c.fillRect(left, -2 * unit, width - unit, unit)
    if (face.eyes === 'keen' || face.eyes === 'peach') c.fillRect(left, -3 * unit, unit, unit)
    c.fillStyle = iris[0]; c.fillRect(-unit, -unit, irisWidth, tall + unit)
    c.fillStyle = iris[1]; c.fillRect(-unit, tall - unit, irisWidth - unit, unit)
    c.fillStyle = '#282636'; c.fillRect(0, -unit, unit, 2 * unit)
    c.fillStyle = '#fff8e6'; c.fillRect(-unit, -unit, unit, unit)
  }
  c.restore()
}
const spriteMouth: typeof mouth = (c, face, x, y, sx, closed, skin) => {
  c.save(); c.translate(x, y); c.scale(sx, 1)
  c.fillStyle = '#9c5c59'; c.fillRect(-5, -1.5, 10, 3.2)
  if (!closed && face.eyes === 'smile') {
    c.fillStyle = skin.blush; c.fillRect(-2.5, 1, 5, 3)
  }
  c.restore()
}
function faceArt(c: Brush, face: CultivationFace, turn: number, profile: boolean, lightSide: number, eyesClosed: boolean, hair: HairPaint, pixelArt: boolean) {
  const paintEye = pixelArt ? spriteEye : eye
  const paintMouth = pixelArt ? spriteMouth : mouth
  const skin = illustratedSkinTones[face.skin]
  c.save(); c.translate(turn * 4, 0)
  const jaw = profile ? profileJaws[face.shape] : jaws[face.shape]
  c.save()
  if (!profile) c.transform(1, 0, turn * .26, 1, 0, 0)
  const light = c.createRadialGradient(-8 + turn * 21, 14, 6, -6 + turn * 20, 14, 63)
  light.addColorStop(0, skin.light); light.addColorStop(.58, skin.base); light.addColorStop(1, skin.shadow)
  shape(c, jaw, light, skin.line, 1.45); c.clip(paths.get(jaw)!)
  shape(c, profile ? 'M-30 24Q-14 44 18 46Q31 47 38 39Q28 55 13 52Q-16 50 -30 30Z'
    : 'M-42 22C-33 38 -12 49 1 47Q21 46 36 31Q20 52 1 53Q-27 50 -42 31Z', skin.shadow + '55')
  if (!profile) c.transform(1, 0, -turn * .26, 1, 0, 0)
  c.translate(-turn * 6, 3)
  shape(c, profile ? sideFringe : fringes[face.hair], skin.shadow + '79')
  c.restore()
  if (profile) {
    blush(c, 21, 26, 15, skin.blush, -.15)
    paintEye(c, face, 28, 13.2, .7, .98, 1.7, lightSide, eyesClosed)
    brow(c, face, 28, 1.5, .73, hair)
    shape(c, 'M42.5 23.7Q40.9 24.5 39.9 23.8', undefined, skin.line + '9f', .9)
    paintMouth(c, face, 37.9, 31.6, .53, eyesClosed, skin)
  } else {
    const near = -17.8 + turn * 14, far = 17.8 + turn * 17
    const farWidth = 1 - turn * .56
    const gaze = turn * 2.8
    blush(c, near - 7.5, 24.8, 16, skin.blush, .16); blush(c, far + 6, 24.6 - turn * 2, 15 - turn * 6, skin.blush, -.16)
    paintEye(c, face, near, 13.2, 1.04, 1.14, gaze, lightSide, eyesClosed)
    paintEye(c, face, far, 13.2 - turn * 2.8, -1.04 * farWidth, 1.14 - turn * .24, -gaze, -lightSide, eyesClosed)
    brow(c, face, near, 1.3, 1, hair); brow(c, face, far, 1.3 - turn * 1.8, -farWidth, hair)
    c.save(); c.translate(turn * 26, 0)
    shape(c, 'M1.2 19Q1.7 21.3 3.5 22.8Q3.9 24.3 1.5 25.1Q-.3 25.5 -2.1 24.5Q1.1 24.2 1.6 22.9Z', skin.shadow + '8b')
    shape(c, 'M-1.8 22.6Q-.9 22.2 .1 22.3', undefined, skin.light, .98)
    c.restore()
    paintMouth(c, face, turn * 16.3, 33.1, 1 - turn * .16, eyesClosed, skin)
  }
  c.restore()
}

const fringes = {
  knot: 'M-49 20Q-59 7 -54 -14C-52 -43 -31 -56 -6 -55C24 -63 53 -43 53 -16Q60 0 46 21Q50 8 42 -4Q34 -6 26 -24C26 -14 28 -8 20 -4Q19 -16 7 -24C12 -7 -5 -2 -10 1Q-6 -6 -6 -12C-18 -4 -30 0 -35 13Q-34 4 -30 -4C-41 5 -36 21 -44 28Q-42 19 -46 10Z',
  short: 'M-52 21Q-53 12 -49 4L-58 9Q-51 0 -53 -9L-59 -5Q-55 -20 -47 -26L-53 -26Q-44 -47 -22 -50Q-31 -52 -33 -54Q-16 -57 -6 -54Q2 -62 13 -60Q10 -57 10 -54C32 -57 49 -39 50 -29L56 -30L53 -23Q61 -14 57 -5L52 -9Q58 4 47 18Q48 3 39 -4L38 3Q26 -7 25 -19L21 -9Q14 -16 11 -27Q7 -11 -4 -5Q-1 -12 -3 -15Q-9 -3 -26 1L-21 -7Q-31 -4 -34 8L-37 1Q-40 12 -46 23L-45 12Z',
  silver: 'M-47 27C-58 17 -57 -4 -53 -22C-49 -47 -30 -57 -6 -53C22 -62 47 -44 53 -24Q61 -5 48 15Q46 22 49 28Q39 23 41 9Q43 -7 23 -26Q25 -8 12 0Q15 -9 10 -19C7 -10 -3 -4 -15 -2Q-7 -7 -5 -13Q-20 -8 -30 0Q-40 10 -36 24Q-45 20 -44 8Q-49 18 -47 27Z',
  twin: 'M-50 23Q-56 9 -51 -8C-54 -39 -35 -56 -7 -54C18 -63 46 -46 51 -22Q59 -2 46 23Q47 8 40 1Q36 1 33 7Q30 0 31 -9L26 -3Q19 -5 17 -13Q12 -7 5 -8Q2 -12 2 -19Q-4 -9 -12 -5Q-18 -4 -23 -4L-18 -11Q-29 -8 -34 1Q-37 5 -39 12Q-40 8 -40 5Q-46 12 -44 23L-48 19Z',
  braid: 'M-49 23Q-55 15 -52 -2Q-58 -21 -45 -38C-34 -52 -17 -59 1 -54C32 -60 51 -38 52 -18Q57 -1 46 22Q46 7 38 -2Q25 -8 22 -22Q16 -12 4 -10Q11 -16 11 -23Q-1 -7 -24 -3Q-18 -7 -15 -13Q-26 -7 -35 4Q-39 11 -37 23Q-43 17 -44 9Q-48 16 -49 23Z',
  pony: 'M-50 24Q-56 12 -52 -6Q-54 -35 -35 -46Q-21 -58 -3 -54C24 -64 53 -43 52 -18Q57 0 46 23Q46 7 37 -2Q25 -7 22 -24Q22 -12 14 -6Q12 -15 4 -21Q6 -6 -10 5Q-7 -4 -10 -9Q-20 -2 -31 2L-27 -4Q-40 6 -39 19L-43 14Q-47 20 -48 27Z',
  wave: 'M-47 30C-57 27 -58 15 -52 6C-60 -8 -51 -26 -45 -31Q-39 -51 -13 -54Q-6 -55 -1 -52C21 -63 51 -43 51 -27Q61 -15 53 0C45 15 55 22 47 32Q48 26 42 21Q35 16 39 5Q42 -6 29 -13Q20 -19 20 -26Q19 -15 11 -10Q12 -16 8 -19C8 -5 -10 1 -21 -1Q-11 -4 -10 -11C-23 -7 -29 0 -32 8Q-36 18 -44 17Q-49 20 -47 30Z',
}
function backCap(c: Brush, p: HairPaint, hair: CultivationFace['hair'], rear: boolean) {
  c.save()
  // Seen from the front, the nape sits behind the neck, above even the shortest jaw.
  if (!rear) c.scale(1, .77)
  const tip = hair === 'short'
    ? 'M-48 -6C-59 6 -46 23 -48 32L-41 28Q-42 38 -30 44L-31 37Q-22 47 -14 47L-14 43Q-5 53 2 49Q14 47 20 40L19 46Q29 43 36 34L36 39Q50 33 48 23Q56 20 52 4Q58 -10 44 -23Z'
    : 'M-48 -9C-56 1 -51 22 -43 28Q-44 36 -38 41Q-35 34 -32 35Q-24 45 -12 47Q-13 42 -11 40Q-1 50 10 47Q9 43 11 40Q25 46 34 37Q32 35 35 30Q39 34 41 37Q49 28 48 21Q55 13 52 -4Q50 -20 39 -24Z'
  shape(c, tip, wash(c, -42, -9, 30, 49, p.mid, p.dark, p.line), p.line, 1.85)
  if (rear) {
    shape(c, 'M-43 -13Q-50 2 -40 21Q-34 33 -35 37Q-37 30 -41 27Q-53 11 -46 -9ZM-12 12Q-16 30 -6 41Q-9 35 -7 28Z', p.mid)
    shape(c, 'M-40 6Q-40 18 -32 25M33 13Q31 27 23 33M-27 28Q-21 35 -17 37', undefined, p.light, 1.1)
  }
  c.restore()
}

const sideFringe = 'M-48 26C-56 14 -56 -2 -52 -19C-46 -44 -27 -55 -6 -54C19 -63 43 -49 49 -33Q58 -22 54 -11Q51 -4 47 -2Q48 -9 42 -14Q40 -8 38 -6Q39 -15 33 -23Q36 -9 27 -4Q27 -10 22 -13Q19 -3 11 1Q13 -4 12 -7Q7 -2 3 6Q-4 20 -12 26Q-11 20 -12 16Q-15 26 -24 31L-23 25Q-28 34 -36 38Q-35 34 -37 29Q-43 32 -46 30L-44 23Z'

const hairHighlights = {
  knot: 'M-44 -22C-34 -48 -10 -52 -1 -46C-12 -47 -31 -38 -39 -25L-36 -33Q-41 -28 -44 -22ZM6 -45Q32 -44 41 -21Q28 -37 12 -39Q20 -35 21 -30Q16 -39 6 -45Z',
  short: 'M-47 -22Q-36 -46 -14 -46L-20 -41Q-31 -38 -38 -29L-36 -36ZM-8 -43Q4 -51 14 -46L8 -42L9 -38Q1 -41 -7 -35ZM19 -42Q38 -39 44 -22Q34 -32 26 -32L27 -35Z',
  silver: 'M-47 -18C-41 -42 -20 -52 -3 -47C-20 -47 -29 -38 -37 -26Q-34 -35 -29 -38Q-41 -30 -47 -18ZM2 -46C20 -52 42 -32 43 -22Q30 -38 13 -40Q23 -35 25 -28Q17 -40 2 -46Z',
  twin: 'M-43 -24Q-31 -47 -9 -46Q-24 -42 -34 -28Q-33 -33 -31 -36Q-40 -28 -43 -24ZM-2 -45Q9 -48 19 -43Q9 -42 7 -37Q5 -42 -2 -45ZM25 -41Q35 -38 41 -25L34 -31L35 -28Z',
  braid: 'M-43 -24C-33 -47 -6 -50 6 -44Q-16 -44 -33 -27Q-30 -34 -27 -36ZM13 -44Q37 -41 43 -21Q28 -38 14 -38L20 -36Z',
  pony: 'M-41 -29Q-28 -49 -7 -47Q-19 -42 -24 -36Q-24 -39 -21 -41Q-34 -36 -41 -29ZM-1 -45Q15 -50 28 -39Q14 -44 8 -38Q5 -43 -1 -45ZM30 -38Q40 -33 44 -21L38 -29Z',
  wave: 'M-45 -23C-40 -37 -26 -48 -14 -46Q-27 -41 -30 -32Q-30 -36 -28 -38Q-39 -31 -45 -23ZM-5 -44Q5 -51 20 -45Q9 -46 7 -40L6 -42L3 -40ZM24 -41Q41 -35 44 -22Q37 -31 28 -33L30 -34Z',
}

// Broad, overlapping locks carry the part and the flow even in the map-size silhouette.
const fringeLocks = {
  knot: 'M14 -44C4 -37 -3 -15 -27 -3Q-6 -15 -3 -29Q-12 -13 -37 1C-17 -16 -11 -39 14 -44ZM23 -39Q35 -27 37 -10L43 0Q31 -9 30 -21Q29 -32 23 -39Z',
  short: 'M-3 -45Q-7 -29 -24 -19L-17 -21Q-26 -10 -40 -6Q-32 -10 -32 -14L-41 -10C-26 -22 -21 -37 -3 -45ZM21 -42Q33 -35 35 -24L40 -19L34 -21L38 -13Q26 -23 21 -42Z',
  silver: 'M9 -47C5 -36 -4 -22 -26 -9C-36 -2 -42 8 -43 16C-46 2 -37 -12 -27 -19Q-4 -33 9 -47ZM20 -43Q21 -31 34 -18C41 -11 47 -2 44 8Q45 -5 32 -15Q18 -28 20 -43Z',
  twin: 'M3 -46Q-3 -25 -22 -14L-16 -16Q-24 -7 -37 -5C-23 -14 -15 -21 -13 -29Q-9 -42 3 -46ZM8 -44Q14 -30 23 -26Q28 -23 34 -17Q20 -20 15 -29Q11 -35 8 -44Z',
  braid: 'M16 -45C11 -35 -1 -23 -22 -17Q-29 -15 -37 -8Q-33 -17 -25 -21C-6 -28 6 -37 16 -45ZM24 -38Q29 -27 40 -19Q47 -13 48 -3Q44 -12 37 -15Q23 -25 24 -38Z',
  pony: 'M14 -45Q-1 -34 -3 -22C-9 -11 -29 -4 -37 6Q-35 -4 -23 -11Q-9 -20 -8 -29Q-12 -21 -16 -19Q-7 -37 14 -45ZM24 -41Q32 -32 35 -22Q39 -14 45 -10C33 -14 29 -26 24 -41Z',
  wave: 'M9 -46C0 -41 -7 -29 -24 -25C-32 -23 -35 -14 -34 -9Q-31 -18 -23 -19C-2 -23 -3 -38 9 -46ZM21 -41Q20 -33 32 -27C43 -21 47 -12 43 -5Q44 -16 31 -21Q18 -27 21 -41Z',
}

// Fine tapering strokes follow the part all the way into the fringe. A shared
// set of strokes across these cuts would make the bangs look stamped on.
const fringeSilk = {
  knot: 'M11 -44C-7 -37 -9 -18 -28 -8C-10 -20 -8 -38 11 -44ZM22 -39Q30 -32 32 -22Q29 -31 22 -39Z',
  short: 'M3 -44Q-7 -38 -14 -26Q-17 -22 -21 -19Q-15 -23 -11 -31Q-5 -40 3 -44ZM25 -35Q31 -32 34 -25Q30 -30 25 -35Z',
  silver: 'M8 -46C-4 -33 -9 -23 -27 -13Q-37 -6 -39 1C-34 -13 -18 -18 -9 -30Q1 -43 8 -46ZM25 -37Q37 -21 42 -16Q35 -21 25 -37Z',
  twin: 'M0 -44Q-7 -28 -18 -22Q-24 -18 -30 -12Q-25 -19 -18 -23Q-8 -29 0 -44ZM13 -40Q18 -32 23 -30Q17 -31 13 -40Z',
  braid: 'M13 -45C1 -33 -6 -28 -22 -21Q-29 -18 -34 -13Q-30 -19 -23 -22C-9 -28 1 -34 13 -45ZM27 -35Q32 -29 39 -25Q32 -28 27 -35Z',
  pony: 'M11 -44Q0 -36 -6 -25Q-12 -15 -25 -9Q-12 -17 -7 -26Q0 -38 11 -44ZM25 -37Q32 -30 34 -24Q30 -31 25 -37Z',
  wave: 'M8 -46Q-7 -39 -13 -31C-22 -21 -31 -23 -37 -10C-32 -24 -23 -22 -14 -32Q-6 -41 8 -46ZM24 -38C24 -29 34 -28 38 -20Q34 -26 29 -28Q24 -31 24 -38Z',
}
const rearLocks = {
  knot: 'M-8 -51C-36 -41 -47 -12 -38 15Q-41 -23 -12 -40Q-23 -28 -26 -16Q-17 -35 -4 -44ZM-30 29Q-9 35 7 12C4 28 -15 40 -25 35ZM11 -48Q40 -39 47 -6Q40 -31 16 -41Z',
  short: 'M-10 -48Q-32 -43 -44 -15L-32 -27L-36 -15Q-26 -29 -17 -31ZM18 -43Q34 -36 43 -16L36 -21L41 -9Q31 -20 24 -33ZM-34 15Q-29 30 -17 34L-22 23L-17 26L-22 17ZM9 12Q10 27 1 36Q15 31 20 20L15 23L17 16Z',
  silver: 'M-10 -50C-42 -41 -46 -3 -33 25C-39 0 -35 -28 -19 -39Q-32 -25 -31 -6Q-26 -36 -10 -50ZM9 -45C38 -32 33 8 28 25Q42 -4 33 -27Q26 -43 9 -45Z',
  twin: 'M-2 -49C-4 -27 -17 -14 -42 -7Q-12 -7 -5 -29Q-8 -10 -23 1Q-1 -8 1 -32ZM7 -49Q12 -18 44 -9C24 -10 12 -18 7 -29Q13 -4 30 2C11 -3 3 -21 7 -49Z',
  braid: 'M-8 -50C-40 -34 -44 -5 -36 14Q-40 -12 -18 -33Q-28 -16 -28 0Q-23 -29 -8 -50ZM-36 16Q-31 29 -5 37Q-23 25 -29 15Q-22 34 -2 40Q-25 38 -36 24ZM39 9Q35 29 4 40Q29 24 39 9Z',
  pony: 'M-5 -47C-31 -43 -47 -27 -47 -11Q-37 -32 -15 -37Q-29 -29 -36 -15Q-21 -37 -5 -47ZM-34 17C-11 19 13 2 24 -28Q20 5 -11 18Q-23 24 -34 17ZM-22 33C2 29 15 18 24 4Q18 27 -5 35Z',
  wave: 'M-9 -49C-38 -42 -42 -22 -34 -7Q-30 3 -38 20Q-25 6 -29 -7C-39 -27 -26 -39 -9 -49ZM12 -48C29 -39 38 -29 30 -12Q24 1 33 12Q40 22 32 33Q42 25 39 15C19 -10 50 -22 30 -39Z',
}

// A free lock sits in front of the ear. Its length and curl belong to the haircut,
// so turning sideways preserves more of the chosen silhouette than the cap alone.
const templeLocks = {
  knot: 'M-5 -13Q6 -11 6 2Q4 12 7 20Q1 17 0 12Q-2 18 -1 23Q-7 17 -6 10Q-3 -1 -5 -13Z',
  short: 'M-6 -12Q4 -9 6 0L4 9L8 8Q7 14 2 17L1 12L-3 20Q-7 15 -5 7L-8 10Q-7 1 -6 -12Z',
  silver: 'M-6 -14Q5 -10 5 2C7 13 -2 26 6 40Q-3 36 -5 26Q-7 32 -5 35C-14 22 -4 5 -6 -14Z',
  twin: 'M-4 -12Q6 -8 5 3Q2 10 7 17Q4 17 1 13L2 20Q-7 16 -5 7Q-4 -1 -4 -12Z',
  braid: 'M-5 -12Q3 -10 5 -1Q5 6 0 13Q-3 18 -1 21Q-8 18 -7 12Q-3 4 -5 -12Z',
  pony: 'M-4 -13C5 -6 5 2 3 9Q-1 20 7 24Q-2 25 -4 16Q-6 21 -4 25C-10 19 -7 10 -5 4Q-3 -5 -4 -13Z',
  wave: 'M-5 -13C7 -8 7 1 3 7C-4 16 -3 20 5 26Q10 31 5 38Q5 33 1 31C-11 25 -12 16 -7 8Q-2 0 -5 -13Z',
}

function temple(c: Brush, hair: CultivationFace['hair'], p: HairPaint, x: number, scaleX: number) {
  c.save(); c.translate(x, -3); c.scale(scaleX, 1)
  shape(c, templeLocks[hair], wash(c, 2, -12, -1, 33, p.mid + '00', p.dark, p.mid))
  shape(c, 'M-4 -9Q1 -3 0 5Q-1 11 -3 14Q0 4 -2 0Z', p.light + 'ac')
  c.restore()
}

function crown(c: Brush, hair: CultivationFace['hair'], p: HairPaint, turn: number, back: boolean) {
  c.save(); c.translate(-turn * 2, 0)
  const cap = c.createRadialGradient(-19, -30, 4, -12, -22, 70)
  cap.addColorStop(0, p.light); cap.addColorStop(.47, p.mid)
  cap.addColorStop(.82, p.dark); cap.addColorStop(1, p.line)
  const front = fringes[hair]
  const rear = 'M-50 17Q-59 -4 -51 -22C-42 -49 -25 -56 -4 -54C18 -61 44 -46 51 -25Q60 -4 49 20Q48 8 47 8Q46 24 37 30Q40 23 34 26Q21 42 8 42L11 37Q-2 45 -10 42Q-22 41 -33 31Q-32 36 -31 38Q-42 33 -46 19L-46 25Z'
  const rearThree = 'M-50 19Q-58 4 -53 -17C-48 -41 -27 -58 -4 -54C18 -61 42 -46 48 -29Q53 -19 51 -9Q51 -2 47 5Q47 -2 45 -4Q45 10 39 15L40 8Q37 24 31 29L32 22Q25 37 11 40L13 35Q0 44 -10 42Q-21 42 -31 32Q-30 36 -31 38Q-42 32 -46 20L-47 25Z'
  const d = back ? (turn ? rearThree : rear) : turn > .9 ? sideFringe : front
  // Keep an ink silhouette at map size, easing into a finer edge against skin.
  const ink = wash(c, 0, -39, 0, 23, p.line, p.line, p.dark)
  shape(c, d, cap, ink, back ? 1.8 : 1.45)
  c.save(); c.clip(paths.get(d)!)
  const layers = back ? rearLocks[hair] : turn > .9
    ? 'M16 -46C2 -40 -8 -27 -17 -14Q-26 -4 -38 1Q-22 -10 -17 -22Q-8 -38 9 -44Q-6 -40 -20 -24Q-8 -42 16 -46ZM33 -38Q45 -32 48 -18Q42 -29 33 -32Z'
    : fringeLocks[hair]
  shape(c, layers, wash(c, -5, -48, -5, 35, p.mid + '55', p.dark + 'be', p.line + 'a8'))
  // The sheen thins into the shadow instead of a flat white stripe across every lock.
  shape(c, hairHighlights[hair], wash(c, -36, -32, 29, -17, p.glint + '9c', p.light + 'bd', p.mid + '22'))
  shape(c, 'M-40 -30Q-33 -40 -22 -43Q-31 -38 -40 -30ZM-15 -45Q-11 -47 -7 -46L-13 -44Z', p.glint + 'ce')
  if (back) {
    shape(c, 'M-28 -37Q-39 -22 -39 -9Q-36 -23 -28 -31ZM21 -33Q32 -25 35 -16Q32 -22 29 -22Z', p.light + 'ad')
    if (hair === 'silver' || hair === 'wave') {
      shape(c, 'M-1 -49C-15 -42 -24 -28 -24 -11Q-21 -31 -9 -40C-12 -35 -13 -30 -13 -27Q-9 -39 -1 -49ZM3 -46C17 -37 25 -18 22 0Q28 -24 12 -40Z', p.light + 'bd')
    }
  } else if (turn > .9) {
    shape(c, 'M9 -46C-8 -31 -16 -8 -29 -1M16 -41Q8 -33 7 -22M-32 -27C-44 -13 -36 2 -42 14M26 -39Q40 -31 42 -18M-16 5Q-21 16 -27 18', undefined, p.dark, 1.2)
    shape(c, 'M-15 -28Q-21 -15 -29 -10Q-22 -17 -20 -22ZM36 -32Q42 -27 45 -21Q41 -25 39 -25Z', p.light + 'b8')
  } else {
    shape(c, fringeSilk[hair], wash(c, -4, -45, -14, 2, p.glint + 'a6', p.light + 'a0', p.mid + '38'))
  }
  c.restore(); c.restore()
}

function flower(c: Brush, x: number, y: number) {
  c.save(); c.translate(x, y)
  shape(c, 'M-1 2Q-6 4 -8 1Q-4 0 -1 2ZM1 -1Q2 -6 6 -7Q6 -3 1 -1Z', '#92aa9a', '#667f74', .55)
  const petal = wash(c, -3, -6, 1, .8, '#fff3dd', '#eed5bd', '#d69b8c')
  for (let i = 0; i < 5; i++) {
    c.rotate(Math.PI * .4)
    shape(c, 'M0 .1C-1.6 -.4 -4.1 -2.7 -3.2 -5.1Q-2.8 -6.2 -1.7 -5.7Q-.7 -7.4 .7 -6.2C2.9 -4.3 1.7 -1.7 0 .1Z', petal, '#ac8477', .42)
    shape(c, 'M-.1 -1.1Q-1.4 -2.5 -1.8 -4.1', undefined, '#ce9986', .35)
  }
  oval(c, 0, 0, 1.35, 1.35, '#b88b53'); oval(c, -.25, -.4, .63, .54, '#fff1c6'); c.restore()
}

export function drawIllustratedHead(c: Brush, face: CultivationFace, direction: AvatarDirection, hat: boolean, eyesClosed = false, pixelArt = false) {
  c.save(); c.translate(128, 82); c.lineCap = 'round'; c.lineJoin = 'round'
  const mirrored = direction === 'sw' || direction === 'w' || direction === 'nw'
  if (mirrored) c.scale(-1, 1)
  const profile = direction === 'e' || direction === 'w'
  const rear = direction === 'n' || direction === 'ne' || direction === 'nw'
  const turn = profile ? 1 : direction === 's' || direction === 'n' ? 0 : .58
  const p = hairPaint(face.hair, face.hairColor)
  sideLocks(c, face.hair, p, turn, hat)
  backCap(c, p, face.hair, rear)
  if (rear) {
    if (turn) {
      const skin = illustratedSkinTones[face.skin]
      shape(c, 'M24 -28Q42 -27 49 -10Q53 -2 50 10Q56 18 52 20L49 21Q50 29 43 33Q36 40 28 39L21 30Z', wash(c, 46, 0, 36, 34, skin.shadow, skin.base), skin.line, 1.45)
      shape(c, 'M46 7Q50 10 50 14Q51 8 46 5Z', '#403138')
      blush(c, 46, 21, 5, skin.blush)
    }
    crown(c, face.hair, p, turn, true)
  } else {
    if (!profile) ear(c, 42 + turn * 2, 16, -.8, illustratedSkinTones[face.skin])
    faceArt(c, face, turn, profile, mirrored ? 1 : -1, eyesClosed, p, pixelArt)
    if (!profile) ear(c, -40 + turn * 7, 16, .85, illustratedSkinTones[face.skin])
    crown(c, face.hair, p, turn, false)
    if (profile) ear(c, -8, 15, .74, illustratedSkinTones[face.skin])
    else temple(c, face.hair, p, 43 + turn, -.82 + turn * .45)
    temple(c, face.hair, p, profile ? -5 : -41 + turn * 6, 1)
  }
  if (face.hair === 'braid') {
    c.save(); c.translate(rear ? -turn * 23 : -40 - turn * 4, rear ? 35 : 24)
    c.rotate(rear ? .04 : -.12)
    braid(c, 0, 0, p); c.restore()
  }
  if (face.hair === 'twin') {
    for (const side of [-1, 1]) {
      // The far ribbon is already painted behind the head. It cannot cross the eye in profile.
      if (profile && side > 0) continue
      c.save(); c.translate(side * ((hat ? 44 : 49) - turn * 7) - turn * 8, (hat ? -10 : -17) + side * turn * 5); c.scale(side, 1)
      shape(c, 'M1 0C0 15 16 24 11 38Q18 36 18 28C17 19 7 11 6 0Z', '#d99389', '#9c6469', .85)
      shape(c, 'M6 2Q8 11 14 16Q17 19 16 23', undefined, '#f3cbb1', 1.1)
      shape(c, 'M3 0Q10 8 6 18Q4 24 9 30Q2 29 2 23Q-1 18 2 11Q3 7 0 3Z', '#9ec5b5', '#527a79', .85)
      oval(c, 2, 0, 3, 3, '#e4c182'); oval(c, 2, -.3, 1.8, 1.8, '#8bb7a8')
      c.restore()
    }
  }
  if (face.hair === 'knot') knot(c, p, -turn * 23 - 6, hat)
  if (!hat) {
    if (face.hair === 'wave') { flower(c, -37 - turn * 2, -17); flower(c, -43, -9) }
    if (face.hair === 'silver') {
      c.save(); c.translate(-37, -16)
      shape(c, 'M-4 -3Q3 -2 12 -7M-2 0Q4 0 12 -4', undefined, '#92785f', 1.7)
      shape(c, 'M-4 -4Q3 -3 12 -8M-2 -1Q4 -1 12 -5', undefined, '#e8c887', 1.35)
      oval(c, -4.5, -2, 2.4, 3.1, '#b1d8cf', -.55); c.restore()
    }
  }
  c.restore()
}
