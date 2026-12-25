import { count, invalid, label, list, option, row } from './town-game'
import { followRoad, roadHint } from './town-road'
import { farmDay } from './v3-farm-trial'
import type { Guest } from './v3-town-harvest'

export const bySender = {
  boat: ['lantern', 'reed', 'swallow'],
  post: ['patch', 'color', 'sequel'],
  herb: ['spring', 'glaze', 'song'],
} as const satisfies Record<Guest, readonly string[]>
const ids = Object.values(bySender).flat()
export type Letter = typeof ids[number]
export const recipients = {
  lantern: 'maker', reed: 'sailor', swallow: 'kite',
  patch: 'tailor', color: 'painter', sequel: 'teller',
  spring: 'picker', glaze: 'potter', song: 'musician',
} as const satisfies Record<Letter, string>
export type Recipient = typeof recipients[Letter]

export function senderOf(id: Letter) {
  return (Object.keys(bySender) as Guest[]).find(g => (bySender[g] as readonly Letter[]).includes(id))!
}

function vehicle(value: unknown) {
  const id = label(value, 20)
  return /^[a-z][a-z0-9-]*$/.test(id) ? id : invalid()
}

function note(item: Record<string, unknown>) {
  return { letter: option(item.letter, ids), car: item.car === '' ? '' : vehicle(item.car) }
}

function readTrip(value: unknown) {
  const data = row(value)
  const { letter, car } = note(data)
  const stamps = count(data.stamps, 0, 2)
  const banks = list(data.banks, 2, 2).map((value, i) => {
    const b = row(value)
    const bank = { entry: count(b.entry, 1, 3), exit: count(b.exit, 1, 3), tiles: label(b.tiles, 6) }
    if (!/^[0-5]{6}$/.test(bank.tiles) || (i ? bank.entry : bank.exit) !== (car ? 1 : 3)) return invalid()
    // 盖戳的半边必须真的连通，另一边必须还有解。
    const connected = followRoad(bank).connected
    if (connected !== (i < stamps) || (!connected && !roadHint(bank))) return invalid()
    return bank
  })
  const candidates = bySender[senderOf(letter)].filter(id => id !== letter).map(id => recipients[id])
  const misses: Recipient[] = list(data.misses, stamps === 2 ? 2 : 0).map(v => option(v, candidates))
  if (new Set(misses).size !== misses.length) return invalid()
  return { letter, car, stamps, banks, misses }
}

export function readPost(value: unknown, today: string, parking: Record<string, unknown> | null,
  delivery: Record<string, unknown> | null) {
  if (value === undefined) return undefined
  const data = row(value)
  const car = data.idleCar === null ? null : row(data.idleCar)
  const idleCar = car && {
    id: vehicle(car.id), name: label(car.name), paint: car.paint === '' ? '' : label(car.paint, 32),
  }
  if (idleCar && (!parking || idleCar.id === delivery?.car || (idleCar.id === parking.id && parking.parkedUntil))) return invalid()
  const seen = new Set<string>()
  const letters = list(data.letters, ids.length * 2).map(item => {
    const page = row(item)
    const { letter, car } = note(page)
    const day = farmDay(page.day)
    const key = letter + '/' + !!car
    if (day > today || seen.has(key)) return invalid()
    seen.add(key)
    return { letter, car, day }
  })
  return { idleCar, active: data.active === null ? null : readTrip(data.active), letters }
}

export type TownPost = NonNullable<ReturnType<typeof readPost>>
export type PostTrip = NonNullable<TownPost['active']>
export type Reply = TownPost['letters'][number]
