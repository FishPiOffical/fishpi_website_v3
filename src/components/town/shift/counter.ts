import { dishes, type TownDish } from '@/api/v3-town'
import { guestIds, dishIds, type Dish, type Guest } from '@/api/v3-town-harvest'
import type { ActiveShift, ShiftClue } from '@/api/v3-town-shift'
import { guests, plate } from '../harvest/menu'
import { menu } from '../town'

export const stallLink = '/partners?tab=stall&from=town&back=shift'
export const roles = { runner: '跑堂', cook: '掌勺' }
export const openings = { listen: '先听要求', cook: '先选菜' }
export const invitations = {
  boat: '今晚船上来了一对新客。等我吃过，想给他们也捎一份。',
  post: '这封信绕了好远才到。我也想在摊前多坐一会儿。',
  herb: '秋天的山路铺满了桂花。今晚有能配桂花茶吃的菜吗？',
}
export const pairings = {
  'clear-cup': [
    ['两盏清秋', '一口鱼汤，一口山菇。船靠岸时，两个碗都见了底。'],
    ['月牙蘸汤', '掰一角酥饼蘸汤，再捞起来时，像一弯金月牙。'],
    ['桂雨落杯', '汤喝到一半，糕上的桂花落进了杯口。'],
  ],
  'pepper-skewer': [
    ['江灯照辣', '一串红椒像岸边一排灯笼，喝一口汤，暖意落进胃里。'],
    ['竹签敲秋', '酥饼咔嚓一声，隔壁摊的小鼓也跟着响了。'],
    ['先辣后甜', '这串鱼丸辣得人直吸气，最后一块桂花糕最受欢迎。'],
  ],
  'kelp-pot': [
    ['山海同席', '山里采的菇，海里捞的菜，今夜在小摊上坐了同桌。'],
    ['砂锅烘月', '把薄饼搁在热锅边。月亮升起来，饼也烘得酥了。'],
    ['桂香夜泊', '砂锅的热气捂暖了指尖，留一块桂花糕给晚归的人。'],
  ],
} as const
export const combos = dishes.flatMap(dish => dishIds.map((side, i) => {
  const [title, story] = pairings[dish][i]!
  return { dish, side, title, story }
}))

export type Piece = { name: string; guest?: Guest; dish?: TownDish; side?: Dish }
export const patrons: Piece[] = guestIds.map(guest => ({ name: guests[guest].short, guest }))
export const mains: Piece[] = dishes.map(dish => ({ name: menu[dish].name, dish }))
export const sides: Piece[] = dishIds.map(side => ({ name: plate(side).name, side }))
export function mainArt(dish: TownDish) {
  return '/images/partners/night-market/' + (dish === 'clear-cup' ? 'clear-cup-fishpi' : dish) + '.webp'
}

// 选择先听要求时，三位客人不动。先选菜则固定三道主菜。把挑中的第一位放在最左边。
function startAt<T>(items: T[], index: number) {
  return [...items.slice(index), ...items.slice(0, index)]
}
function place(items: Piece[], slots: string) {
  return Array.from(slots, n => items[Number(n)]!)
}
export function setting(shift: ActiveShift) {
  const { lead, pick, first } = shift
  const listen = lead === 'listen'
  const fixed = listen ? startAt(patrons, patrons.findIndex(p => p.guest === pick))
    : startAt(mains, mains.findIndex(m => m.dish === pick))
  const ready = first ? place(listen ? mains : sides, first) : []
  const movable = listen ? (first ? sides : mains) : (first ? patrons : sides)
  const task = listen ? (first ? '小食' : '主菜') : (first ? '客人' : '小食')
  return { fixed, ready, movable, task }
}

export function serving(shift: ActiveShift, slots: string) {
  const { fixed, ready, movable } = setting(shift)
  const pieces = place(movable, slots)
  return shift.lead === 'listen'
    ? { upper: fixed, lower: pieces, fixed: 'upper', ready } as const
    : { upper: pieces, lower: fixed, fixed: 'lower', ready } as const
}

export function clueText(shift: ActiveShift, { kind, a, b }: ShiftClue) {
  const { fixed, ready, movable } = setting(shift)
  const item = movable[b]!.name
  if (kind === 'left') return movable[a]!.name + '在' + item + '左边'
  if (kind === 'near') return movable[a]!.name + '和' + item + '挨着'
  const target = (ready[a] ?? fixed[a])!
  if (target.guest) return target.name + (kind === 'with' ? '想吃' : '不要') + item
  if (movable[b]!.guest) return item + '不吃' + target.name
  return target.name + (kind === 'with' ? '配' : '不配') + item
}
