import { invalid, list, option, row } from './town-game'
import { dishes } from './town-catalog'
import { dishIds, guestIds, type Guest } from './v3-town-harvest'
import { farmDay } from './v3-farm-trial'

export const hostGroups = ['street', ...guestIds] as const
export type HostGroup = typeof hostGroups[number]
const hostDishes = [...dishIds, ...dishes] as const
export type HostDish = typeof hostDishes[number]
export type HostMenu = readonly [HostDish, HostDish, HostDish]
export type HostOrder = readonly [Guest, Guest, Guest]

// 菜单始终按婆婆、邮差、阿桂记。出餐顺序单独保存，调换顺序不能调换各人的菜。
export const hostPairs = {
  hot: ['soup', 'kelp-pot'],
  dry: ['bread', 'pepper-skewer'],
  light: ['cake', 'clear-cup'],
} as const satisfies Record<string, readonly [HostDish, HostDish]>
export type Taste = keyof typeof hostPairs
export const hostRules = {
  street: { tastes: { boat: 'hot', post: 'dry', herb: 'light' }, before: 'boat', after: 'post' },
  boat: { tastes: { boat: 'dry', post: 'light', herb: 'hot' }, before: 'boat', after: 'herb' },
  post: { tastes: { boat: 'light', post: 'hot', herb: 'dry' }, before: 'post', after: 'boat' },
  herb: { tastes: { boat: 'dry', post: 'hot', herb: 'light' }, before: 'herb', after: 'post' },
} as const satisfies Record<HostGroup, { tastes: Record<Guest, Taste>; before: Guest; after: Guest }>

export function servesTaste(group: HostGroup, guest: Guest, dish: HostDish) {
  return hostPairs[hostRules[group].tastes[guest]].some(d => d === dish)
}
export function mixedMenu(menu: HostMenu) {
  return menu.some(d => dishIds.some(id => id === d)) && menu.some(d => dishes.some(id => id === d))
}
export function servesInOrder(group: HostGroup, order: HostOrder) {
  const { before, after } = hostRules[group]
  return order.indexOf(before) < order.indexOf(after)
}

function trio<const T extends readonly string[]>(value: unknown, choices: T) {
  const [a, b, c] = list(value, 3, 3)
  if (new Set([a, b, c]).size !== 3) return invalid()
  return [option(a, choices), option(b, choices), option(c, choices)] as const
}

function table(entry: Record<string, unknown>, known: Guest[]) {
  const group = option(entry.group, ['street', ...known])
  const menu = entry.menu === null ? null : trio(entry.menu, hostDishes)
  const order = entry.order === null ? null : trio(entry.order, guestIds)
  if (menu && (!mixedMenu(menu) || guestIds.some((guest, i) => !servesTaste(group, guest, menu[i]!)))) return invalid()
  if (order && (!menu || !servesInOrder(group, order))) return invalid()
  return { group, menu, order }
}

export function readHost(value: unknown, today: string, revision: number) {
  if (value === undefined) return
  const book = row(value)
  // 旧招牌可能被另一次换班替换。已开席和留过手记的客人仍以服务端的熟客名单为准。
  const known = list(book.known, 3).map(id => option(id, guestIds))
  if (known.some((id, i) => i > 0 && guestIds.indexOf(id) <= guestIds.indexOf(known[i - 1]!))) return invalid()
  const active = book.active === null ? null : table(row(book.active), known)
  const seen = new Set<string>()
  let previous = ''
  const pages = list(book.pages, 12).map(value => {
    const p = row(value)
    const { group, menu, order } = table(p, known)
    const guest = option(p.guest, guestIds)
    const dish = option(p.dish, hostDishes)
    const day = farmDay(p.day)
    const key = group + '/' + guest
    if (!menu || !order || order[1] !== guest || !servesTaste(group, guest, dish)
      || dish === menu[guestIds.indexOf(guest)] || day < previous || day > today || seen.has(key)) return invalid()
    previous = day
    seen.add(key)
    return { group, menu, order, guest, dish, day }
  })
  const steps = !active ? 0 : active.order ? 3 : active.menu ? 2 : 1
  if (revision < pages.length * 4 + steps) return invalid()
  return { known, active, pages }
}

export type Host = NonNullable<ReturnType<typeof readHost>>
export type HostActive = NonNullable<Host['active']>
export type HostPage = Host['pages'][number]
