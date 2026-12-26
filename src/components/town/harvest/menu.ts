import type { Town } from '@/api/v3-town'
import type { ClassicCropId } from '@/api/v3-farm'
import { dishIds, flavors, type Banner, type Dish, type Flavor, type Guest } from '@/api/v3-town-harvest'

export const guests = {
  boat: {
    name: '摆渡婆婆', short: '婆婆', thanks: '明儿过河，记得来坐我的船。',
    hint: { soup: '江风真冷，盛碗热汤给我暖暖身吧。', bread: '船上不好拿筷子，来张烙饼吧。', cake: '孙女在渡口等我，带份甜的给她尝尝。' },
  },
  post: {
    name: '小邮差', short: '邮差', thanks: '下次捎一张远方的明信片给你！',
    hint: { soup: '送信送得口干，来碗热乎的吧。', bread: '还得赶去邻村，来块咔嚓响的饼吧！', cake: '头回独自送信，来份甜点庆祝一下！' },
  },
  herb: {
    name: '采药人阿桂', short: '阿桂', thanks: '这味道，和山下的家里一样。',
    hint: { soup: '下山路上淋了雨，想捧碗热汤慢慢喝。', bread: '明早得进山，想带点酥脆的干粮。', cake: '尝了一天苦药，想吃口甜的换换味。' },
  },
} as const satisfies Record<Guest, { name: string; short: string; thanks: string; hint: Record<Dish, string> }>

export const flags = {
  boat: { title: '渡口白莲', detail: '摆渡婆婆绣的白莲，开在每天第一趟船经过的地方。' },
  post: { title: '归燕传书', detail: '小邮差说，认得归路的燕子总能把信送到。' },
  herb: { title: '山间丹桂', detail: '阿桂把山上的桂花绣下来了。花期过去，也能闻见秋天。' },
  koi: { title: '金穗锦鲤', detail: '三种农家风味齐了。金穗低头，锦鲤跃出河面。' },
} as const satisfies Record<Banner, { title: string; detail: string }>

export const courses = { soup: '热汤', bread: '酥饼', cake: '甜点' }
const house = { soup: '香菇清汤', bread: '金酥薄饼', cake: '桂花糕' }
export const specialty = {
  lettuce: ['生菜', '翡翠生菜汤'], radish: ['萝卜', '白玉萝卜汤'], tomato: ['番茄', '番茄蛋花汤'],
  scallion: ['小葱', '葱油旋饼'], wheat: ['小麦', '芝麻麦饼'], goldrice: ['金穗稻', '金穗锅巴'],
  rice: ['水稻', '雪团子'], berry: ['草莓', '草莓糯米糍'], apple: ['苹果', '糖衣苹果'],
} as const satisfies Record<ClassicCropId, [string, string]>

export function plate(dish: Dish, crop: Flavor = '') {
  const col = flavors[dish].findIndex(id => id === crop)
  return { dish, crop, name: crop ? specialty[crop][1] : house[dish], col, row: dishIds.indexOf(dish) }
}
export type Plate = ReturnType<typeof plate>
export const recipes = dishIds.flatMap(dish => flavors[dish].map(crop => plate(dish, crop)))
export const farmPath = '/farm?from=town&back=harvest'
export function waitTime(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  if (seconds < 60) return seconds + ' 秒'
  return Math.floor(seconds / 60) + ' 分' + (seconds % 60 ? ' ' + seconds % 60 + ' 秒' : '钟')
}

export function source(state: Town, meal: Plate) {
  if (!meal.crop) return 'house'
  if (state.harvest?.pages.some(p => p.dish === meal.dish && p.crop === meal.crop)) return 'book'
  return state.farm?.goods.some(g => g.id === meal.crop && g.stock > 0) ? 'stock' : 'locked'
}
export type Tab = 'kitchen' | 'book' | 'flags' | 'regulars'
