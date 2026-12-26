import { exhibits } from '@/api/town-catalog'
import type { Edition } from '@/api/v3-town-exhibit'
import { pic, sealPic, type Picture } from '../album/pages'
import { png, preparePaint } from '../album/paper'
import { ornaments, positions } from './art'
import { clues, curios, frames, riddleCode, type Puzzle } from './riddle'
import { labelFor, stops, story } from './story'

const ink = '#49311f'
const cinnabar = '#9f3d26'
const jade = '#22584f'

async function paper(scene: Picture, pieces: Picture[]) {
  const painter = await preparePaint([scene, ...pieces])
  const sheet = document.createElement('canvas')
  sheet.width = 1080
  sheet.height = 1440
  const context = sheet.getContext('2d')
  if (!context) throw new Error('暂时无法绘制小展')
  const ctx = context
  const paint = painter(ctx)
  function text(line: string, x: number, y: number, size: number, color = ink, width = 912, centered = false) {
    ctx.fillStyle = color
    ctx.font = 'bold ' + size + 'px "Songti SC", "Noto Serif CJK SC", serif'
    ctx.textAlign = centered ? 'center' : 'left'
    ctx.fillText(line, x, y, width)
  }
  function rule(y: number) {
    ctx.fillStyle = '#cda875'
    ctx.fillRect(80, y, 920, 2)
  }
  ctx.fillStyle = '#faf0d8'
  ctx.fillRect(0, 0, 1080, 1440)
  ctx.strokeStyle = '#bc935c'
  ctx.lineWidth = 3
  ctx.strokeRect(28, 28, 1024, 1384)
  ctx.lineWidth = 1
  ctx.strokeRect(36, 36, 1008, 1368)
  paint(scene, 60, 60, 960, 532, true)
  rule(1262)
  return { sheet, paint, text, rule }
}

// 只有私人纪念图读取展品和版次，题卡另画，不截取用户的页面。
export async function drawEdition(book: Edition) {
  const { cover, question, day, stop, piece } = book
  const seal = sealPic({ day: day ?? '', stop })
  const { sheet, paint, text, rule } = await paper(pic(frames[cover].view), [seal, ...question.map(id => ornaments[id])])
  const visit = story(piece)
  text('三年小展   /   ' + frames[cover].name + '   ·   第 ' + book.edition + ' 版', 84, 668, 32, cinnabar)
  text(labelFor(book), 80, 766, 70, ink, 720)
  paint(seal, 832, 635, 160, 160)
  text(stops[stop] + (day ? '   ·   ' + day : ''), 84, 827, 34, jade)
  rule(869)
  text(visit.phrases.join('   ·   '), 540, 946, 35, ink, 900, true)
  question.forEach((id, i) => {
    const x = 238 + i * 302
    paint(ornaments[id], x - 93, 981, 186, 186)
    text(positions[i] + '  ' + curios[id].name, x, 1213, 33, jade, 264, true)
  })
  text(visit.ending, 84, 1341, 37, ink, 654)
  text(book.boundDay, 805, 1341, 32, cinnabar, 200)
  return png(sheet)
}

export async function drawRiddle({ cover, question }: Puzzle) {
  const { sheet, paint, text } = await paper(pic(frames[cover].view), exhibits.map(id => ornaments[id]))
  const { items, letters, rule } = clues({ cover, question })
  text('小镇留题   /   ' + frames[cover].name, 80, 687, 56, ink, 585)
  text('题码  ' + riddleCode({ cover, question }), 724, 685, 42, cinnabar, 283)
  // 固定图鉴顺序，只印线索，不印答案。
  exhibits.forEach((id, i) => {
    const x = 151 + i * 155
    paint(ornaments[id], x - 62, 741, 124, 124)
    text(curios[id].name, x, 901, 28, jade, 135, true)
  })
  items.forEach((id, i) => {
    text(letters[i]!, 98, 991 + i * 66, 36, cinnabar)
    text(curios[id].line, 185, 991 + i * 66, 36, ink, 790)
  })
  text(rule, 540, 1219, 37, jade, 930, true)
  text('摸鱼派游戏大厅 · 摸鱼小镇 · 输入题码', 84, 1344, 32, ink, 640)
  text('/town/riddle', 778, 1344, 33, cinnabar, 221)
  return png(sheet)
}
