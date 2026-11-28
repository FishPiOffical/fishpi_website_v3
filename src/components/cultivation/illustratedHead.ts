import type { CultivationFace } from '@/api/v3-cultivation'
import type { AvatarDirection } from './qAvatar'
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
function sideLocks(c: Brush, hair: CultivationFace['hair'], p: HairPaint, turn: number) {
  const sheen = wash(c, -33, -22, 26, 57, p.light, p.mid, p.dark)
  if (hair === 'twin') {
    for (const side of [-1, 1]) {
      c.save(); c.translate(side * (48 - turn * 6) - turn * 7, -24 + side * turn * 5); c.scale(side, 1)
      shape(c, 'M-10 -9C-11 -24 9 -29 17 -16C26 -15 26 2 16 6C25 9 22 23 12 29Q13 20 6 15C-2 10 -2 3 -10 -9Z', sheen, p.line, 1.9)
      shape(c, 'M-8 -11C-10 -23 8 -25 14 -15C5 -20 -3 -14 -5 -7Z', p.light)
      shape(c, 'M1 -16Q13 -15 17 -6M6 -18Q17 -16 18 -11', undefined, p.dark, 1.1)
      shape(c, 'M2 3Q9 1 12 4L10 9Q7 7 2 8Z', '#d3ae70', '#7d5a54', .85)
      shape(c, 'M8 8Q12 20 7 30Q12 27 13 21L14 31Q19 21 12 9Z', '#b26567', '#89565b', .8)
      oval(c, 11, 7, 2.5, 2.5, '#add4bb'); c.restore()
    }
  } else if (hair === 'pony') {
    c.save(); c.translate(-turn * 15 - 2, -5); c.scale(1.06, 1.3)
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
  oval: 'M-42 -10C-43 10 -41 28 -25 40C-15 47 -5 51 1 52C14 49 33 38 40 23C45 10 42 -2 39 -12Z',
  square: 'M-43 -10C-45 6 -42 26 -36 35Q-24 47 -10 49Q2 53 14 47C29 42 37 36 41 26Q45 9 40 -13Z',
  round: 'M-43 -11C-48 5 -48 21 -38 34C-30 46 -12 51 0 52C16 52 36 43 42 29Q50 10 41 -12Z',
  heart: 'M-44 -11C-49 7 -45 24 -33 33Q-14 43 -2 53Q3 55 9 49C27 37 42 30 43 13Q45 1 39 -13Z',
}
const profileJaws = {
  oval: 'M-33 -22Q-39 9 -22 30Q-8 42 11 49Q21 54 32 45Q39 39 38 34Q46 32 44 25Q53 24 49 20L43 15Q47 4 39 -13Z',
  square: 'M-34 -22Q-41 14 -24 32Q-10 43 9 48Q28 51 37 42Q40 37 39 33Q46 32 44 25Q53 24 49 20L43 15Q47 4 39 -13Z',
  round: 'M-34 -22Q-42 12 -25 33Q-11 50 15 52Q32 53 40 41Q45 35 43 28Q53 24 49 20L43 15Q47 4 39 -13Z',
  heart: 'M-34 -22Q-40 12 -24 30Q-9 38 12 51Q18 58 26 48Q39 41 39 33Q46 32 44 25Q53 24 49 20L43 15Q47 4 39 -13Z',
}
function ear(c: Brush, x: number, y: number, scaleX: number, p: SkinPaint) {
  c.save(); c.translate(x, y); c.scale(scaleX, 1)
  shape(c, 'M5 -6C-1 -15 -14 -11 -12 -1C-11 7 -3 12 4 9Q8 7 7 3Z', p.base, p.line, 1.35)
  shape(c, 'M-8 -4Q-4 -8 1 -2Q-6 -4 -4 2Q-1 4 1 3', undefined, p.line, 1.15); c.restore()
}
function blush(c: Brush, x: number, y: number, width: number, color: string) {
  c.save(); c.translate(x, y); c.scale(width, 4.5)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, color + '84'); g.addColorStop(.58, color + '53'); g.addColorStop(1, color + '00')
  oval(c, 0, 0, 1, 1, g); c.restore()
}

const eyeShapes = {
  calm: 'M-11 -3Q-3 -9 7 -4Q10 -3 11 -1Q9 5 2 6Q-6 7 -11 -3Z',
  keen: 'M-12 -6Q-4 -8 6 -3Q9 -2 11 0Q6 6 0 5Q-7 4 -12 -6Z',
  apricot: 'M-11 -2C-7 -10 2 -10 8 -5Q11 -2 11 0Q9 7 1 8Q-8 8 -11 -2Z',
  smile: 'M-11 -1Q-2 -9 8 -3Q10 -2 10 0Q5 4 0 4Q-7 4 -11 -1Z',
  peach: 'M-12 -7Q-7 -4 -2 -6Q6 -7 11 0Q6 6 0 6Q-7 6 -12 -7Z',
}
const lids = {
  calm: 'M-14 -7Q-10 -4 -8 -5Q1 -11 10 -3Q12 -1 12 1Q3 -7 -4 -4Q-10 0 -14 -7Z',
  keen: 'M-15 -9Q-11 -7 -8 -7Q2 -7 12 0Q1 -4 -4 -4Q-12 -4 -15 -9Z',
  apricot: 'M-14 -6Q-11 -4 -9 -6Q0 -14 9 -5Q12 -2 12 1Q5 -8 -1 -6Q-7 -6 -10 -1Q-12 -2 -14 -6Z',
  smile: 'M-14 -3Q-11 -2 -8 -4Q1 -11 9 -3L11 0Q4 -5 -2 -3Q-8 -2 -10 1Q-13 0 -14 -3Z',
  peach: 'M-16 -9Q-11 -7 -7 -7Q6 -11 12 1Q5 -6 -1 -4Q-10 -1 -16 -9Z',
}
function eye(c: Brush, face: CultivationFace, x: number, y: number, sx: number, sy: number, gaze: number, lightSide: number, closed = false) {
  const variant = face.eyes
  c.save(); c.translate(x, y); c.scale(sx, sy)
  if (closed) {
    shape(c, 'M-13 -1Q-10 1 -8 1C-2 4 6 4 11 0C9 5 2 7 -6 5Q-11 4 -13 -1Z', '#533d40')
    shape(c, 'M-10 0Q-4 -3 3 -2', undefined, illustratedSkinTones[face.skin].line, .8)
    c.restore(); return
  }
  if (variant === 'smile') {
    shape(c, 'M-13 0Q-11 1 -9 -2C-3 -8 5 -8 11 0Q12 1 10 1Q1 -4 -7 1Q-11 5 -13 0Z', '#533d40')
    shape(c, 'M-9 3Q-4 5 -1.5 3.5', undefined, '#bc8179', 1.02)
    c.restore(); return
  }
  shape(c, eyeShapes[variant], '#fff9e9', '#956f68', .96)
  c.save(); c.clip(paths.get(eyeShapes[variant])!)
  const palette = irisPaint(variant, face.irisColor)
  c.translate(gaze, 0)
  oval(c, 0, .4, 6.9, 8.3, wash(c, 0, -6, 0, 7, ...palette))
  oval(c, 0, -.55, 3.2, 4.7, '#342d34')
  shape(c, 'M-4.1 3.8Q-.6 7.4 4.8 3.2Q3 6.9 -.4 6.8Q-2.5 6.5 -4.1 3.8Z', palette[2])
  oval(c, lightSide * 2.45, -3.05, 2.05, 1.95, '#fffdf2', -.35 * lightSide)
  oval(c, -lightSide * 3, 2.9, .92, .86, '#fff6da')
  c.restore()
  shape(c, lids[variant], '#403138')
  shape(c, 'M-10 -4Q-13 -5 -13 -7.1', undefined, '#64454a', 1.2)
  shape(c, 'M-7.3 5.1Q-4.3 7.1 -.8 7', undefined, '#c18c80', .85)
  c.restore()
}
const brows = {
  calm: 'M-10 0Q-2 -4 8 -1Q9 0 8 1Q1 -1 -7 1Z',
  keen: 'M-11 -4Q-3 -5 9 1Q9 3 6 3Q-2 -1 -10 -1Z',
  apricot: 'M-10 1Q-6 -6 3 -5Q7 -4 8 -2Q-2 -5 -8 1Z',
  smile: 'M-9 0Q-2 -7 7 -3Q10 -1 9 0Q1 -4 -7 1Z',
  peach: 'M-11 -1Q-6 -1 -1 -4Q5 -7 9 -3Q4 -4 0 -1Q-6 2 -11 -1Z',
}
function brow(c: Brush, face: CultivationFace, x: number, y: number, sx: number, p: HairPaint) {
  c.save(); c.translate(x, y); c.scale(sx, 1); shape(c, brows[face.eyes], p.line); c.restore()
}
function faceArt(c: Brush, face: CultivationFace, turn: number, profile: boolean, lightSide: number, eyesClosed: boolean) {
  const skin = illustratedSkinTones[face.skin]
  c.save(); c.translate(turn * 4, 0)
  const jaw = profile ? profileJaws[face.shape] : jaws[face.shape]
  c.save()
  // The tip of the chin follows the lips into the turn; the forehead stays under the same fringe.
  if (!profile) c.transform(1, 0, turn * .26, 1, 0, 0)
  shape(c, jaw, wash(c, -19, -8, 17, 54, skin.shadow, skin.light, skin.base), skin.line, 1.65)
  c.restore()
  const eyebrow = hairPaint(face.hair)
  const smiling = face.eyes === 'smile' && !eyesClosed
  if (profile) {
    blush(c, 19, 25, 11, skin.blush)
    eye(c, face, 28, 12, .71, 1.01, 1.8, lightSide, eyesClosed)
    brow(c, face, 28, .5, .71, eyebrow)
    shape(c, 'M45 25Q43 26 42 25.4', undefined, skin.line, .95)
    shape(c, smiling ? 'M31 31.3Q36 33 41.4 30.4Q39 36 36 36Q33 35 31 31.3Z' : 'M32 31.8Q36 33.5 41 30.8',
      smiling ? '#b67770' : undefined, '#945f5a', 1.35)
    shape(c, 'M35.4 35.8Q37 36.4 38.8 35.2', undefined, skin.light, 1)
  } else {
    const near = -16.8 + turn * 14, far = 16.8 + turn * 17
    const farWidth = 1 - turn * .56
    const gaze = turn * 2.8
    const eyeY = 13.6
    blush(c, near - 6, 26, 11.5, skin.blush); blush(c, far + 4, 25 - turn * 1.8, 11 - turn * 5, skin.blush)
    eye(c, face, near, eyeY, 1.07, 1.1, gaze, lightSide, eyesClosed)
    eye(c, face, far, eyeY - turn * 2.8, -1.07 * farWidth, 1.1 - turn * .24, -gaze, -lightSide, eyesClosed)
    brow(c, face, near, .7, .98, eyebrow); brow(c, face, far, .7 - turn * 1.8, -farWidth, eyebrow)
    c.save(); c.translate(turn * 26, 0)
    shape(c, 'M-.4 23Q-1.4 25 1.8 24.8', undefined, skin.line, 1.12)
    oval(c, -1.1, 22.3, 1.25, .75, skin.light)
    c.restore()
    // The nose projects past the curved cheek; the mouth sits back above the chin.
    c.save(); c.translate(turn * 16.3, 0); c.scale(1 - turn * .16, 1)
    shape(c, smiling ? 'M-6.8 32.6Q-.2 34.9 6.9 32.2Q5.4 39.2 .5 39.2Q-4.5 39.2 -6.8 32.6Z' : 'M-5.9 33.4Q-1.1 36 5.9 32.9',
      smiling ? '#b67770' : undefined, '#945f5a', 1.35)
    shape(c, 'M-1.9 37Q.6 38.1 3.5 36.6', undefined, skin.light, 1.05)
    c.restore()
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
  const tip = hair === 'short'
    ? 'M-48 -6C-59 6 -46 23 -48 32L-41 28Q-42 38 -30 44L-31 37Q-22 47 -14 47L-14 43Q-5 53 2 49Q14 47 20 40L19 46Q29 43 36 34L36 39Q50 33 48 23Q56 20 52 4Q58 -10 44 -23Z'
    : 'M-48 -9C-56 1 -51 22 -43 28Q-44 36 -38 41Q-35 34 -32 35Q-24 45 -12 47Q-13 42 -11 40Q-1 50 10 47Q9 43 11 40Q25 46 34 37Q32 35 35 30Q39 34 41 37Q49 28 48 21Q55 13 52 -4Q50 -20 39 -24Z'
  shape(c, tip, wash(c, -42, -9, 30, 49, p.mid, p.dark, p.line), p.line, 1.85)
  if (rear) {
    shape(c, 'M-43 -13Q-50 2 -40 21Q-34 33 -35 37Q-37 30 -41 27Q-53 11 -46 -9ZM-12 12Q-16 30 -6 41Q-9 35 -7 28Z', p.mid)
    shape(c, 'M-40 6Q-40 18 -32 25M33 13Q31 27 23 33M-27 28Q-21 35 -17 37', undefined, p.light, 1.1)
  }
}

const hairHighlights = {
  knot: 'M-44 -22C-34 -48 -10 -52 -1 -46C-12 -47 -31 -38 -39 -25L-36 -33Q-41 -28 -44 -22ZM6 -45Q32 -44 41 -21Q28 -37 12 -39Q20 -35 21 -30Q16 -39 6 -45Z',
  short: 'M-47 -22Q-36 -46 -14 -46L-20 -41Q-31 -38 -38 -29L-36 -36ZM-8 -43Q4 -51 14 -46L8 -42L9 -38Q1 -41 -7 -35ZM19 -42Q38 -39 44 -22Q34 -32 26 -32L27 -35Z',
  silver: 'M-47 -18C-41 -42 -20 -52 -3 -47C-20 -47 -29 -38 -37 -26Q-34 -35 -29 -38Q-41 -30 -47 -18ZM2 -46C20 -52 42 -32 43 -22Q30 -38 13 -40Q23 -35 25 -28Q17 -40 2 -46Z',
  twin: 'M-43 -24Q-31 -47 -9 -46Q-24 -42 -34 -28Q-33 -33 -31 -36Q-40 -28 -43 -24ZM-2 -45Q9 -48 19 -43Q9 -42 7 -37Q5 -42 -2 -45ZM25 -41Q35 -38 41 -25L34 -31L35 -28Z',
  braid: 'M-43 -24C-33 -47 -6 -50 6 -44Q-16 -44 -33 -27Q-30 -34 -27 -36ZM13 -44Q37 -41 43 -21Q28 -38 14 -38L20 -36Z',
  pony: 'M-41 -29Q-28 -49 -7 -47Q-19 -42 -24 -36Q-24 -39 -21 -41Q-34 -36 -41 -29ZM-1 -45Q15 -50 28 -39Q14 -44 8 -38Q5 -43 -1 -45ZM30 -38Q40 -33 44 -21L38 -29Z',
  wave: 'M-45 -23C-40 -37 -26 -48 -14 -46Q-27 -41 -30 -32Q-30 -36 -28 -38Q-39 -31 -45 -23ZM-5 -44Q5 -51 20 -45Q9 -46 7 -40L6 -42L3 -40ZM24 -41Q41 -35 44 -22Q37 -31 28 -33L30 -34Z',
}
function crown(c: Brush, hair: CultivationFace['hair'], p: HairPaint, turn: number, back: boolean) {
  c.save(); c.translate(-turn * 2, 0)
  const cap = wash(c, -21, -54, 17, 20, p.light, p.mid, p.dark)
  const front = fringes[hair]
  const rear = 'M-50 17Q-59 -4 -51 -22C-42 -49 -25 -56 -4 -54C18 -61 44 -46 51 -25Q60 -4 49 20Q48 8 47 8Q46 24 37 30Q40 23 34 26Q21 42 8 42L11 37Q-2 45 -10 42Q-22 41 -33 31Q-32 36 -31 38Q-42 33 -46 19L-46 25Z'
  const side = 'M-48 26C-56 14 -56 -2 -52 -19C-46 -44 -27 -55 -6 -54C19 -63 43 -49 49 -33Q58 -22 54 -11Q51 -4 47 -2Q48 -9 42 -14Q40 -8 38 -6Q39 -15 33 -23Q36 -9 27 -4Q27 -10 22 -13Q19 -3 11 1Q13 -4 12 -7Q7 -2 3 6Q-4 20 -12 26Q-11 20 -12 16Q-15 26 -24 31L-23 25Q-28 34 -36 38Q-35 34 -37 29Q-43 32 -46 30L-44 23Z'
  const rearThree = 'M-50 19Q-58 4 -53 -17C-48 -41 -27 -58 -4 -54C18 -61 42 -46 48 -29Q53 -19 51 -9Q51 -2 47 5Q47 -2 45 -4Q45 10 39 15L40 8Q37 24 31 29L32 22Q25 37 11 40L13 35Q0 44 -10 42Q-21 42 -31 32Q-30 36 -31 38Q-42 32 -46 20L-47 25Z'
  const d = back ? (turn ? rearThree : rear) : turn > .9 ? side : front
  shape(c, d, cap, p.line, 2.15)
  c.save(); c.clip(paths.get(d)!)
  // A single broken shine follows the part instead of striping the whole head.
  shape(c, hairHighlights[hair], p.light)
  shape(c, 'M-40 -31Q-31 -43 -20 -45M15 -45Q23 -45 30 -41', undefined, p.glint, 1.15)
  if (back) {
    shape(c, 'M-3 -50C-22 -38 -36 -15 -34 8C-33 19 -29 23 -29 29M-7 -44Q-26 -24 -25 -4M6 -48C22 -39 37 -17 38 2M12 -37Q29 -18 27 7M-8 19Q-5 29 1 34',
      undefined, p.dark, 1.35)
    shape(c, 'M-27 -32Q-40 -14 -38 1M21 -33Q34 -19 34 -12M-18 4Q-17 17 -13 23', undefined, p.light, 1.35)
  } else if (turn > .9) {
    shape(c, 'M9 -46C-8 -31 -16 -8 -29 -1M16 -41Q8 -33 7 -22M-32 -27C-44 -13 -36 2 -42 14M26 -39Q40 -31 42 -18M-16 5Q-21 16 -27 18', undefined, p.dark, 1.2)
    shape(c, 'M-17 -27Q-20 -14 -27 -9M34 -34Q42 -27 45 -21', undefined, p.light, 1.5)
  } else {
    shape(c, 'M4 -46C-11 -40 -19 -24 -31 -18M-12 -43Q-28 -35 -33 -24M12 -45Q29 -37 32 -21M-39 -14Q-44 -8 -44 -1', undefined, p.dark, 1.25)
    shape(c, 'M-9 -34C-17 -26 -22 -17 -30 -13M17 -37Q23 -32 27 -24', undefined, p.light, 1.6)
  }
  c.restore(); c.restore()
}

function flower(c: Brush, x: number, y: number) {
  c.save(); c.translate(x, y)
  for (let i = 0; i < 5; i++) {
    c.rotate(Math.PI * .4); shape(c, 'M0 0Q-4 -1 -4 -4Q-4 -7 -1 -7Q3 -6 0 0Z', '#edd4bd', '#9a7068', .65)
  }
  oval(c, 0, 0, 1.8, 1.8, '#d6aa5e'); c.restore()
}

export function drawIllustratedHead(c: Brush, face: CultivationFace, direction: AvatarDirection, hat: boolean, eyesClosed = false) {
  c.save(); c.translate(128, 82); c.lineCap = 'round'; c.lineJoin = 'round'
  const mirrored = direction === 'sw' || direction === 'w' || direction === 'nw'
  if (mirrored) c.scale(-1, 1)
  const profile = direction === 'e' || direction === 'w'
  const rear = direction === 'n' || direction === 'ne' || direction === 'nw'
  const turn = profile ? 1 : direction === 's' || direction === 'n' ? 0 : .58
  const p = hairPaint(face.hair, face.hairColor)
  sideLocks(c, face.hair, p, turn)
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
    faceArt(c, face, turn, profile, mirrored ? 1 : -1, eyesClosed)
    if (!profile) ear(c, -40 + turn * 7, 16, .85, illustratedSkinTones[face.skin])
    crown(c, face.hair, p, turn, false)
    if (profile) ear(c, -8, 15, .74, illustratedSkinTones[face.skin])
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
      c.save(); c.translate(side * (49 - turn * 7) - turn * 8, -17 + side * turn * 5); c.scale(side, 1)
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
