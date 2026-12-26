import { count, flag, gameData, invalid, label, list, option, row } from './town-game'
import { decodeSupperDisplay } from './v3-farm-mix'
import { materials, monday } from './v3-farm-nursery'
import { decodeTrail } from './v3-town-trail'
import { decodeLights } from './v3-pond-lights'

export const spots = ['willow', 'bridge', 'lotus'] as const
export const colors = ['moon', 'sun'] as const
export const wishes = ['wind', 'harvest', 'dream'] as const
export type LampColor = typeof colors[number]
export type Wish = typeof wishes[number]
export type Spot = typeof spots[number]

function text(value: unknown, max: number) {
  return value === '' ? '' : label(value, max)
}
function userId(value: unknown) {
  const id = label(value, 19)
  return /^[1-9][0-9]{0,18}$/.test(id) ? id : invalid()
}
function distinct(keys: string[]) {
  if (keys.length !== new Set(keys).size) invalid()
}

function decor(item: Record<string, unknown>) {
  return {
    placed: option(item.placed, ['', ...colors]), bank: option(item.bank, ['willow', 'lotus']),
    stall: option(item.stall, ['', ...colors]),
  }
}

function route(item: Record<string, unknown>) {
  const car = text(item.car, 20), carName = text(item.carName, 128)
  if (!!car !== !!carName) return invalid()
  return { color: option(item.color, colors), car, carName }
}

function offer(value: unknown, now: number) {
  if (value === null) return null
  const data = row(value)
  if (!flag(data.active)) return { active: false as const }
  return { active: true as const, name: label(data.name, 256), expiresAt: count(data.expiresAt, now + 1) }
}

function draft(value: unknown, now: number) {
  if (value === null) return null
  const d = row(value)
  const result = { ...route(d), readyAt: count(d.readyAt, 1), returned: flag(d.returned), offer: offer(d.offer, now) }
  if (result.offer && (result.returned || result.readyAt > now)) return invalid()
  return result
}

function scenery(value: unknown, contributed: boolean) {
  function month(id: unknown) {
    const m = label(id, 7)
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : invalid()
  }
  const s = row(value)
  const current = month(s.month)
  const choice = option(s.choice, ['', 'flowers', 'lanterns'])
  const months = list(s.months, 12).map(item => {
    const m = row(item)
    const flowers = count(m.flowers), lanterns = count(m.lanterns)
    if (!flowers && !lanterns) return invalid()
    return { month: month(m.month), flowers, lanterns }
  })
  if ((choice && !contributed) || months.some((m, i) => m.month > current || (i && m.month >= months[i - 1]!.month))) return invalid()
  return { week: monday(s.week), month: current, choice, months }
}

function progress(value: unknown, now: number) {
  const f = row(value)
  const goals = list(f.goals, 3, 3).map(v => count(v, 1))
  const total = count(f.total)
  const stage = count(f.stage, 0, 3)
  const contributed = flag(f.contributed)
  if (goals.some((v, i) => i > 0 && goals[i - 1]! >= v) || stage !== goals.filter(n => n <= total).length) return invalid()
  return { goals, total, stage, contributed, thisWeek: count(f.thisWeek, contributed ? 1 : 0, total),
    ...(f.scenery === undefined ? {} : { scenery: scenery(f.scenery, contributed) }),
    nextWeek: count(f.nextWeek, now + 1) }
}

export function decodePond(value: unknown) {
  const s = row(value)
  const serverNow = count(s.serverNow, 1)
  const car = s.car === null ? null : row(s.car)
  const picked = list(s.spots, 3).map(v => option(v, spots))
  const lamps = list(s.lamps, 4).map(v => {
    const item = row(v)
    return { ...route(item), at: count(item.at, 1) }
  })
  const memories = list(s.memories, 4).map(v => {
    const item = row(v)
    return { color: option(item.color, colors), role: option(item.role, ['host', 'guest']),
      wish: option(item.wish, wishes), at: count(item.at, 1) }
  })
  distinct(picked)
  distinct(lamps.map(l => l.color + !!l.car))
  distinct(memories.map(m => m.role + m.color))
  const display = decor(s)
  const making = draft(s.draft, serverNow)
  const ferry = progress(s.ferry, serverNow)
  if ((display.placed && !lamps.some(l => l.color === display.placed))
    || (display.stall && !memories.some(m => m.role === 'host' && m.color === display.stall))
    || ((making || lamps.length) && picked.length !== spots.length)) return invalid()
  return {
    revision: count(s.revision), serverNow, nextDay: count(s.nextDay, serverNow + 1),
    visits: flag(s.visits), pattern: flag(s.pattern), spots: picked, dryMs: count(s.dryMs, 1),
    car: car && { id: label(car.id, 20), name: label(car.name), paint: text(car.paint, 32) },
    ...(s.lights === undefined ? {} : { lights: decodeLights(s.lights) }),
    ...(s.trail === undefined ? {} : { trail: decodeTrail(s.trail) }),
    ...(s.craft === undefined ? {} : { craft: option(s.craft, ['', ...materials]) }),
    ...(s.supper === undefined ? {} : { supper: decodeSupperDisplay(s.supper) }),
    ...display, lamps, memories, draft: making, ferry, contributions: count(s.contributions, ferry.contributed ? 1 : 0, ferry.total),
  }
}

export function decodePondFriends(value: unknown, page: number, peerId?: string) {
  const s = row(value)
  const items = list(s.items, 6).map(v => {
    const item = row(v)
    const wave = item.wave === null ? null : row(item.wave)
    const invite = item.invite === null ? null : row(item.invite)
    return {
      id: userId(item.id), name: label(item.name, 256), ...decor(item),
      canInvite: flag(item.canInvite), canWave: flag(item.canWave),
      wave: wave && { wish: option(wave.wish, wishes), expiresAt: count(wave.expiresAt, 1) },
      invite: invite && { color: option(invite.color, colors), ticket: count(invite.ticket, 1),
        wish: option(invite.wish, wishes), expiresAt: count(invite.expiresAt, 1) },
    }
  })
  distinct(items.map(item => item.id))
  const more = flag(s.more)
  if (count(s.page, 1) !== page || (more && items.length !== 6)
    || (peerId && (more || items.length !== 1 || items[0]?.id !== peerId))) return invalid()
  return { page, more, items }
}

export type Pond = ReturnType<typeof decodePond>
export type PondFriends = ReturnType<typeof decodePondFriends>
export type PondFriend = PondFriends['items'][number]

export async function getPond() {
  return decodePond(await gameData('town/pond'))
}
export async function getPondFriends(page: number, peerId?: string) {
  const params = new URLSearchParams({ p: String(count(page, 1, 100000)) })
  if (peerId !== undefined) {
    if (page !== 1) return invalid()
    params.set('peerId', userId(peerId))
  }
  return decodePondFriends(await gameData('town/pond', '/friends?' + params), page, peerId)
}
