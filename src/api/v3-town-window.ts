import { invalid, label, list, option, row } from './town-game'
import { townStops } from './town-catalog'
import { tableGuests, tableStories } from './v3-harvest-tables'
import { trailRoutes, trailStories } from './v3-town-trail'

export const ribbons = ['wheat', 'wave', 'lantern'] as const
export type Ribbon = typeof ribbons[number]
export const windowNotes = ['thanks', 'invite'] as const
export type WindowNote = typeof windowNotes[number]
export const windStops = ['farm', 'valley', 'delivery', 'pond', 'market'] as const
export type WindStop = typeof windStops[number]
const soundAt = { farm: 'wheel', valley: 'leaves', delivery: 'hooves', pond: 'oar', market: 'wok' } as const
const sounds = Object.values(soundAt)
export type WindSound = typeof sounds[number]
const destinations = ['pond', 'delivery', 'valley'] as const
export type LetterStop = typeof destinations[number]

// 只把约定中的编号转换成本地插画。显示过的旧展品不依赖今天的菜单、宠物或桌次。
const menus = (['takeout', 'table'] as const).flatMap(route => [1, 2, 3].map(round =>
  ({ id: 'supper-' + route + '-' + round, source: 'supper', route, round } as const)))
const pieces = [
  ...townStops.map(stop => ({ id: 'stamp-' + stop, source: 'stamp', stop } as const)),
  ...menus,
  ...trailStories.flatMap(story => trailRoutes.flatMap(route => [false, true].map(pet => ({
    id: 'trail-' + story + '-' + route + (pet ? '-pet' : '-walk'), source: 'trail', story, route, pet,
  } as const)))),
  ...tableStories.flatMap(story => tableGuests[story].map(guest => ({
    id: 'tables-' + story + '-' + guest, source: 'tables', story, guest,
  } as const))),
]
export type WindowPiece = typeof pieces[number]
export function windowPiece(id: unknown) {
  return pieces.find(piece => piece.id === id) ?? invalid()
}

function day(value: unknown, today: string) {
  const date = label(value, 10)
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date))
    || new Date(date).toISOString().slice(0, 10) !== date || date > today) return invalid()
  return date
}
function distinct<T>(values: T[]) {
  return new Set(values).size === values.length ? values : invalid()
}
function exhibit(data: Record<string, unknown>, today: string) {
  const piece = windowPiece(data.piece)
  const fromDay = piece.source === 'supper' ? option(data.fromDay, ['']) : day(data.fromDay, today)
  const steps = distinct(list(data.steps, 3).map(stop => option(stop, windStops)))
  const end = steps.length === 3 ? option(steps[2], destinations) : null
  return { piece, fromDay, ribbon: option(data.ribbon, ribbons), steps, end }
}
function journey(value: unknown, today: string) {
  const active = row(value)
  const current = exhibit(active, today)
  const n = [1, 2, 1, 0][current.steps.length]!
  const choices = distinct(list(active.sounds, n, n).map(sound => option(sound, sounds)))
  // 路线由服务端给出。指到已走过的禁用路牌，或终点没有收画人，都会让玩家无法继续。
  if (current.steps.some(stop => choices.includes(soundAt[stop]))
    || (current.steps.length === 2 && !destinations.some(stop => soundAt[stop] === choices[0]))) return invalid()
  const miss = active.miss === '' ? '' as const : option(active.miss, choices)
  return { ...current, sounds: choices, miss }
}
export function readWindow(value: unknown, today: string, farm: boolean) {
  // 旧服务缺整个字段时不显示入口。已有字段损坏时不能伪装成首次布展。
  if (value === undefined) return
  const data = row(value)
  const suppers = list(data.suppers, farm ? 2 : 0).map(id => menus.find(m => m.id === id) ?? invalid())
  distinct(suppers.map(m => m.route))
  const active = data.active === null ? null : journey(data.active, today)
  const letters = list(data.letters, 6).map(value => {
    const entry = row(value)
    const sent = day(entry.day, today)
    const delivered = exhibit(entry, sent)
    if (!delivered.end) return invalid()
    return { ...delivered, end: delivered.end, note: option(entry.note, windowNotes), day: sent }
  })
  distinct(letters.map(l => l.end + '/' + l.note))
  if (letters.some((l, i) => i && letters[i - 1]!.day > l.day)) return invalid()
  return { suppers, active, letters }
}
export type WindowState = NonNullable<ReturnType<typeof readWindow>>
export type WindWalk = NonNullable<WindowState['active']>
export type WindowLetter = WindowState['letters'][number]
export type Memory = Pick<WindWalk, 'piece' | 'fromDay'>
