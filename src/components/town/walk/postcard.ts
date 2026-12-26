import { townStops, type Town } from '@/api/v3-town'
import { illustration } from '@/utils/illustration'
import { townImage } from '@/utils/townImageUrls'
import { places } from './guide'
import { landscape } from './landscape'

/** 明信片只合成小镇插画、地点和首次盖章日，不截取账号信息、宠物名或玩家页面。 */
export async function drawPostcard(season: Town['season'], night: boolean, stamps: NonNullable<Town['stamps']>) {
  const map = illustration(landscape(season, night))
  const seals = illustration(townImage('town/walk/seals.webp'))
  await Promise.all([map.decode(), seals.decode()])
  const canvas = document.createElement('canvas')
  canvas.width = 1504
  canvas.height = 1520
  const c = canvas.getContext('2d')
  if (!c) throw new Error('浏览器无法绘制明信片')
  c.fillStyle = '#fffaed'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.strokeStyle = '#a7773f'
  c.lineWidth = 2
  c.strokeRect(23, 23, 1458, 1474)
  c.drawImage(map, 44, 44, 1416, 944)
  const type = '"Songti SC", "STSong", "Noto Serif CJK SC", serif'
  c.fillStyle = '#194f3d'
  c.font = '900 68px ' + type
  c.fillText('摸鱼小镇', 72, 1090)
  c.font = '500 34px ' + type
  c.fillStyle = '#705635'
  c.fillText(night ? '两岸灯火，照着回家的路。' : '走过两座桥，带回一袖风。', 385, 1084)
  c.fillStyle = '#a0381f'
  c.font = 'bold 30px ' + type
  c.textAlign = 'right'
  c.fillText('漫游纪念  ·  ' + stamps.at(-1)!.day.replaceAll('-', '.'), 1420, 1084)
  c.setLineDash([7, 8])
  c.beginPath()
  c.moveTo(70, 1134)
  c.lineTo(1434, 1134)
  c.stroke()

  // 按实际收集顺序拓印，落款在每一枚章的下方。
  const sw = seals.naturalWidth / 3, sh = seals.naturalHeight / 2
  c.textAlign = 'center'
  for (const [i, { stop, day }] of stamps.entries()) {
    const index = townStops.indexOf(stop)
    const x = 177 + i * 230
    c.save()
    c.translate(x, 1259)
    c.rotate(i % 2 ? .08 : -.09)
    c.drawImage(seals, index % 3 * sw, Math.floor(index / 3) * sh, sw, sh, -98, -98, 196, 196)
    c.restore()
    c.fillStyle = '#473424'
    c.font = 'bold 34px ' + type
    c.fillText(places[stop].name, x, 1400)
    c.fillStyle = '#745f45'
    c.font = '25px sans-serif'
    c.fillText(day.replaceAll('-', '.'), x, 1444)
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成图片')), 'image/png')
  })
}
