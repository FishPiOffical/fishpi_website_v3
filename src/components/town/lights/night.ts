import type { Pond } from '@/api/v3-town-pond'
import type { LightColor, LightPage, LightPattern } from '@/api/v3-pond-lights'
import { chinaDay, pic } from '../album/pages'
import { png, preparePaint } from '../album/paper'
import { colors, patterns, story } from './lights'

const river = pic('town/lights')
const lamp = [pic('town/fixtures', 2, 2, 3), pic('town/fixtures', 2, 2, 2)]
const boat = [pic('town/boats', 2, 2, 3), pic('town/boats', 2, 2, 2)]
export const loadNight = () => preparePaint([river, ...lamp, ...boat])
type Palette = Awaited<ReturnType<typeof loadNight>>
type Spot = [x: number, waterline: number, size: number]

// 从桥洞到岸边，灯船随水面的远近放大。按由远及近的顺序画，以免倒影遮住近处的船。
const floats: Record<LightPattern, Spot[]> = {
  snake: [[704,600,64],[860,625,76],[992,662,93],[890,705,106],
    [676,740,126],[472,788,150],[628,847,168],[900,900,214]],
  ring: [[735,638,94],[521,661,110],[957,661,110],[368,746,132],
    [1124,746,132],[490,833,160],[1002,833,160],[747,892,191]],
  grid: [[479,699,110],[670,699,110],[861,699,110],[1052,699,110],
    [337,881,194],[617,881,194],[897,881,194],[1177,881,194]],
}

// 天灯跟着本周人数变化。画面只用统一的暖光，不展示其他人的灯色。
const sky = [
  [523, 286, 37], [1036, 234, 32], [871, 301, 23], [424, 193, 24],
  [1118, 119, 23], [622, 340, 19], [1008, 350, 18], [943, 201, 17],
  [426, 78, 18], [570, 214, 18], [1123, 297, 24], [793, 364, 15],
] as const
export const skyLimit = sky.length

export function paintNight(canvas: HTMLCanvasElement, palette: Palette, ferry: Pond['ferry'],
                            color?: LightColor, pattern?: LightPattern, playing = false) {
  const { stage, thisWeek } = ferry
  const c = canvas.getContext('2d')!
  const paint = palette(c)
  paint(river, 0, 0, 1536, 1024)
  const hue = (i: number) => color === 'mix' ? i % 2 : color === 'moon' ? 1 : 0
  function glow(x: number, y: number, r: number, tint: number) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    const rgb = tint ? '99,241,255' : '255,151,37'
    g.addColorStop(0, 'rgba(' + rgb + ',.86)')
    g.addColorStop(.45, 'rgba(' + rgb + ',.27)')
    g.addColorStop(1, 'rgba(' + rgb + ',0)')
    c.fillStyle = g
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  function hang(x: number, y: number, size: number, tint: number, anchor: number) {
    c.beginPath()
    c.moveTo(x, anchor)
    c.lineTo(x, y)
    c.lineWidth = Math.max(size / 72, 2)
    c.strokeStyle = '#e9ac54'
    c.stroke()
    glow(x, y + size * .48, size * .82, tint)
    paint(lamp[tint]!, x - size / 2, y, size, size)
    c.save()
    c.globalCompositeOperation = 'screen'
    c.globalAlpha = .66
    glow(x, y + size * .46, size * .42, tint)
    c.restore()
  }
  function float([x, y, size]: Spot, tint: number) {
    const item = boat[tint]!
    glow(x, y - size * .34, size * .78, tint)
    c.save()
    c.translate(x, y)
    c.scale(1, -.42)
    c.globalAlpha = .27
    // 灯船图格下方约有 16% 透明边。船底和倒影共用水线，轻微错开水波上的倒影。
    for (let i = 0; i < 8; i++) {
      c.save()
      c.beginPath()
      c.rect(-size, -size * (i + 1) / 10, size * 2, size / 10)
      c.clip()
      paint(item, size * (Math.sin(i * 2) * .021 - .5), -size * .84, size, size)
      c.restore()
    }
    c.restore()
    c.lineWidth = 1 + size / 180
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.ellipse(x, y, size * (.43 + i * .14), size * (.05 + i * .044), 0, .1 * i, Math.PI * (2 - .18 * i))
      c.strokeStyle = i === 0 ? '#fff3c976' : '#afdffc49'
      c.stroke()
    }
    paint(item, x - size / 2, y - size * .84, size, size)
  }

  // 栈桥、引路灯和小铺只随全镇真实进度点亮，与本人是否收集了灯页无关。
  if (stage >= 1) {
    hang(149, 505, 88, 0, 581)
    hang(220, 531, 60, 0, 582)
  }
  if (stage >= 2) {
    for (const [x, y] of [[624,516],[658,498],[697,482],[748,482],[785,498],[818,516]] as const) {
      hang(x, y - 31, 32, 0, y)
    }
  }
  if (stage >= 3) {
    hang(1247, 443, 70, 0, 428)
    hang(1321, 437, 77, 0, 422)
    hang(1411, 428, 85, 0, 414)
  }
  if (playing) return
  for (const [x, y, size] of sky.slice(0, thisWeek)) {
    glow(x, y, size * 1.75, 0)
    c.save()
    c.translate(x, y)
    c.rotate(.11)
    c.scale(size, size)
    const gold = c.createLinearGradient(0, -.57, 0, .57)
    gold.addColorStop(0, '#ef6025')
    gold.addColorStop(.74, '#ffda72')
    gold.addColorStop(1, '#ff811c')
    c.beginPath()
    c.moveTo(-.47, -.42)
    c.quadraticCurveTo(0, -.68, .47, -.42)
    c.lineTo(.29, .49)
    c.quadraticCurveTo(0, .64, -.29, .49)
    c.fillStyle = gold
    c.fill()
    c.fillStyle = '#fff4b5'
    c.beginPath()
    c.ellipse(0, .44, .23, .073, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
  if (!color) return
  hang(226, 127, 219, hue(0), 69)
  hang(347, 99, 119, hue(1), 0)
  hang(1205, 118, 176, hue(1), 0)
  hang(1346, 161, 110, hue(0), 51)
  if (pattern) floats[pattern].forEach((spot, i) => float(spot, hue(i)))
  else if (color === 'mix') {
    float([623, 752, 202], 1)
    float([890, 822, 272], 0)
  } else float([750, 822, 304], hue(0))
}

export async function postcard(page: LightPage, ferry: Pond['ferry']) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 1024
  paintNight(canvas, await loadNight(), ferry, page.color, page.pattern)
  const c = canvas.getContext('2d')!
  c.textAlign = 'center'
  c.shadowColor = '#001734'
  c.shadowBlur = 12
  c.fillStyle = '#fff1c9'
  c.font = 'bold 68px "Songti SC", "STSong", serif'
  c.fillText(story(page).title, 768, 119)
  c.font = '30px "Songti SC", "STSong", serif'
  c.fillText('渡口点灯　·　' + colors[page.color] + patterns[page.pattern] + '　·　' + chinaDay(page.at), 768, 173)
  return png(canvas)
}
