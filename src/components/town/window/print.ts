import { townImage } from '@/utils/townImageUrls'
import { townStops } from '@/api/v3-town'
import type { Ribbon, WindowLetter, WindowPiece } from '@/api/v3-town-window'
import { preparePaint, png, type Paint } from '../album/paper'
import { pic, wholePicture, type Picture } from '../picture'
import { author, caption, letterPath, notes, recipients, reply, ribbons, sources, tablePair, visitor } from './gallery'

export const sill = pic('town/window/sill')
const serif = '"Songti SC", "STSong", "Noto Serif CJK SC", serif'
const paper = '#fff4d7'
const ink = '#4c2b1b'

function pictures(p: WindowPiece) {
  switch (p.source) {
    case 'stamp':
      return [pic('town/walk/winter-day'), pic('town/walk/seals', 3, 2, townStops.indexOf(p.stop))]
    case 'supper':
      return [pic('town/pond'), pic('town/supper', 2, 1, p.route === 'takeout' ? 0 : 1), pic('town/dock', 2, 2, 1)]
    case 'trail': {
      const prop = p.story === 'basket' ? pic('farm/tools', 4, 2, 3) : p.story === 'letter'
        ? pic('town/boats', 2, 2, 0) : wholePicture(townImage('pets/weapons/leaf.png'))
      return [pic(p.route === 'ask' ? 'town/walk/summer-night' : 'town/walk/summer-day'), prop]
    }
    case 'tables': return [pic('town/harvest/night'), ...tablePair(p)]
  }
}

// 和夜市的 HarvestGuest 一样避开相邻人物伸过图格的手与篮子。
function paintGuest(c: CanvasRenderingContext2D, paint: Paint,
                    guest: Picture, x: number, y: number, w: number) {
  c.save()
  c.translate(x, y)
  c.scale(w, 2 * w)
  if (guest.index < 2) {
    const outline = guest.index === 0 ? 'M0 0H1V.25H.94V.41H1V1H0Z' : 'M0 0H1V1H.03V.4H0Z'
    c.clip(new Path2D(outline))
  }
  paint(guest.index === 1 ? { ...guest, index: 0.96 } : guest, 0, 0, 1, 1)
  c.restore()
}

function text(c: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color = ink) {
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold ' + size + 'px ' + serif
  c.fillText(value, x, y)
}

// 同一幅画用于窗台、小院缩略图与本机导出。插画坐标固定，不依赖页面尺寸或截图。
export async function painting(piece: WindowPiece, ribbon: Ribbon) {
  const art = pictures(piece)
  const painter = await preparePaint(art)
  const page = document.createElement('canvas')
  page.width = 720
  page.height = 568
  const c = page.getContext('2d')
  if (!c) throw new Error('画布不可用')
  const paint = painter(c)
  c.fillStyle = '#642f16'
  c.fillRect(0, 0, 720, 568)
  c.fillStyle = paper
  c.fillRect(12, 12, 696, 544)
  c.strokeStyle = '#c69754'
  c.lineWidth = 3
  c.strokeRect(22, 22, 676, 524)
  c.save()
  c.beginPath()
  c.rect(36, 36, 648, 406)
  c.clip()
  paint(art[0]!, 36, 36, 648, 406, true)
  if (piece.source === 'stamp') {
    c.beginPath()
    c.arc(360, 239, 179, 0, 2 * Math.PI)
    c.fillStyle = '#fff7dcf5'
    c.fill()
    c.stroke()
    paint(art[1]!, 205, 84, 310, 310)
  } else if (piece.source === 'tables') {
    paintGuest(c, paint, art[1]!, 374, 62, 190)
    paintGuest(c, paint, art[2]!, 530, 136, 153)
  } else {
    c.shadowColor = '#20180488'
    c.shadowBlur = 12
    c.shadowOffsetY = 8
    if (piece.source === 'supper') {
      paint(art[2]!, 74, -42, 530, 588)
      paint(art[1]!, 208, 57, 314, 314)
    } else {
      paint(art[1]!, 189, 78, 342, 342)
    }
  }
  c.restore()
  // 同一个摊位的三茬菜单、同一条路的两种走法，在小院里也能从朱印认出来。
  const seal = piece.source === 'supper' ? ['一茬', '二茬', '三茬'][piece.round - 1]
    : piece.source === 'trail' ? (piece.pet ? '同行' : '步行') : ''
  if (seal) {
    c.save()
    c.translate(628, 366)
    c.rotate(-.05)
    c.fillStyle = '#a43620'
    c.fillRect(-34, -56, 68, 112)
    c.strokeStyle = paper
    c.strokeRect(-30, -52, 60, 104)
    text(c, seal[0]!, 0, -22, 42, paper)
    text(c, seal[1]!, 0, 23, 42, paper)
    c.restore()
  }
  const accent = ribbons[ribbon].color
  text(c, caption(piece).title, 360, 493, 51)
  for (const x of [135, 585]) {
    c.fillStyle = accent
    c.fillRect(x - 36, 492, 72, 3)
    c.save()
    c.translate(x, 493)
    c.rotate(Math.PI / 4)
    c.fillRect(-8, -8, 16, 16)
    c.restore()
  }
  c.fillStyle = accent
  c.beginPath()
  c.moveTo(68, 0)
  c.lineTo(68, 134)
  c.lineTo(104, 110)
  c.lineTo(140, 134)
  c.lineTo(140, 0)
  c.fill()
  const label = ribbons[ribbon].name
  text(c, label[0]!, 104, 31, 35, paper)
  text(c, label[1]!, 104, 76, 35, paper)
  return page
}

function wrapped(c: CanvasRenderingContext2D, value: string, y: number) {
  const lines = value.match(/.{1,20}(?:[，。！？、]|$)|.{1,20}/gu) ?? []
  lines.forEach((line, i) => text(c, line, 680, y + 62 * i, 40))
}

export async function drawLetter(letter: WindowLetter) {
  const card = document.createElement('canvas')
  card.width = 1200
  card.height = 1440
  const c = card.getContext('2d')
  if (!c) throw new Error('画布不可用')
  const guest = visitor(recipients[letter.end].guest)
  const [print, painter] = await Promise.all([painting(letter.piece, letter.ribbon), preparePaint([sill, guest])])
  const paint = painter(c)
  const accent = ribbons[letter.ribbon].color
  c.fillStyle = paper
  c.fillRect(0, 0, card.width, card.height)
  paint(sill, 0, 0, 1200, 800)
  c.save()
  c.shadowColor = '#542204b0'
  c.shadowOffsetY = 9
  c.shadowBlur = 16
  c.drawImage(print, 345, 206, 510, 402)
  c.restore()
  const memory = caption(letter.piece)
  text(c, '窗前小展　·　' + sources[letter.piece.source], 600, 868, 52, accent)
  text(c, [memory.title, memory.detail, letter.fromDay].filter(Boolean).join('　·　'), 600, 938, 32)
  text(c, '「' + notes[letter.note] + '」', 600, 1012, 39)
  paintGuest(c, paint, guest, 62, 1055, 136)
  wrapped(c, reply(letter), 1114)
  text(c, author(letter) + '　' + letter.day, 855, 1280, 32, accent)
  c.fillStyle = '#ceaa6b'
  c.fillRect(84, 1340, 1032, 2)
  text(c, '摸鱼小镇　·　' + letterPath(letter, '　→　'), 600, 1387, 30)
  return png(card)
}
