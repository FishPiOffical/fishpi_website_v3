import type { CultivationPaperDoll } from '@/api/v3-cultivation'
import type { AvatarDirection } from './paperDoll'
import { illustratedSkinTones } from './illustratedHead'

type Brush = string | CanvasGradient
type Canvas = CanvasRenderingContext2D
const ink = '#354b4a'
const gold = '#dcbf7d'
const paleGold = '#ffecb3'
const facing = { s: 0, se: 1, e: 2, ne: 3, n: 4, nw: -3, w: -2, sw: -1 }
type Skin = (typeof illustratedSkinTones)[keyof typeof illustratedSkinTones]
const paths = new Map<string, Path2D>()

// Only the fixed drawing paths are shared. Poses, palette and transforms belong to each drawing.
function path(d: string) {
  let p = paths.get(d)
  if (!p) {
    p = new Path2D(d)
    paths.set(d, p)
  }
  return p
}
function shape(c: Canvas, d: string, fill: Brush, edge?: string, weight = 1.25) {
  const p = path(d)
  c.fillStyle = fill
  c.fill(p)
  if (edge) {
    c.lineWidth = weight; c.strokeStyle = edge; c.stroke(p)
  }
}
function stroke(c: Canvas, d: string, color: string, width = 1) {
  c.lineWidth = width; c.strokeStyle = color; c.stroke(path(d))
}
function oval(c: Canvas, x: number, y: number, rx: number, ry: number, fill: Brush) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill()
}
function wash(c: Canvas, x: number, y: number, x2: number, y2: number, ...colors: string[]) {
  const paint = c.createLinearGradient(x, y, x2, y2)
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color))
  return paint
}
function mix(hex: string, target: string, amount: number) {
  const rgb = [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount)
    + parseInt(target.slice(i, i + 2), 16) * amount))
  return 'rgb(' + rgb.join(',') + ')'
}
function silk(dye: string | undefined, robe: boolean) {
  const base = dye && /^#[0-9a-f]{6}$/i.test(dye) ? dye : (robe ? '#418e89' : '#73828d')
  return {
    light: mix(base, '#fff4cf', .68), soft: mix(base, '#d7eece', .29), base,
    shade: mix(base, '#233845', .40), dark: mix(base, '#182832', .62),
  }
}
type Silk = ReturnType<typeof silk>

function cloud(c: Canvas, x: number, y: number, scale: number, pigment: string) {
  c.save(); c.translate(x, y); c.scale(scale, scale)
  stroke(c, 'M-13 3 Q-10 1 -6 2 C-10 -4 -1 -8 1 -2 C4 -6 9 -4 8 0 Q12 0 15 -3 M-4 4 Q1 2 5 4 Q9 6 13 3', pigment, 1.1)
  c.restore()
}

function boot(c: Canvas, rear: boolean, profile: number, direction: number, color: Silk) {
  // Ankles disappear under the robes. The sole turns away from the camera on rear views.
  shape(c, 'M-6 -27 Q1 -30 7 -25 L5 -13 Q7 -11 6 -4 L-6 -3 Q-8 -11 -6 -17 Z',
    wash(c, -7,-18,7,-14,color.shade,color.soft,color.shade), ink)
  c.save(); c.scale(direction < 0 ? -1 : 1, 1)
  const side = profile > .9
  shape(c, side ? 'M-6 -14 Q0 -12 5 -14 Q5 -9 7 -7 Q11 -5 15 -5 Q19 -8 17 -3 Q16 1 9 1 L-6 1 Q-9 0 -8 -3 Z'
    : 'M-6 -14 Q0 -12 6 -14 L7 -6 Q11 -4 9 -1 Q8 2 -7 1 Q-11 0 -10 -4 Q-10 -7 -7 -8 Z',
    wash(c,-6,-16,5,0,'#63767a','#3e5157','#273b43'), '#304249', 1.4)
  stroke(c,'M-6 -12 Q1 -10 6 -12 M-5 -4 Q-2 -5 0 -9 Q1 -5 5 -5', '#c7baa0', .95)
  stroke(c, side ? 'M-6 -1 L7 -1 Q13 0 16 -4' : rear ? 'M-8 -1 Q-1 1 8 -1' : 'M-9 -2 Q-4 0 2 -1 Q6 -1 8 -3', '#e0cfab', 1.1)
  c.restore()
}

function trainingTrouser(c: Canvas, hipX: number, hipY: number, ankleX: number, ankleY: number, near: boolean) {
  // Keep the waistband attached while each gathered hem travels with its own boot.
  const dx = ankleX - hipX, dy = ankleY - hipY
  c.save(); c.translate(hipX, hipY); c.rotate(-Math.atan2(dx, dy)); c.scale(near ? 1 : .91, Math.hypot(dx, dy) / 48)
  shape(c,'M-9 -3 C-15 8 -16 19 -12 29 Q-9 36 -7 43 Q-8 48 -4 49 Q2 51 6 47 L6 40 C8 32 13 24 12 11 Q12 2 8 -3 Z',
    wash(c,-14,6,11,38,near ? '#a8b2a8' : '#8a978d','#73827d','#495e61'),ink,1.2)
  shape(c,'M-10 8 C-14 21 -11 27 -7 33 Q-6 25 -7 21 Z','#bcc3b2')
  stroke(c,'M7 15 Q8 25 3 34 M-6 41 Q0 44 6 40 M-5 45 Q0 47 4 44','#536a68',1.05)
  c.restore()
}

// Loose trousers tuck into crossed rush bindings; each leg follows its own step.
function fisherLeg(c: Canvas, cloth: Silk, profile: number, direction: number) {
  c.save(); c.scale(direction < 0 ? -1 : 1, 1)
  shape(c,'M-10 -53 Q-3 -56 9 -52 Q13 -44 11 -34 Q11 -28 6 -24 Q0 -21 -6 -25 Q-13 -28 -13 -36 Z',
    wash(c,-12,-46,11,-30,cloth.soft,cloth.base,cloth.dark), ink,1.3)
  stroke(c,'M-7 -47 Q-9 -36 -5 -32 M6 -44 Q5 -35 2 -30',cloth.shade,1.1)
  shape(c,'M-7 -27 Q0 -24 7 -27 L5 -8 L-5 -7 Z',
    wash(c,-6,-18,6,-16,'#866c50','#d2b980','#987b55'),'#675841',1.1)
  stroke(c,'M-5 -24 L5 -18 L-5 -14 L4 -10 M6 -24 L-5 -19 L4 -15','#f1d8a2',1.35)
  const toe = profile > .8 ? 'Q8 -6 14 -5 Q19 -3 16 0 Q8 3 -6 1' : 'Q8 -7 10 -3 Q12 2 4 2 Q-4 3 -8 0'
  shape(c,'M-6 -11 Q0 -8 6 -12 L6 -7 ' + toe + ' Q-10 -4 -6 -11 Z',
    wash(c,-7,-10,9,1,'#a78c62','#7a6448','#675744'),'#514a3b',1.4)
  stroke(c,'M-5 -8 Q0 -6 5 -8 M-4 -5 Q0 -7 4 -3','#dcc28c',1.3)
  c.restore()
}

// The same embroidered sprig is woven into the mantle, the split riding skirt and the boot tops.
function bambooSprig(c: Canvas, x: number, y: number, scale: number, angle: number) {
  c.save(); c.translate(x,y); c.rotate(angle); c.scale(scale,scale)
  stroke(c,'M0 6 Q2 -3 1 -13 M1 -2 L7 -7 M1 -6 L-3 -10',gold,1.15)
  shape(c,'M2 -8 Q-3 -12 -3 -17 Q2 -15 2 -8 Z M4 -4 Q6 -10 12 -11 Q10 -6 4 -4 Z M0 1 Q-6 -1 -7 -7 Q-2 -5 0 1 Z',paleGold)
  c.restore()
}

function bambooBoot(c: Canvas, color: Silk, rear: boolean, profile: number, direction: number) {
  shape(c,'M-8 -46 Q0 -49 9 -43 L6 -25 L-7 -24 Z', color.dark, ink)
  boot(c,rear,profile,direction,color)
  shape(c,'M-8 -34 L0 -31 L7 -35 L6 -15 Q0 -11 -6 -15 Z',
    wash(c,-8,-29,6,-15,'#283d39','#506257','#2b3c39'),ink,1.1)
  stroke(c,'M-7 -32 L0 -29 L7 -33 M-6 -16 Q0 -14 5 -17',gold,1.15)
}

function bambooCoat(c: Canvas, color: Silk, rear: boolean, turn: number, swing: number, seated = false) {
  if (!seated) {
    c.save(); c.rotate(swing*.029)
    shape(c,'M-17 28 Q-23 54 -26 66 Q-16 72 -4 68 L0 53 L5 68 Q19 72 26 65 L18 28 Z',
      wash(c,-22,40,22,66,'#ded9b9','#fff0d0','#a8b7a3'),ink,1.3)
    for (const side of [-1,1]) {
      c.save(); c.scale(side,1)
      shape(c,'M5 30 L19 28 Q20 47 27 64 L32 74 L20 72 L14 79 Q13 62 9 52 Z',
        wash(c,5,38,26,73,color.dark,color.base,color.shade),ink,1.25)
      stroke(c,'M8 34 Q17 62 16 73 L20 69 L28 71',gold,1)
      bambooSprig(c,20,64,.48,-.40)
      c.restore()
    }
    c.restore()
  }
  jacket(c,silk('#dbd8b7',true),rear,turn,true)
  belt(c,color,rear,turn,swing)
}

function bambooMantle(c: Canvas, cloth: Silk, rear: boolean, turn: number, swing: number) {
  c.save(); c.translate(-turn*4,0); c.scale(1-Math.abs(turn)*.18,1); c.rotate(swing*.025)
  if (rear) {
    shape(c,'M-10 -9 C-27 -9 -30 4 -33 13 Q-36 26 -44 39 Q-32 36 -28 31 C-24 42 -13 51 -8 52 Q-6 49 -6 44 Q-2 51 6 58 C18 50 23 37 28 29 Q34 34 41 33 C33 22 34 7 27 0 Q20 -8 10 -10 Z',
      wash(c,-26,-2,18,41,cloth.soft,cloth.base,cloth.dark),ink,1.45)
    shape(c,'M-18 -1 C-17 18 -23 25 -28 31 Q-25 41 -9 50 Q-14 35 -12 24 Q-10 9 -14 1 Z',cloth.shade)
    stroke(c,'M-39 35 Q-31 32 -27 27 Q-22 40 -10 47 M-4 42 Q0 49 6 53 Q20 43 27 25 L36 30',gold,1.35)
    bambooSprig(c,6,36,1.24,.39)
  } else {
    // A travelling cloak fastens at one clavicle; its overlapping front leaves the sword arm free.
    shape(c,'M-7 -9 Q-23 -10 -31 4 C-34 13 -33 23 -42 32 Q-32 32 -25 26 Q-24 32 -26 37 C-13 33 -8 20 2 11 L7 0 Z',
      wash(c,-30,-7,-12,34,cloth.light,cloth.base,cloth.shade),ink,1.35)
    shape(c,'M3 -10 Q18 -11 28 -3 C33 3 32 16 35 27 Q38 37 44 41 Q34 42 27 33 Q26 45 13 53 C17 35 8 32 7 19 Q4 11 -2 7 L-8 5 Z',
      wash(c,0,-3,32,42,cloth.soft,cloth.base,cloth.dark),ink,1.45)
    stroke(c,'M-37 29 Q-28 27 -22 19 M-22 31 Q-14 28 -9 17 M10 12 C9 25 20 34 16 46 Q26 35 25 25 Q32 34 38 38',gold,1.3)
    bambooSprig(c,22,25,.85,-.24)
    stroke(c,'M-11 1 Q-5 9 5 5',gold,1.75)
    oval(c,-7,6,3.3,2.7,paleGold); oval(c,-7,6,1.8,1.45,'#608977')
  }
  c.restore()
}

function fisherTunic(c: Canvas, cloth: Silk, rear: boolean, turn: number, swing: number) {
  c.save(); c.rotate(swing*.017)
  shape(c,'M-10 -9 Q-22 -7 -25 4 Q-25 15 -19 29 Q-16 37 -22 49 L-28 61 Q-20 68 -6 67 L0 61 L4 68 Q18 68 27 60 Q22 53 20 45 Q16 36 20 25 Q25 12 24 2 Q20 -6 10 -9 Z',
    wash(c,-24,4,24,50,cloth.soft,cloth.base,cloth.shade),ink,1.55)
  shape(c,'M-13 36 Q-10 50 -20 61 Q-14 62 -9 59 Q-3 49 -5 37 Z',cloth.shade)
  stroke(c,'M-25 59 Q-17 66 -7 63 M5 64 Q16 64 24 58',cloth.light,1.5)
  if (!rear) {
    c.save(); c.translate(turn*6,0)
    shape(c,'M-10 -9 L-4 -10 Q1 2 9 8 L7 14 Q-4 9 -15 -4 Z',cloth.dark,ink,1)
    shape(c,'M8 -11 L15 -6 Q10 8 -15 29 L-19 23 Q0 7 8 -11 Z',cloth.soft,cloth.dark,1.2)
    stroke(c,'M12 -5 Q3 12 -16 25',cloth.light,1.4)
    shape(c,'M-15 39 L-8 37 Q-2 44 3 58 L0 63 Q-9 57 -19 57 Q-14 49 -15 39 Z',cloth.base,cloth.shade,1.1)
    c.restore()
  }
  // A knotted hemp sash with a loop and two frayed ends, instead of the court robe's jade clasp.
  shape(c,'M-18 29 Q-2 33 19 28 L18 35 Q1 40 -18 36 Z',
    wash(c,0,29,1,38,'#ead09a','#b18655','#907048'),'#725a40',1.1)
  stroke(c,'M-16 33 Q0 37 17 31','#e6c991',1.1)
  if (!rear) {
    c.save(); c.translate(-5+turn*8,35); c.rotate(-swing*.05)
    stroke(c,'M0 0 C-15 -7 -13 6 -3 3 Q5 -3 10 -1 M0 1 Q-1 9 -8 17 L-12 21 M1 2 Q5 11 3 18 L6 25','#775e42',3.1)
    stroke(c,'M0 0 C-14 -6 -12 5 -3 2 M0 1 Q-1 9 -8 17 M1 2 Q5 12 3 18','#edd098',1.3)
    c.restore()
  }
  c.restore()
}

// The rain cape is tied at the neck and opens over the jacket. Its longer back is visible in profile.
function rushCape(c: Canvas, rear: boolean, turn: number, swing: number) {
  const profile = Math.abs(turn)
  c.save(); c.rotate(swing*.022); c.translate(-turn*5,0); c.scale(1-profile*.15,1)
  const hem = rear
    ? 'M-8 -7 Q-30 -8 -38 10 Q-39 25 -45 40 L-40 36 L-42 50 L-37 47 L-36 60 L-30 55 L-32 66 L-26 62 L-22 71 L-17 64 L-13 72 L-8 68 L-3 77 L2 69 L6 74 L10 66 L14 72 L18 64 L23 66 L25 59 L31 63 L31 54 L37 58 L36 47 L42 50 L39 41 L45 44 Q42 33 39 21 Q37 0 23 -5 Q12 -10 6 -6 Z'
    : 'M-8 -7 Q-28 -8 -36 8 Q-38 20 -44 35 L-39 32 L-42 45 L-36 41 L-37 54 L-31 49 L-33 60 L-26 53 L-25 60 Q-16 46 -17 33 Q-16 17 -4 5 L2 4 Q15 15 17 31 Q18 46 23 53 L25 48 L31 57 L30 49 L37 53 L34 43 L42 47 L38 35 L44 38 Q39 25 36 10 Q31 -3 13 -7 Z'
  shape(c,hem,wash(c,-33,2,34,50,'#d8bd82','#b59660','#937340','#b3925e'),'#765c3c',1.45)
  c.save(); c.clip(path(hem))
  // Each bundle bends under its own weight. Vary their widths and endings like actual bundled rush.
  const stalks = [-44,-35,-28,-18,-11,-2,8,16,29,35,43]
  for (const [i, tip] of stalks.entries()) {
    const root = tip*.24, mid = tip*.78, end = tip + swing*1.8
    const length = 76 - Math.abs(tip)*.41 - (i%3)*3
    c.beginPath(); c.moveTo(root-2,-6)
    c.quadraticCurveTo(mid-4,16,end-3,length-9); c.lineTo(end,length)
    c.quadraticCurveTo(mid+2,20,root+1,-6); c.closePath()
    c.fillStyle = i%2 ? '#9b7a4a' : '#c6a36a'; c.fill()
    c.beginPath(); c.moveTo(mid*.45,7); c.quadraticCurveTo(mid,23,end-1,length-5)
    c.lineWidth = i%3 === 0 ? 1.5 : .85; c.strokeStyle = '#ecd09b'; c.stroke()
  }
  c.restore()
  const shoulder = rear
    ? 'M-10 -9 Q-26 -8 -34 4 L-43 24 L-35 20 L-35 26 L-29 22 L-29 29 L-22 26 L-21 32 L-14 28 L-11 35 L-6 31 L0 36 L4 31 L9 35 L14 29 L19 32 L22 26 L29 29 L29 22 L35 26 L34 20 L42 24 Q37 4 23 -5 L11 -9 Q0 -2 -10 -9 Z'
    : 'M-10 -9 Q-27 -7 -34 4 L-43 24 L-36 21 L-36 26 L-29 21 L-28 25 L-21 17 L-19 20 Q-10 8 -4 4 L1 2 Q11 8 18 18 L20 15 L27 24 L28 19 L35 25 L34 20 L42 24 Q37 2 23 -6 L11 -9 Q0 -3 -10 -9 Z'
  shape(c,shoulder,wash(c,-25,-6,17,29,'#f1d59d','#dfbe84','#b28e56'),'#8e704a',1.25)
  c.save(); c.clip(path(shoulder))
  for (let i=-6;i<=6;i++) {
    c.beginPath(); c.moveTo(i*1.5,-8); c.quadraticCurveTo(i*4.8,6,i*7.5,34)
    c.lineWidth=1.2; c.strokeStyle=i%2?'#ad8954':'#f6deb1'; c.stroke()
  }
  c.restore()
  stroke(c,rear?'M-15 -5 Q0 4 15 -5':'M-14 -5 Q-5 -1 -2 3 Q4 1 12 -5','#9a744e',3)
  stroke(c,rear?'M-15 -6 Q0 2 15 -6':'M-14 -6 Q-5 -2 -2 2 Q4 0 12 -6','#edd5a2',1.25)
  c.restore()
}

function skirt(c: Canvas, color: Silk, rear: boolean, robe: boolean, swing: number) {
  c.save(); c.translate(0, 37); c.rotate(swing * .024)
  if (!robe) {
    shape(c,'M-20 -6 Q-3 -1 19 -6 C19 1 19 8 25 14 Q21 19 14 20 L9 17 Q4 21 -2 24 Q-14 23 -25 17 Q-21 8 -20 -6 Z',
      wash(c,-22,0,14,20,'#fff3d4','#d9d7c2','#afbdac'), '#697a71')
    stroke(c, rear ? 'M-22 15 Q-9 21 -2 20 Q7 18 11 14 M15 16 L21 14' : 'M13 -2 Q10 13 -3 20 Q-14 20 -22 15 M14 17 L21 14',
      '#a69067',1.2)
  } else {
    shape(c,'M-18 -6 C-20 7 -27 32 -37 47 Q-28 53 -18 51 Q-8 58 -1 53 Q9 60 20 52 Q29 53 34 46 Q24 14 18 -5 Z',
      wash(c,-30,8,26,47,color.shade,color.dark,color.shade), ink, 1.4)
    shape(c,'M-13 -1 Q-8 3 6 1 Q4 23 13 50 Q6 55 -1 53 Q-9 56 -18 52 Q-9 26 -13 -1 Z',
      wash(c,-10,5,7,43,'#dad5b1','#faf3d9','#bdcbb8'), '#7d9488', .85)
    stroke(c,'M-5 9 Q-2 28 -9 47 M1 18 Q0 34 5 47', '#b1b8a2', .9)
    // Overlapping gores and their turned lining read as draped cloth, also in a small map marker.
    shape(c,'M-19 -5 Q-7 -1 1 -3 C4 13 -3 29 -13 48 Q-24 54 -39 45 C-29 35 -26 18 -25 11 Z',
      wash(c,-32,8,-5,41,color.light,color.base,color.shade), ink,1.2)
    shape(c,'M2 -6 Q15 -5 20 -3 C21 11 25 34 39 43 Q30 52 16 50 L7 54 C9 33 2 22 -5 13 Q-8 2 2 -6 Z',
      wash(c,2,7,31,45,color.shade,color.base,color.soft), ink,1.25)
    shape(c,'M-17 3 Q-19 24 -31 42 C-21 37 -16 24 -15 17 Z', color.soft)
    shape(c,'M10 5 C10 21 16 38 25 46 Q18 47 16 40 Q12 22 7 17 Z', color.shade)
    stroke(c,'M-36 44 Q-26 50 -14 45 M9 49 Q10 34 -1 14 M17 46 Q28 48 35 42', gold,1.55)
    if (!rear) cloud(c,26,39,.52,paleGold)
  }
  c.restore()
}

function jacket(c: Canvas, color: Silk, rear: boolean, turn: number, robe: boolean) {
  const body = 'M-9 -9 Q-16 -8 -24 0 Q-27 11 -21 23 L-15 40 Q0 45 17 39 L22 19 Q25 7 22 0 Q15 -7 8 -9 Z'
  shape(c,body, wash(c,-22,-5,24,36,robe ? color.soft : '#f9f0d8',robe ? color.base : '#e5dec6',robe ? color.shade : '#bbc8b8'),ink,1.45)
  shape(c,'M-23 3 C-21 15 -13 18 -10 35 L-16 38 Q-20 23 -23 16 Z', robe ? color.shade : '#c2c7b8')
  if (Math.abs(turn) > .9) {
    c.save(); c.scale(Math.sign(turn),1)
    shape(c,'M5 -9 Q13 -11 18 -5 L22 1 Q20 15 13 24 L9 30 Q19 5 8 1 Z',
      wash(c,10,-5,21,21,'#faf1d7','#e4e7d2','#c3ceb9'),color.shade,1)
    stroke(c,'M17 -4 Q22 8 14 23', '#bf9e69',1.3)
    shape(c,'M-11 -2 Q-16 1 -20 6 Q-16 8 -11 4 Q-2 9 3 17 Q1 8 -2 5 Z',robe ? color.soft : '#c5caba')
    c.restore()
  } else if (!rear) {
    c.save(); c.translate(turn * 5, 0)
    shape(c,'M-11 -10 L-4 -11 Q-1 -2 6 7 L13 11 L8 17 Q-5 9 -15 -4 Z',
      wash(c,-13,-10,8,16,'#fff5db','#d4dfcc'),color.dark,1.1)
    stroke(c,'M-12 -8 Q-5 5 8 13', '#bc9a63', 1.25)
    shape(c,'M7 -11 L16 -6 C10 7 -3 20 -17 29 L-20 22 C-5 12 2 0 7 -11 Z',
      wash(c,0,-10,3,25,'#fbf4d8','#e0e8d4','#ccd4bb'),color.dark,1.25)
    stroke(c,'M13 -5 Q5 9 -17 25', '#bc9763',1.35)
    stroke(c,'M10 -6 Q2 8 -12 18', '#fff9e9',1.2)
    c.restore()
    stroke(c,'M12 19 Q17 22 15 29 M-11 29 Q-6 27 -1 28', robe ? color.light : '#b3bda8', 1.2)
  } else {
    shape(c,'M-19 -2 Q-11 -12 -5 -10 Q0 -5 7 -10 Q16 -8 20 -1 Q11 -2 2 8 Q-10 0 -19 -2 Z',
      wash(c,-18,-5,15,5,color.soft,color.light,color.base),color.shade,1)
    stroke(c,'M-16 -3 Q-4 0 2 5 Q12 -2 17 -3',paleGold,1.1)
    cloud(c,1,16,.62,robe ? color.light : '#9eae9f')
  }
}

function belt(c: Canvas, color: Silk, rear: boolean, profile: number, swing: number) {
  shape(c,'M-17 30 Q1 34 18 28 L18 36 Q1 43 -17 38 Z',wash(c,-13,29,13,38,color.dark,'#435658',color.dark), ink,1.15)
  stroke(c,'M-16 32 Q0 36 17 30 M-16 36 Q0 40 17 34', gold,1.15)
  if (rear) {
    shape(c,'M-11 38 Q-9 47 -17 58 Q-9 58 -5 50 L-5 55 Q0 46 0 38 Z',color.base,color.shade,1)
    shape(c,'M-2 38 Q5 44 2 57 Q9 49 8 43 L12 47 Q12 42 5 37 Z',color.soft,color.shade,.9)
  } else {
    c.save(); c.translate(6 * (1-Math.abs(profile)) + profile * 14,35); c.rotate(swing*.06)
    shape(c,'M0 -4 Q5 -4 5 0 Q4 4 0 5 Q-4 4 -5 1 Q-6 -2 0 -4 Z',gold,'#756443',1)
    oval(c,0,0,2.7,2.3,'#9ccfbb'); oval(c,-.6,-.75,1.1,.7,'#f9f5d6')
    stroke(c,'M2 3 C7 7 0 12 4 16 M5 3 Q9 9 7 14', '#ac604d',1.5)
    shape(c,'M4 15 Q10 17 6 21 Q5 24 2 24 Q-1 23 0 20 Q0 17 4 15 Z','#b4d9c4','#53897e',1)
    stroke(c,'M2 20 Q3 17 5 18', '#f3f5d6',1.1)
    c.restore()
  }
}

function trainingSash(c: Canvas, cloth: Silk, rear: boolean, turn: number, swing: number) {
  shape(c,'M-18 27 C-6 30 8 31 19 27 L18 35 Q1 41 -18 35 Z',
    wash(c,-11,27,9,38,'#51696c',cloth.shade,'#344d53'),ink,1.1)
  stroke(c,'M-16 32 Q-7 34 4 32 Q12 31 17 30','#94a69a',1)
  c.save(); c.translate(rear ? -14 : -9 + turn*11,34); c.rotate(swing*.065)
  shape(c,'M1 -3 C-2 4 -5 9 -12 11 L-16 16 Q-7 17 0 9 L-2 24 L3 22 Q7 12 5 0 Z',
    wash(c,-4,0,2,18,'#80938b','#526c70',cloth.dark),ink,1)
  shape(c,'M-4 -1 Q0 -5 5 -1 L4 3 L0 5 L-4 2 Z','#778e85',ink,.85)
  c.restore()
}

function sashEnds(c: Canvas, color: Silk, swing: number) {
  c.save(); c.rotate(swing * .12)
  shape(c, 'M-3 -2 Q5 4 9 15 C16 28 27 22 33 21 Q29 31 18 31 C6 30 5 13 -3 4 Z',
    wash(c,0,0,30,27,color.shade,color.soft,color.light), color.shade, .95)
  stroke(c, 'M5 9 C11 26 20 32 30 25', gold, 1.15)
  shape(c, 'M-2 0 Q7 6 9 21 C9 34 16 40 23 40 L18 42 L19 46 C6 41 5 31 5 20 Q4 10 -3 5 Z',
    wash(c,1,4,16,42,color.dark,color.base,color.light), color.shade, 1)
  stroke(c,'M8 25 Q9 36 16 40', paleGold,.9)
  c.restore()
}

function basket(c: Canvas, rear: boolean, profile: number) {
  c.save(); c.scale(1-profile*.17,1)
  const wicker = 'M-13 -10 Q-16 2 -12 14 Q-6 23 6 20 Q16 18 17 7 Q18 -3 12 -11 Z'
  shape(c,wicker,wash(c,-14,-10,17,16,'#edcd8d','#d3a766','#987042'), '#735738', 1.65)
  c.save(); c.clip(path(wicker))
  for(let i=-30;i<=24;i+=5) {
    c.beginPath(); c.moveTo(i,-12); c.bezierCurveTo(i-2,-4,i+7,11,i+17,24); c.lineWidth=1.05; c.strokeStyle='#927144'; c.stroke()
    c.beginPath(); c.moveTo(i+10,-12); c.bezierCurveTo(i+15,-3,i+6,10,i-3,22); c.lineWidth=1.45; c.strokeStyle='#edcb89'; c.stroke()
  }
  stroke(c,'M-17 6 Q2 14 20 4 M-16 12 Q2 19 18 11', '#a17a43', 1)
  c.restore()
  shape(c, 'M-14 -12 Q0 -7 13 -13 L15 -9 Q0 -2 -15 -8 Z','#d1a15f','#785a39',1.4)
  oval(c,-.5,-11,14,4.6,'#816145'); oval(c,-.5,-11.5,10.5,2.6,'#634e39')
  stroke(c,'M-13 -12 Q-1 -17 11 -13',paleGold,1.25)
  // A fish tail and a bamboo clasp distinguish the creel from a plain pouch.
  shape(c,'M1 -10 Q1 -15 -5 -19 Q-5 -20 -2 -19 L2 -18 L6 -22 Q7 -17 5 -15 L4 -10 Z', wash(c,0,-21,2,-10,'#9eafb0','#5e8081'), '#576e6c', .9)
  if (rear) stroke(c,'M-11 -9 Q-3 -4 10 -9',gold,.8)
  c.restore()
}

function sleeve(c: Canvas, color: Silk, robe: boolean, side: number, skin: Skin, fisher: boolean) {
  c.save(); c.scale(side, 1)
  const bell = robe ? 'M-5 -5 Q2 -8 9 -2 C15 2 15 14 18 19 Q22 27 28 29 C26 36 21 42 11 46 Q0 49 -6 45 Q-1 38 -1 31 C-2 23 -8 16 -9 10 Q-11 0 -5 -5 Z'
    : 'M-3 -4 Q6 -6 11 4 L16 20 Q12 25 6 26 Q4 18 -6 11 Q-8 0 -3 -4 Z'
  const cuffY = robe ? 38 : 34
  const cuffX = robe ? 20 : 14
  if (!robe) {
    shape(c,'M6 20 Q11 19 15 16 Q18 21 17 27 L19 35 Q16 39 11 37 Q9 35 9 31 L5 25 Z',
      wash(c,5,22,18,34,skin.light,skin.base,skin.shadow),skin.line,1.05)
    if (!fisher) {
      shape(c,'M7 23 Q12 24 17 19 L18 30 Q14 35 10 33 Z',
        wash(c,7,22,18,31,'#91a59f','#536d70'),ink,.95)
      stroke(c,'M9 26 L16 27 L11 30 M12 32 L17 29','#c1c7ab',1.05)
    }
  }
  c.save(); c.translate(cuffX,cuffY)
  shape(c,'M-3 -3 Q-1 -5 2 -3 Q5 -4 6 -1 Q7 2 5 5 Q5 8 2 8 Q-2 8 -4 5 Q-6 3 -5 1 Z',
    wash(c,-4,-2,5,7,skin.light,skin.base,skin.shadow), skin.line,1)
  stroke(c,'M-3 1 Q-1 -1 1 1 L2 3', skin.line,.8)
  c.restore()
  if (fisher) {
    shape(c,'M-4 -4 Q6 -8 11 3 Q15 9 18 19 Q15 25 6 26 L2 17 Q-6 13 -7 7 Q-9 1 -4 -4 Z',
      wash(c,-7,-2,15,22,color.soft,color.base,color.shade),ink,1.4)
    shape(c,'M4 19 Q10 19 16 13 L19 20 Q15 25 7 28 L4 25 Z',color.light,color.dark,1.15)
    stroke(c,'M5 22 Q12 21 17 16',color.base,1.2)
    c.restore(); return
  }
  shape(c,bell,wash(c,-5,0,20,33,robe ? color.light : '#fff0d4',robe ? color.soft : '#efe6cd',robe ? color.base : '#c6cebb'), ink,1.35)
  if (robe) {
    shape(c,'M-3 3 Q7 4 11 17 C7 13 3 13 -1 11 Q-4 8 -3 3 Z',color.light)
    shape(c,'M2 18 Q1 29 3 33 Q9 36 15 30 Q6 32 5 28 Z',color.shade)
    shape(c,'M-4 40 C7 40 17 31 24 25 L28 30 Q23 41 11 45 Q3 49 -6 45 Z',
      wash(c,-5,40,21,32,'#abc1b2','#e3e4c9','#fff0d1'),color.shade,1)
    stroke(c,'M-3 42 Q9 44 25 29',gold,1.45)
    shape(c,'M-3 45 Q10 46 25 34 Q20 42 10 46 Q3 48 -3 45 Z',color.dark)
    cloud(c,9,24,.43,color.light)
  } else {
    shape(c,'M4 21 Q10 20 16 16 L18 23 Q13 27 6 29 Z', color.shade,ink,1)
    stroke(c,'M6 24 Q13 23 17 19', gold,1.3)
  }
  c.restore()
}

function hat(c: Canvas, yaw: number, rear: boolean) {
  c.save(); c.translate(128 + Math.sin(yaw) * 2, 0)
  const tilt = Math.sin(yaw)
  c.rotate(tilt*.042)
  // The brim and crown share a flattened ellipse. The crown is raked back so it leaves the eyebrows clear.
  shape(c,'M-65 49 C-59 43 -36 36 -10 32 C11 29 43 32 65 41 Q76 45 65 50 C44 61 15 64 -13 64 C-38 64 -65 59 -69 54 Q-71 51 -65 49 Z',
    wash(c,-48,38,18,65,'#e5c58e','#8a633e','#715034'),'#674d38',1.7)
  stroke(c,'M-64 53 C-39 62 -5 65 25 60 Q54 57 65 49', '#cfa76f', 1.7)
  c.translate(-tilt*3, rear ? 1 : 0)
  const crown = 'M-68 50 C-55 45 -44 39 -32 27 Q-16 13 -8 10 Q-2 6 5 9 C15 13 24 25 39 31 Q55 38 68 41 Q67 45 58 48 C34 56 -6 61 -35 58 Q-56 58 -68 53 Z'
  shape(c,crown,wash(c,-35,12,37,54,'#fff0c6','#e3cb98','#c7a26e','#997547'),'#755c40',1.35)
  c.save(); c.clip(path(crown))
  // The weft changes direction around the crown; partial arcs catch the light along the bent brim.
  stroke(c,'M-7 13 Q-28 38 -59 49 M-3 13 Q-16 33 -40 52 M5 13 Q13 34 25 50 M8 13 Q22 31 45 45','#b28e5f',1.05)
  stroke(c,'M-17 18 Q-1 23 14 19 M-31 29 Q-3 35 28 28 M-45 38 Q-18 45 6 42 M11 41 Q33 38 45 34','#f5dfab',1.3)
  stroke(c,'M-30 31 Q-15 34 -5 34 M16 43 Q38 40 50 36','#ba9966',.8)
  shape(c,'M-69 51 Q-34 56 1 51 C26 48 48 44 70 39 L71 44 Q18 65 -49 60 L-69 56Z',
    wash(c,0,42,2,58,'#826745','#a58756','#dac188'))
  stroke(c,'M-65 52 C-26 60 32 50 64 43', '#f4e0a9', 1.6)
  c.restore()
  shape(c,'M-16 15 Q-10 10 -8 9 Q-2 4 5 8 L12 13 Q7 17 -9 18 Z',
    wash(c,-8,7,8,18,'#9baf8d','#556e61','#4a6157'),'#73674f',1)
  stroke(c,'M-14 16 Q1 20 12 14','#e1c386',1.35)
  c.restore()
}

// Each knee points outwards; its shin crosses the lap and ends in a shoe on the opposite side.
function foldedLeg(c: Canvas, cloth: Silk, side: number, robe: boolean, fisher: boolean) {
  c.save()
  c.scale(side, 1)
  const knee = 'M-12 33 Q-28 29 -42 35 C-54 39 -61 49 -55 58 Q-52 66 -37 68 C-21 70 4 61 19 53 L14 44 Q-6 49 -24 48 Q-14 43 -12 33 Z'
  shape(c, knee, wash(c, -39,33,-28,67,cloth.light,cloth.base,cloth.shade), ink, 1.55)
  stroke(c, 'M-48 40 Q-39 35 -30 38 M-48 49 Q-44 53 -29 53 Q-14 53 -4 50', cloth.soft, 1.65)
  stroke(c, 'M-52 57 Q-47 63 -35 63 Q-17 62 5 55', robe ? gold : cloth.dark, 1.35)
  if (robe) cloud(c, -39,58,.48,cloth.light)
  const shoe = fisher ? '#927451' : '#43545b'
  const binding = fisher ? '#edd29b' : '#acc0ae'
  shape(c, 'M7 47 Q12 46 16 43 Q20 41 22 37 Q23 34 25 36 Q29 42 25 48 Q21 53 12 56 L6 52 Z',
    wash(c,12,42,22,53,binding,shoe), ink, 1.15)
  stroke(c, 'M11 47 L16 52 M15 45 L20 50 M18 44 Q22 43 24 39', binding, 1)
  c.restore()
}

function restingSleeve(c: Canvas, color: Silk, side: number, robe: boolean, fisher: boolean) {
  c.save()
  c.scale(side, 1)
  const sleeve = robe
    ? 'M-17 0 Q-26 -1 -29 8 L-37 24 Q-41 32 -35 39 Q-28 46 -16 42 L-7 34 L-14 24 Q-21 25 -23 25 L-16 14 Z'
    : 'M-17 1 Q-26 -1 -29 8 L-33 22 Q-36 29 -30 33 L-17 38 L-9 29 L-22 23 L-16 13 Z'
  shape(c, sleeve, wash(c,-28,2,-18,41,
    robe || fisher ? color.light : '#fff0d4', robe || fisher ? color.base : '#e6dfc9', robe || fisher ? color.shade : '#b9c5b8'), ink,1.3)
  stroke(c, 'M-27 15 Q-29 24 -27 28 Q-24 30 -21 30',color.soft,1.2)
  shape(c, robe ? 'M-18 27 Q-15 24 -12 24 L-3 34 Q-8 38 -13 39 Z' : 'M-18 29 L-13 25 L-7 29 L-13 37 L-18 36 Z',
    robe ? '#eadfc0' : color.shade,color.dark,1)
  stroke(c, robe ? 'M-15 27 L-7 35' : 'M-15 29 L-12 32',robe ? gold : color.light,1.2)
  c.restore()
}

/** Front-facing seated portrait. Torso, accessories and colours match the walking character. */
export function drawMeditatingBody(c: Canvas, look: CultivationPaperDoll, dye: string | undefined, drawHead: () => void) {
  const fisher = look.hat && look.basket
  const bamboo = look.outfit === 'bamboo-traveler'
  const robe = look.robe && !fisher && !bamboo
  const cloth = silk(dye ?? (bamboo ? '#566c49' : fisher ? '#337971' : undefined), look.robe)
  const skin = illustratedSkinTones[look.face?.skin ?? 'wheat']
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.translate(128,158)
  oval(c,0,68,49,4.4,'rgba(37,52,48,.18)')
  if (look.basket) {
    c.save(); c.translate(45,35); c.rotate(.14); basket(c,false,0); c.restore()
  }
  shape(c,'M-22 31 Q-45 39 -50 54 Q-56 66 -40 68 Q-18 74 -2 69 Q19 75 41 68 Q52 64 49 51 Q38 39 21 31 Z',
    wash(c,0,33,0,71,cloth.base,cloth.dark),ink,1.4)
  if (bamboo) bambooCoat(c,cloth,false,0,0,true)
  else if (fisher) fisherTunic(c,cloth,false,0,0)
  else {
    jacket(c,cloth,false,0,robe)
    if (robe) belt(c,cloth,false,0,0)
    else trainingSash(c,cloth,false,0,0)
  }
  foldedLeg(c,cloth,1,robe,fisher)
  c.save(); c.translate(0,3); foldedLeg(c,cloth,-1,robe,fisher); c.restore()
  if (robe) {
    // The same long outer panel spreads across the knees when the wearer sits.
    shape(c,'M-13 35 Q-9 40 0 39 C7 45 21 49 33 49 Q44 50 48 57 Q38 64 19 61 C4 59 -9 52 -26 55 Q-34 56 -39 54 Q-28 41 -13 35 Z',
      wash(c,-25,37,31,62,cloth.soft,cloth.base,cloth.shade),cloth.dark,1.15)
    stroke(c,'M-34 52 C-15 46 -4 53 13 57 Q33 63 44 56',gold,1.35)
    stroke(c,'M-12 38 Q-8 46 8 49 Q2 45 -1 41',cloth.light,.95)
  }
  if (fisher) {
    c.save(); c.scale(1,.70); rushCape(c,false,0,0); c.restore()
  }
  restingSleeve(c,cloth,1,robe,fisher)
  restingSleeve(c,cloth,-1,robe,fisher)
  if (bamboo) {
    c.save(); c.scale(1,.71); bambooMantle(c,cloth,false,0,0); c.restore()
  }
  const hands = wash(c,-5,23,3,41,skin.light,skin.base)
  shape(c,'M-11 30 Q-8 28 -6 30 L0 33 Q5 33 10 32 Q13 34 9 37 Q5 40 -2 40 Q-7 40 -13 35 Z',hands,skin.line,1.1)
  shape(c,'M11 30 Q6 32 3 31 Q0 30 -3 32 Q-5 34 -1 35 L3 35 Q-3 37 -8 35 Q-10 35 -10 37 Q-5 41 3 39 Q9 38 14 34 Z',hands,skin.line,1.05)
  stroke(c,'M-4 35 Q0 37 4 35',skin.shadow,.8)
  c.translate(-128,-134)
  drawHead()
  if (look.hat) hat(c,0,false)
  c.restore()
}

/** Draw in a 256×256 design space. Shoulder-local accessories follow their hand through a full turn. */
export function drawIllustratedBody(c: Canvas, look: CultivationPaperDoll, dye: string | undefined,
  direction: AvatarDirection, phase: number | null, drawHead: () => void, showHat = true) {
  const yaw = facing[direction] * Math.PI / 4
  const lateral = Math.sin(yaw), depth = Math.cos(yaw)
  const profile = Math.abs(lateral), rear = depth < -.1
  const swing = phase === null ? 0 : Math.sin(phase)
  const bob = phase === null ? 0 : -2.6 * Math.sin(phase)**2
  const fisher = look.hat && look.basket
  const bamboo = look.outfit === 'bamboo-traveler'
  const longRobe = look.robe && !fisher && !bamboo
  const cloth = silk(dye ?? (bamboo ? '#566c49' : fisher ? '#337971' : undefined), look.robe)
  const skin = illustratedSkinTones[look.face?.skin ?? 'wheat']
  c.save(); c.lineJoin='round'; c.lineCap='round'
  const sides = lateral < 0 ? [1,-1] : [-1,1]
  // On the profile view the far arm is partly hidden, while the nearer shoulder and hand stay outside the torso.
  const far = sides[1]!, near = sides[0]!
  function drawArm(side: number) {
    const nearSide = side === near
    const across = side * 18 * depth + (nearSide ? -1 : 1) * 5 * lateral
    const handSide = Math.abs(across) > 7 ? Math.sign(across) : nearSide ? -Math.sign(lateral) : Math.sign(lateral)
    c.save(); c.translate(128 + across + lateral * swing * -side * 3, 141 + bob + (nearSide ? 1.7 : -1))
    c.rotate(swing * side * (lateral * .23 + .035))
    if (profile > .9 && !nearSide) { c.translate(4*lateral,0); c.scale(.78,1) }
    sleeve(c,cloth,longRobe,handSide,skin,fisher)
    c.restore()
  }
  function drawCreel() {
    c.save()
    c.translate(128 + 29 * depth - 24 * lateral, 177+bob)
    c.rotate(-.12*depth + swing*.035)
    basket(c,rear,profile)
    c.restore()
  }
  const shadow = c.createRadialGradient(128,241,1,128,241,24)
  shadow.addColorStop(0,'rgba(45,58,49,.19)'); shadow.addColorStop(1,'rgba(45,58,49,0)')
  c.save(); c.translate(0,241*(1-.24)); c.scale(1,.24); oval(c,128,241,24,23,shadow); c.restore()
  for (const side of [far,near]) {
    const step = side*swing
    const hipX = 128 + side*12*depth
    const footX = hipX + lateral*(side===near ? -3 : 3) + step*14*lateral
    const footY = 240 + (side===near ? 1 : -1) + step*3*depth - Math.max(0,step)*7
    if (!look.robe && !bamboo && !fisher) {
      trainingTrouser(c,hipX,171+bob,footX,footY-21,side===near)
    }
    c.save()
    c.translate(footX,footY)
    c.rotate(-lateral*step*.2)
    if (bamboo) bambooBoot(c,cloth,rear,profile,Math.sign(lateral))
    else if (fisher) fisherLeg(c,cloth,profile,Math.sign(lateral))
    else boot(c,rear,profile,Math.sign(lateral),cloth)
    c.restore()
  }
  if (longRobe) {
    const trail = Math.abs(lateral) > .5 ? -Math.sign(lateral) : Math.sign(depth)
    c.save(); c.translate(128 + trail*13, 170+bob); c.scale(trail,1)
    sashEnds(c,cloth,swing*trail); c.restore()
  }
  if (look.basket && !rear && !fisher) drawCreel()
  drawArm(far)
  c.save(); c.translate(128,134+bob); c.scale(1-.33*profile,1)
  if (!fisher && !bamboo) skirt(c,cloth,rear,look.robe,swing)
  shape(c,'M-7 -13 Q0 -16 7 -13 L7 1 Q6 8 0 12 Q-6 9 -8 1 Z',
    wash(c,-4,-12,3,5,skin.shadow,skin.base), skin.line,1.1)
  if (bamboo) bambooCoat(c,cloth,rear,lateral,swing)
  else if (fisher) fisherTunic(c,cloth,rear,lateral,swing)
  else {
    jacket(c,cloth,rear,lateral,look.robe)
    if (look.robe) belt(c,cloth,rear,lateral,swing)
    else trainingSash(c,cloth,rear,lateral,swing)
  }
  c.restore()
  if (fisher) {
    // The short sleeve stays behind the woven shoulder, even as the arm swings forwards.
    drawArm(near)
    c.save(); c.translate(128,134+bob); rushCape(c,rear,lateral,swing); c.restore()
  }
  if (look.basket) {
    c.save(); c.translate(128,134+bob); c.scale(1-.33*profile,1)
    c.save(); c.scale(depth<0 ? -1 : 1,1)
    stroke(c,'M-13 -3 C-12 10 6 28 18 36','#5e5945',3)
    stroke(c,'M-13 -3 C-12 10 6 28 18 36','#ddbe86',1.5)
    c.restore(); c.restore()
  }
  if (look.basket && (fisher || rear)) drawCreel()
  if (!fisher) drawArm(near)
  if (bamboo) {
    c.save(); c.translate(128,134+bob); bambooMantle(c,cloth,rear,lateral,swing); c.restore()
  }
  c.save(); c.translate(lateral*swing*.55,bob); drawHead()
  if (look.hat && showHat) hat(c,yaw,rear)
  c.restore(); c.restore()
}
