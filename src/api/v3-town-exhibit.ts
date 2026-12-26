import { count, flag, invalid, list, option, row } from './town-game'
import { exhibitCovers, exhibits, townStops, type Riddle } from './town-catalog'
import { farmDay } from './v3-farm-trial'
import type { TownStop } from './v3-town'

export const farmPieces = ['supper', 'tables', 'seeds', 'shop'] as const
export const pondPieces = ['trail', 'lights'] as const
const sources = [
  ...townStops.map(stop => ('stamp-' + stop) as `stamp-${TownStop}`),
  ...farmPieces, ...pondPieces, 'window', 'album', 'shift', 'post', 'guide', 'host',
] as const
export type Piece = typeof sources[number]
export type Memory = { piece: Piece; stop: TownStop; day: string | null }

const stores = {
  supper: 'pond', tables: 'market', seeds: 'farm', shop: 'farm', trail: 'pond', lights: 'pond',
  window: 'home', album: 'home', shift: 'market', post: 'delivery', host: 'market',
} as const

function memory(item: Record<string, unknown>, today: string): Memory {
  const piece = option(item.piece, sources)
  const stop = option(item.stop, townStops)
  const day = item.day === null ? null : farmDay(item.day)
  if ((day === null) !== (piece === 'supper') || (day && day > today)) return invalid()
  // 导游留的是寻访地点，其余展品和店铺一一对应。旧开饭记录没有日期。
  if (piece !== 'guide' && (piece in stores ? stores[piece as keyof typeof stores] !== stop : piece !== 'stamp-' + stop)) return invalid()
  return { piece, day, stop }
}

function readQuestion(value: unknown): Riddle {
  const [a, b, c] = list(value, 3, 3).map(id => option(id, exhibits))
  if (!a || !b || !c || new Set([a, b, c]).size !== 3) return invalid()
  return [a, b, c]
}

function readEdition(item: Record<string, unknown>, today: string) {
  const saved = memory(item, today)
  const boundDay = farmDay(item.boundDay)
  if (boundDay > today || (saved.day && saved.day > boundDay)) return invalid()
  return { ...saved, cover: option(item.cover, exhibitCovers), question: readQuestion(item.question),
    edition: count(item.edition, 1), boundDay }
}

export function readExhibit(value: unknown, today: string, revision: number) {
  if (value === undefined) return
  const data = row(value)
  // 两件池塘回忆仅在选展品时读取池塘本人接口，不能从小镇回包补出。
  const choices = list(data.choices, 16).map(value => memory(row(value), today))
  if (new Set(choices.map(m => m.piece)).size !== choices.length
    || choices.some(m => m.piece === 'lights' || m.piece === 'trail')) return invalid()
  const current = data.active === null ? null : row(data.active)
  const active = current && { ...memory(current, today), revisited: flag(current.revisited) }
  const edition = data.edition === null ? null : readEdition(row(data.edition), today)
  if ((edition?.edition ?? 0) * 3 + (active ? active.revisited ? 2 : 1 : 0) > revision) return invalid()
  return { choices, active, edition }
}

export type Exhibit = NonNullable<ReturnType<typeof readExhibit>>
export type Edition = NonNullable<Exhibit['edition']>
