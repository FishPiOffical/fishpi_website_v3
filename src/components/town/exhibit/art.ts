import type { Curio } from '@/api/town-catalog'
import { pic, type Picture } from '../album/pages'

export const ornaments: Record<Curio, Picture> = {
  pinwheel: pic('town/souvenirs', 4, 2, 0),
  basket: pic('farm/tools', 4, 2, 3),
  bamboo: pic('town/souvenirs', 4, 2, 1),
  boat: pic('town/boats', 2, 2, 3),
  mail: pic('town/boats', 2, 2, 0),
  bowl: pic('town/souvenirs', 4, 2, 2),
}

export const positions = ['左', '中', '右']
