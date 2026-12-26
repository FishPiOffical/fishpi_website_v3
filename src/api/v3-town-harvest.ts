import { count, invalid, label, list, option, row } from './town-game'
import type { ClassicCropId } from './v3-farm'
import { readTables } from './v3-harvest-tables'

export const guestIds = ['boat', 'post', 'herb'] as const
export const bannerIds = [...guestIds, 'koi'] as const
export const dishIds = ['soup', 'bread', 'cake'] as const
export type Guest = typeof guestIds[number]
export type Banner = typeof bannerIds[number]
export type Dish = typeof dishIds[number]
export type Flavor = ClassicCropId | ''
export const flavors = {
  soup: ['', 'lettuce', 'radish', 'tomato'],
  bread: ['', 'scallion', 'wheat', 'goldrice'],
  cake: ['', 'rice', 'berry', 'apple'],
} as const satisfies Record<Dish, readonly Flavor[]>

function page(value: unknown) {
  const p = row(value)
  const day = label(p.day, 10)
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))
    || new Date(day).toISOString().slice(0, 10) !== day) return invalid()
  const dish = option(p.dish, dishIds)
  return { day, dish, guest: option(p.guest, guestIds), crop: option(p.crop, flavors[dish]) }
}

function shift(value: unknown, now: number, cartMs: number, carMs: number) {
  if (value === null) return null
  const s = row(value)
  const openedAt = count(s.openedAt, 1, now)
  const car = s.car === '' ? '' : label(s.car, 20)
  let waiting = false
  const orders = list(s.orders, 3, 3).map((entry, i) => {
    const o = row(entry)
    const guest = option(o.guest, guestIds)
    const dish = option(o.dish, dishIds)
    const readyAt = count(o.readyAt, 1)
    if (readyAt !== openedAt + i * (car ? carMs : cartMs)) return invalid()
    // 空串是已经上过的家常菜。null 才是还在等的客人，不能跳过前一位。
    const crop = o.crop === null ? null : option(o.crop, flavors[dish])
    if (crop === null) waiting = true
    else if (waiting || readyAt > now) return invalid()
    return { guest, dish, readyAt, crop }
  })
  if (new Set(orders.map(o => o.guest)).size !== 3 || new Set(orders.map(o => o.dish)).size !== 3) return invalid()
  return { openedAt, car, orders }
}

export function readHarvest(value: unknown, now: number, farm: Parameters<typeof readTables>[1], day: string) {
  // 旧服务没有第三章。隐藏开摊入口，不能默认成能写入的新存档。
  if (value === undefined) return undefined
  const h = row(value)
  const cartMs = count(h.cartMs, 1)
  const carMs = count(h.carMs, 1, cartMs)
  const rounds = count(h.rounds)
  const pages = list(h.pages, 12).map(page)
  const banners = list(h.banners, 4).map(b => option(b, bannerIds))
  const banner = option(h.banner, ['', ...bannerIds])
  const current = shift(h.shift, now, cartMs, carMs)
  const served = current?.orders.filter(o => o.crop !== null) ?? []
  if (new Set(pages.map(p => p.dish + ':' + p.crop)).size !== pages.length
    || new Set(banners).size !== banners.length || (banner && !banners.includes(banner))
    || (rounds > 0 ? !current || pages.length < 3 : served.length === 3 || pages.length !== served.length)
    || served.some(o => !pages.some(p => p.dish === o.dish && p.crop === o.crop && (rounds || p.guest === o.guest)))
    || guestIds.some(g => banners.includes(g) !== (rounds > 0 || served.some(o => o.guest === g)))
    || banners.includes('koi') !== dishIds.every(d => pages.some(p => p.dish === d && p.crop))) return invalid()
  return { rounds, cartMs, carMs, banner, banners, pages, shift: current,
    ...(h.tables === undefined ? {} : { tables: readTables(h.tables, farm, day) }) }
}

export type Harvest = NonNullable<ReturnType<typeof readHarvest>>
export type GuestOrder = NonNullable<Harvest['shift']>['orders'][number]
export function nextGuest(h?: Harvest) {
  return h?.shift?.orders.find(o => o.crop === null)
}

export function guestReady(h: Harvest | undefined, now: number) {
  const guest = nextGuest(h)
  return !!guest && guest.readyAt <= now
}
