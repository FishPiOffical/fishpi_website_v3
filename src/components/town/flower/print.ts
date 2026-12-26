import type { FairPage, FlowerFair } from '@/api/v3-town-fair'
import { allCropIds } from '@/api/v3-farm-mix'
import { pic } from '../album/pages'
import { png, preparePaint } from '../album/paper'
import { arrangements, customer, flags, guests, illustration, keepsake, routes, souvenir } from './fair'

// 只在导出时解码本地精灵图。外部 SVG 的 use 无法直接画进 Canvas，使用同一素材的三格内联副本。
async function flowers(id: FairPage['crop']) {
  const { default: atlas } = await import('../../farm/nursery/plants.svg?raw')
  const crop = id && allCropIds.includes(id) ? id + '-v' : 'sunflower'
  const cells = [crop, 'rose', 'daisy'].map((key, i) =>
    '<use href="#' + key + '" x="' + (i * 72) + '" width="72" height="72"/>').join('')
  const svg = atlas.replace('<svg ', '<svg width="648" height="216" viewBox="0 0 216 72" ').replace('</svg>', cells + '</svg>')
  return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
}

async function stallPaint(ctx: CanvasRenderingContext2D, page: FairPage) {
  const src = await flowers(page.crop)
  const cells = [0, 1, 2].map(index => ({ src, columns: 3, rows: 1, index }))
  const flag = page.motif === 'sample' ? cells[2]! : pic('cultivation/page-0-' + page.motif)
  try {
    const draw = await preparePaint([...cells, flag])
    const paint = draw(ctx)
    drawStall(ctx, page, (i, x, y, size) => paint(i === 3 ? flag : cells[i]!, x, y, size, size))
  } finally {
    URL.revokeObjectURL(src)
  }
}

function drawStall(c: CanvasRenderingContext2D, page: FairPage, icon: (i: number, x: number, y: number, size: number) => void) {
  const dark = page.dye ? '#245e50' : '#923d26'
  c.save()
  c.translate(107, 200)
  c.fillStyle = '#71361f'
  c.fillRect(30, 30, 18, 304)
  c.fillRect(369, 30, 18, 304)
  c.fillRect(12, 220, 395, 92)
  c.fillStyle = '#bd7542'
  for (let i = 0; i < 11; i++) c.fillRect(16 + 35 * i, 223, 33, 84)
  c.fillStyle = '#f3b968'
  c.fillRect(5, 213, 407, 13)
  c.fillStyle = dark
  c.fillRect(267, 64, 95, 141)
  icon(3, 277, 83, 75)
  c.textAlign = 'center'
  c.font = 'bold 18px serif'
  c.fillStyle = '#ffefc9'
  c.fillText(flags[page.motif], 314, 187, 87)
  for (let i = 0; i < 10; i++) {
    c.fillStyle = i % 2 ? '#fff2bf' : page.dye ? '#499482' : '#de7246'
    c.beginPath()
    c.moveTo(32 + i * 35, 0)
    c.lineTo(32 + (i + 1) * 35, 0)
    c.lineTo((i + 1) * 41.4, 70)
    c.arc(i * 41.4 + 20.7, 70, 20.7, 0, Math.PI)
    c.fill()
  }
  icon(0, 115, 96, 125)
  icon(0, 62, 142, 88)
  if (page.decoration === 'stall') {
    for (let i = 0; i < 7; i++) icon(1 + i % 2, 12 + i * 57, 48, 50)
  } else {
    c.fillStyle = '#9f3b29'
    c.fillRect(76, 181, 151, 36)
    c.fillStyle = '#ffcd82'
    c.fillRect(76, 189, 151, 9)
    icon(2, 130, 171, 45)
  }
  c.fillStyle = '#fff0ba'
  c.fillRect(66, 239, 285, 53)
  c.fillStyle = dark
  c.font = 'bold 30px "Songti SC", serif'
  c.fillText(arrangements[page.decoration!], 208, 277)
  c.restore()
}

// 纪念照只取已完成的一页，不印搭子姓名、订单号、地号或库存。
export async function drawMarket(page: FairPage, fair: FlowerFair) {
  const bg = illustration(page.destination)
  const friend = customer(page.guest)
  const draw = await preparePaint([bg, friend])
  const canvas = document.createElement('canvas')
  canvas.width = 1100
  canvas.height = 864
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持导出图片')
  const paint = draw(ctx)
  ctx.fillStyle = '#fff7e2'
  ctx.fillRect(0, 0, 1100, 864)
  paint(bg, 28, 28, 1044, 550, true)
  await stallPaint(ctx, page)
  const tall = friend.columns > 1
  paint(friend, tall ? 740 : 665, 139, tall ? 205 : 395, 410)
  const pick = keepsake(fair, page.crop)
  const accent = page.dye ? '#275f52' : '#933d26'
  ctx.fillStyle = accent
  ctx.fillRect(64, 65, 398, 106)
  ctx.fillStyle = '#fff8e7'
  ctx.font = 'bold 58px "Songti SC", serif'
  ctx.fillText('渡 口 花 市', 103, 137)
  ctx.fillStyle = '#482e22'
  ctx.font = 'bold 48px "Songti SC", serif'
  ctx.fillText((pick?.variant ?? '街坊的花篮') + ' · ' + guests[page.guest], 64, 657)
  ctx.font = '32px sans-serif'
  ctx.fillText([routes[page.route], arrangements[page.decoration!], flags[page.motif] + (page.dye ? '青竹染旗' : '摊旗')].join('　/　'), 64, 725, 970)
  ctx.fillStyle = accent
  ctx.font = '30px sans-serif'
  ctx.fillText(page.day + '　' + souvenir(page), 64, 805)
  ctx.textAlign = 'right'
  ctx.fillText(pick?.use ?? '春日花篮', 1034, 805)
  return png(canvas)
}
