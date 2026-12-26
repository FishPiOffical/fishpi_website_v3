import { imageThumbnail } from '@/utils/avatar'
import type { Curio } from '@/api/town-catalog'
import { pic, spriteStyle, type Picture } from '../picture'

export const ornaments: Record<Curio, Picture> = {
  pinwheel: pic('town/souvenirs', 4, 2, 0),
  basket: pic('farm/tools', 4, 2, 3),
  bamboo: pic('town/souvenirs', 4, 2, 1),
  boat: pic('town/boats', 2, 2, 3),
  mail: pic('town/boats', 2, 2, 0),
  bowl: pic('town/souvenirs', 4, 2, 2),
}

// 只缩小整张图集，保持分格和留白。小图与普通屏展台共用请求，高清展台和导出仍用原图。
export function ornamentStyle(id: Curio, shelf = false) {
  const p = ornaments[id]
  const preview = imageThumbnail(p.src, 64 * p.columns)
  return spriteStyle(shelf ? { ...p, preview } : { ...p, src: preview })
}

export const positions = ['左', '中', '右']
