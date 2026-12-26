import type { FairPage, FlowerFair } from '@/api/v3-town-fair'
import { png, preparePaint } from '../album/paper'
import { arrangements, customer, flags, guests, illustration, keepsake, routes, souvenir, stallArt } from './fair'

// 纪念照只取已完成的一页，不印搭子姓名、订单号、地号或库存。
export async function drawMarket(page: FairPage, fair: FlowerFair) {
  const bg = illustration(page.destination)
  const friend = customer(page.guest)
  const stall = stallArt(page.crop, page.decoration, page.motif)
  const draw = await preparePaint([bg, friend, stall.flag, ...stall.layers.map(part => part.image)])
  const canvas = document.createElement('canvas')
  canvas.width = 1100
  canvas.height = 864
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持导出图片')
  const paint = draw(ctx)
  ctx.fillStyle = '#fff7e2'
  ctx.fillRect(0, 0, 1100, 864)
  paint(bg, 28, 28, 1044, 550, true)
  const pick = keepsake(fair, page.crop)
  const accent = page.dye ? '#245e50' : '#923d26'
  ctx.save()
  ctx.translate(93, 175)
  ctx.scale(.87, .87)
  for (const part of stall.layers) paint(part.image, part.x, part.y, part.w, part.h)
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.moveTo(290, 128)
  ctx.lineTo(386, 128)
  ctx.lineTo(386, 260)
  ctx.lineTo(338, 242)
  ctx.lineTo(290, 260)
  ctx.closePath()
  ctx.fill()
  ctx.save()
  ctx.beginPath()
  ctx.arc(338, 176, 35, 0, Math.PI * 2)
  ctx.clip()
  paint(stall.flag, 303, 141, 70, 70, true)
  ctx.restore()
  ctx.textAlign = 'center'
  ctx.font = 'bold 18px serif'
  ctx.fillStyle = '#ffefbb'
  ctx.fillText(flags[page.motif], 338, 232, 88)
  ctx.font = 'bold 34px "Songti SC", serif'
  ctx.fillStyle = '#5a321b'
  ctx.textBaseline = 'middle'
  ctx.fillText(pick?.variant ?? '街坊的花篮', 230, 354, 244)
  ctx.restore()
  const width = friend.columns === 4 ? 410 * 2 / 3 : 205
  paint(friend, 842 - width / 2, 139, width, 410)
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
