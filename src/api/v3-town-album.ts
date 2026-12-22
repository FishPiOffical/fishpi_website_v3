import { count, invalid, label, option, row } from './town-game'
import { dishes, townStops, valleyRoutes } from './town-catalog'
import { dishIds, flavors, guestIds, type Dish, type Flavor } from './v3-town-harvest'
import { wishes } from './v3-town-pond'

export const snowFriends = ['rabbit', 'cat', 'bird'] as const
export const snowSeats = ['pond', 'yard', 'window'] as const
export const notes = ['home', 'bloom', 'friends'] as const
export const lampKinds = ['moon-foot', 'moon-cart', 'sun-foot', 'sun-cart', 'moon-guest', 'moon-host', 'sun-guest', 'sun-host'] as const
export type LampKind = typeof lampKinds[number]

export function harvestRecipe(dish: Dish, crop: Flavor) {
  return crop ? dish + '-' + crop : dish
}

export const albumRecipes = [
  ...dishIds.flatMap(dish => flavors[dish].map(crop => ({ id: harvestRecipe(dish, crop), type: 'harvest' as const, dish, crop }))),
  ...dishes.flatMap(dish => (['solo', 'joint'] as const).map(type => ({ id: type + '-' + dish, type, dish }))),
]

function day(value: unknown) {
  const date = label(value, 10)
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date))
    || new Date(date).toISOString().slice(0, 10) !== date) return invalid()
  return date
}

function spring(value: unknown) {
  const p = row(value)
  return { route: option(p.route, valleyRoutes), day: p.day === null ? null : day(p.day) }
}
function summer(value: unknown, now: number) {
  const p = row(value)
  const lamp = option(p.lamp, lampKinds)
  const wish = option(p.wish, ['', ...wishes])
  if (!!wish !== (lamp.endsWith('-host') || lamp.endsWith('-guest'))) return invalid()
  return { lamp, at: count(p.at, 1, now), wish }
}
function autumn(value: unknown) {
  const p = row(value)
  const recipe = albumRecipes.find(item => item.id === p.recipe)
  if (!recipe) return invalid()
  const guest = option(p.guest, ['', ...guestIds])
  const date = p.day === null ? null : day(p.day)
  const stars = count(p.stars, 0, 3)
  if ((recipe.type === 'harvest') !== !!guest || !!date !== !!guest || (recipe.type === 'joint') !== !!stars)
    return invalid()
  return { recipe: recipe.id, day: date, guest, stars }
}
function stamp(value: unknown) {
  const p = row(value)
  return { stop: option(p.stop, townStops), day: day(p.day) }
}

// 服务未提供、还未装订和已有画册是三种不同状态。只投影图画所需的固定编号和日期。
export function readAlbum(value: unknown, revision: number, now: number) {
  if (value === undefined || value === null) return value
  const a = row(value)
  return {
    edition: count(a.edition, 1, revision), day: day(a.day),
    snow: option(a.snow, snowFriends), seat: option(a.seat, snowSeats), note: option(a.note, notes),
    spring: a.spring === null ? null : spring(a.spring),
    summer: a.summer === null ? null : summer(a.summer, now),
    autumn: a.autumn === null ? null : autumn(a.autumn),
    stamp: a.stamp === null ? null : stamp(a.stamp),
  }
}

export type Album = NonNullable<ReturnType<typeof readAlbum>>
export type Arrangement = Omit<Album, 'edition' | 'day'>

export function bindInput(a: Arrangement) {
  return {
    snow: a.snow, seat: a.seat, note: a.note, route: a.spring?.route ?? '',
    lamp: a.summer?.lamp ?? '', lampAt: a.summer?.at ?? 0, recipe: a.autumn?.recipe ?? '', seal: a.stamp?.stop ?? '',
  }
}
