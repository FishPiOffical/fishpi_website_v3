import type { Guest } from '@/api/v3-town-harvest'
import type { TableSeat, TableStory } from '@/api/v3-harvest-tables'
import { recipes } from './menu'

export const courses = ['头道', '主菜', '收尾'] as const
export const tableFarmPath = '/farm?from=town&back=harvest&harvestTab=tables'
export const stories = {
  swap: { no: '壹', title: '丰收换桌', clue: '给下一桌留好点名菜。', line: '船快开了，给送信的孩子也留一份吧。' },
  taste: { no: '贰', title: '新客试菜', clue: '两桌的前两道菜交错着点。', line: '邮差领了位新客来，说要把山里的苦味换成甜的。' },
  return: { no: '叁', title: '旧客回头', clue: '三道菜环环相扣，先想好收尾。', line: '还记得上次那道菜吗？又到柿子红的时候了。' },
} as const satisfies Record<TableStory, object>
export const preferences: Record<Guest, string> = { boat: '喜欢热汤', post: '爱吃酥饼', herb: '偏爱甜点' }
export const endings = {
  swap: { boat: '婆婆在船头挂起灯，邮差沿着那点亮光，赶上了末班船。', post: '邮差把最后一封信送到船头。婆婆擦了擦手，信是孙女寄来的。' },
  taste: { post: '邮差带着菜香走了。阿桂把新尝的味道记在药方背面，画了个小碗。', herb: '阿桂给邮差包了些山茶。下次送信，翻过山头就能泡上一壶。' },
  return: { herb: '阿桂把干桂花分给同桌。婆婆说，来年还在这张桌子见。', boat: '婆婆把两张小凳挪到一起。月亮升到桥上，阿桂还在听她讲渡口的旧事。' },
} as const

export function dishAt(seat: TableSeat, plot: number) {
  const item = seat.harvest.find(h => h.plot === plot)!
  // 丰收换桌允许任何真实收成，老食谱只覆盖原来九种。
  return recipes.find(meal => meal.crop === item.crop)
    ?? { name: item.name + '小碟', seasonal: item.crop }
}

export function servedDishes(seat: TableSeat, plots: number[]) {
  const dishes = new Map<string, number>()
  for (const plot of plots) {
    const { name } = dishAt(seat, plot)
    dishes.set(name, (dishes.get(name) ?? 0) + 1)
  }
  return Array.from(dishes, ([name, count]) => count === 1 ? name : name + ' × ' + count).join('、')
}

export function previousDish(memories: TableSeat[], guest: Guest) {
  const previous = guest === 'boat' ? 'swap' : 'taste'
  const memory = memories.filter(m => m.story === previous).at(-1)
  const starter = memory?.orders.find(o => o.guest === guest)?.served[0]
  return memory && starter ? dishAt(memory, starter) : undefined
}
