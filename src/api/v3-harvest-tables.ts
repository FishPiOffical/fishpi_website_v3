import { count, invalid, label, list, option, row } from './town-game'
import { cropIds, type CropId } from './v3-farm-mix'
import type { Guest } from './v3-town-harvest'

export const tableStories = ['swap', 'taste', 'return'] as const
export type TableStory = typeof tableStories[number]
export const tableGuests = {
  swap: ['boat', 'post'], taste: ['post', 'herb'], return: ['herb', 'boat'],
} as const satisfies Record<TableStory, readonly [Guest, Guest]>

function distinct<T>(values: T[]) {
  if (new Set(values).size !== values.length) return invalid()
  return values
}

export function readTablePrep(value: unknown, plots: number) {
  if (value === null) return null
  if (!plots) return invalid()
  const prep = row(value)
  return {
    story: option(prep.story, tableStories),
    plots: distinct(list(prep.plots, 6).map(plot => count(plot, 1, plots))),
  }
}

type Farm = { plots: number; goods: { id: CropId; name: string }[] }
export type TableOrder = { guest: Guest; courses: number[][]; served: number[] }

// 固定已端出的地号和本地试排，从两桌的点菜单里找一条能把六份用完的路。至多 2^6 种。
export function tableSolution(orders: TableOrder[], draft: number[] = []): number[] | undefined {
  if (orders.length !== 2) return
  const served = orders.flatMap(o => o.served)
  const courses = orders.flatMap(o => o.courses)
  const picked = [...served, ...draft]
  if (picked.length > courses.length || new Set(picked).size !== picked.length
    || picked.some((n, i) => !courses[i]?.includes(n))) return
  function fill(): boolean {
    if (picked.length === courses.length) return true
    for (const n of courses[picked.length]!) {
      if (picked.includes(n)) continue
      picked.push(n)
      if (fill()) return true
      picked.pop()
    }
    return false
  }
  if (fill()) return picked.slice(served.length)
}

function readSeat(value: unknown, farm: Farm | null, finished: boolean) {
  if (!farm) return invalid()
  const seat = row(value)
  const story = option(seat.story, tableStories)
  const allowed = farm.goods.map(g => g.id)
  const harvest = list(seat.harvest, 6).map(item => {
    const entry = row(item)
    const crop = option(entry.crop, allowed)
    return { plot: count(entry.plot, 1, farm.plots), crop,
      ...(cropIds.some(id => id === crop) ? {} : { name: farm!.goods.find(g => g.id === crop)!.name }) }
  })
  const plots = distinct(harvest.map(h => h.plot))
  function picked(item: unknown) {
    const plot = count(item, 1, 24)
    return plots.includes(plot) ? plot : invalid()
  }
  const orders: TableOrder[] = list(seat.orders, 2).map(item => {
    const order = row(item)
    const courses = list(order.courses, 3, 3).map(c => distinct(list(c, 2, 1).map(picked)))
    const served = list(order.served, 3).map(picked)
    if (served.length !== 3 && served.length !== 0) return invalid()
    return { guest: option(order.guest, tableGuests[story]), courses, served }
  })
  if (orders.length) {
    if (harvest.length !== 6 || orders.length !== 2 || orders[0]!.guest === orders[1]!.guest
      || !tableSolution(orders) || !!orders[1]!.served.length !== finished
      || (finished && !orders[0]!.served.length)) return invalid()
  } else if (finished) return invalid()
  return { story, harvest, orders }
}

export function readTables(value: unknown, farm: Farm | null, today: string) {
  const tables = row(value)
  const active = tables.active === null ? null : readSeat(tables.active, farm, false)
  const memories = list(tables.memories, 6).map(item => {
    const day = label(row(item).day, 10)
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))
      || new Date(day).toISOString().slice(0, 10) !== day || day > today) return invalid()
    return { ...readSeat(item, farm, true), day }
  })
  distinct(memories.map(m => m.story + '/' + m.orders[0]!.guest))
  // 重玩会把旧纪念挪到末尾，不能靠数组顺序判定解锁。
  const unlocked = tableStories.findIndex(story => !memories.some(m => m.story === story))
  if (unlocked >= 0 && (memories.some(m => tableStories.indexOf(m.story) > unlocked)
    || (active && tableStories.indexOf(active.story) > unlocked))) return invalid()
  return { active, memories }
}

export type HarvestTables = ReturnType<typeof readTables>
export type TableSeat = NonNullable<HarvestTables['active']>
export type TableMemory = HarvestTables['memories'][number]
