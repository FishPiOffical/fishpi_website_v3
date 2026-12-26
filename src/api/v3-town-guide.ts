import { flag, invalid, label, list, option, row } from './town-game'
import { townStops, valleyRoutes } from './town-catalog'
import { farmDay } from './v3-farm-trial'
import type { TownStop } from './v3-town'

export type GuideStops = readonly [TownStop, TownStop, TownStop]
export type GuideMark = 0 | 1 | 2
export const guideTones = ['W', 'L', 'B'] as const
export type GuideTone = typeof guideTones[number]

function stops(value: unknown): GuideStops {
  const [a, b, c] = list(value, 3, 3)
  if (new Set([a, b, c]).size !== 3) return invalid()
  return [option(a, townStops), option(b, townStops), option(c, townStops)]
}

function mark(value: unknown): GuideMark {
  return value === 0 || value === 1 || value === 2 ? value : invalid()
}

// 借阅以出发时为准。旅途中收到首张个人画页，原来的样本仍能用到这一趟结束。
function itinerary(data: Record<string, unknown>) {
  return { stops: stops(data.stops), page: option(data.page, valleyRoutes), borrowed: flag(data.borrowed) }
}

function activeTrip(value: unknown) {
  const data = row(value)
  const trip = itinerary(data)
  const marks = list(data.marks, 3).map(mark)
  if (new Set(marks).size !== marks.length) return invalid()
  if (marks.length === 3) {
    if (data.signal !== null) return invalid()
    return { ...trip, marks, signal: null, detail: mark(data.detail) }
  }
  const signal = [...label(data.signal, 3)].map(note => option(note, guideTones))
  if (signal.length !== (marks.length === 2 ? 3 : 2) || new Set(signal).size !== signal.length || data.detail !== null) return invalid()
  return { ...trip, marks, signal, detail: null }
}

export function readGuide(value: unknown, today: string, revision: number) {
  if (value === undefined) return
  const book = row(value)
  const active = book.active === null ? null : activeTrip(book.active)
  const done = list(book.done, 120).map(stops)
  const paths = new Set(done.map(path => path.join('/')))
  // 一次完整带路需要出发、三次风铃和一次寻访。缺页或错版时不把坏档显示成新进度。
  if (paths.size !== done.length || revision < done.length * 5 + (active ? 1 + active.marks.length : 0)) return invalid()
  const size = Math.min(6, done.length)
  const pages = list(book.pages, size, size).map(value => {
    const item = row(value)
    const trip = itinerary(item)
    const day = farmDay(item.day)
    if (day > today || !paths.delete(trip.stops.join('/'))) return invalid()
    return { ...trip, day, found: option(item.found, trip.stops), detail: mark(item.detail) }
  })
  return { active, done, pages }
}

export type Guide = NonNullable<ReturnType<typeof readGuide>>
export type GuideTrip = NonNullable<Guide['active']>
export type GuidePage = Guide['pages'][number]
