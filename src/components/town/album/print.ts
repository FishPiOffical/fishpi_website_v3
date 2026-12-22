import type { Album } from '@/api/v3-town-album'
import { cover, dateLabel, messages, paper, photo, sealPic, seats, seasons, stampName, tabs,
  type Photo, type Picture } from './pages'

const ink = '#284959'
const soft = '#765e44'
const red = '#ae4331'
const gilt = '#bb955f'
const serif = '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", serif'
const colors = { spring: '#466949', summer: '#24695f', autumn: '#925421' }

// 不截网页、不读头像或好友图片。按已保存画册的白名单重新绘图，留白页也不占长图篇幅。
export async function drawAlbum(album: Album): Promise<Blob> {
  const pages = seasons.flatMap(id => {
    const frame = photo(album, id)
    return frame ? [{ id, frame }] : []
  })
  const winter = cover(album)
  const seal = album.stamp && sealPic(album.stamp)
  const images = new Map<string, HTMLImageElement>()
  function load(p: Picture) {
    if (images.has(p.src)) return
    const image = new Image()
    image.src = p.src
    images.set(p.src, image)
  }
  for (const frame of [winter, ...pages.map(p => p.frame)]) {
    load(frame.image)
    frame.layers.forEach(l => load(l.image))
  }
  if (seal) load(seal)
  await Promise.all([...images.values()].map(i => i.decode()))
  const sheet = document.createElement('canvas')
  const w = sheet.width = 1440
  const h = sheet.height = 1550 + pages.length * 490
  const context = sheet.getContext('2d')
  if (!context) throw new Error('当前浏览器无法生成图片')
  const c = context
  c.imageSmoothingQuality = 'high'

  function line(x: number, y: number, width: number, color = gilt) {
    c.fillStyle = color
    c.fillRect(x, y, width, 2)
  }
  function text(value: string, x: number, y: number, size: number, color: string, weight = 600, family = serif) {
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = weight + ' ' + size + 'px ' + family
    c.fillText(value, x, y)
  }
  function diamond(x: number, y: number, size: number) {
    c.save()
    c.translate(x, y)
    c.rotate(Math.PI / 4)
    c.fillStyle = gilt
    c.fillRect(-size / 2, -size / 2, size, size)
    c.restore()
  }
  function flourish(y: number) {
    line(260, y, 395)
    line(785, y, 395)
    for (const offset of [-27, 0, 27]) diamond(720 + offset, y, offset ? 7 : 14)
  }
  function paint(p: Picture, x: number, y: number, width: number, height: number, background = false) {
    const img = images.get(p.src)!
    const cellW = img.naturalWidth / p.columns
    const cellH = img.naturalHeight / p.rows
    const scale = background ? Math.max(width / cellW, height / cellH) : 1
    const sw = background ? width / scale : cellW
    const sh = background ? height / scale : cellH
    const sx = (p.index % p.columns) * cellW + (cellW - sw) / 2
    const sy = Math.floor(p.index / p.columns) * cellH + (cellH - sh) / 2
    c.drawImage(img, sx, sy, sw, sh, x, y, width, height)
  }
  function print(frame: Photo, x: number, y: number, width: number, tilt: number) {
    c.save()
    const height = width * 2 / 3
    const edge = Math.round(width * .018)
    c.translate(x + width / 2, y + height / 2)
    c.rotate(tilt)
    c.translate(-width / 2, -height / 2)
    c.save()
    c.shadowBlur = 22
    c.shadowColor = '#42260540'
    c.shadowOffsetY = 9
    c.fillStyle = '#fffffb'
    c.fillRect(-edge, -edge, width + edge * 2, height + edge * 2.65)
    c.restore()
    paint(frame.image, 0, 0, width, height, true)
    for (const layer of frame.layers) {
      const dx = (layer.x - layer.width / 2) * width, dy = (layer.y - layer.height) * height
      const dw = layer.width * width, dh = layer.height * height
      c.save()
      if (layer.height > layer.width * 2) {
        // 来客图集的相邻格在袖口处有少量交错，裁去边缘。
        c.beginPath()
        c.rect(dx + dw * .03, dy, dw * .94, dh)
        c.clip()
      }
      c.shadowColor = '#221a3052'
      c.shadowBlur = dw * .025
      c.shadowOffsetY = dw * .036
      paint(layer.image, dx, dy, dw, dh)
      c.restore()
    }
    c.translate(width * .048, height * .034)
    c.rotate(-.55)
    c.fillStyle = '#edd5a6cc'
    c.fillRect(-width * .124, -width * .023, width * .248, width * .046)
    c.restore()
  }

  const paperTone = c.createLinearGradient(0, 0, w, h)
  paperTone.addColorStop(0, '#fcf1d9')
  paperTone.addColorStop(.45, '#fffaf0')
  paperTone.addColorStop(1, '#f8ebd0')
  c.fillStyle = paperTone
  c.fillRect(0, 0, w, h)
  c.strokeStyle = ink
  c.lineWidth = 24
  c.strokeRect(0, 0, w, h)
  c.strokeStyle = gilt
  c.lineWidth = 2
  c.strokeRect(45, 45, w - 90, h - 90)
  for (const x of [45, w - 45]) for (const y of [45, h - 45]) diamond(x, y, 20)
  text('冬 日 画 册', 720, 144, 90, ink, 900)
  c.strokeStyle = red
  c.lineWidth = 3
  c.strokeRect(962, 102, 41, 78)
  text('小', 982, 124, 30, red, 800)
  text('镇', 982, 158, 30, red, 800)
  text('第 ' + album.edition + ' 版　 / 　' + dateLabel(album.day), 720, 225, 30, soft, 500, 'sans-serif')
  print(winter, 126, 315, 1188, -.017)
  if (seal) {
    c.save()
    c.translate(1205, 1094)
    c.rotate(.16)
    c.fillStyle = '#fff5df'
    c.beginPath()
    c.arc(0, 0, 103, 0, Math.PI * 2)
    c.fill()
    paint(seal, -100, -100, 200, 200)
    c.restore()
  }
  text(messages[album.note], 720, 1244, 55, ink, 800)
  text(seats[album.seat] + '　·　' + winter.title, 720, 1324, 30, soft)
  for (const [index, { id, frame }] of pages.entries()) {
    const y = 1390 + index * 490
    const reverse = index % 2 === 1
    const x = reverse ? 406 : 1034
    flourish(y)
    print(frame, reverse ? 772 : 115, y + 64, 552, reverse ? .032 : -.032)
    text(tabs[id][0] + '  ·  ' + paper[id].title, x, y + 108, 34, colors[id], 700)
    text(frame.title, x, y + 191, 56, ink, 800)
    line(x - 40, y + 247, 80)
    // 文案都来自固定目录，较长的来客台词在引语前换行。
    const lines = frame.line.length > 16 ? frame.line.replace('说，', '说，\n').split('\n') : [frame.line]
    lines.forEach((s, n) => text(s, x, y + 306 - (lines.length - 1) * 20 + n * 45, 31, soft))
    if (frame.day) text(dateLabel(frame.day), x, y + 401, 26, soft, 500, 'sans-serif')
  }
  flourish(h - 150)
  const mark = album.stamp ? stampName(album.stamp) + '印章　·　' + dateLabel(album.stamp.day) : '摸鱼小镇　·　冬日画册'
  text(mark, 720, h - 94, 28, soft, 500)
  return new Promise<Blob>((resolve, reject) => {
    sheet.toBlob(blob => blob ? resolve(blob) : reject(new Error('生成图片失败')), 'image/png')
  })
}
