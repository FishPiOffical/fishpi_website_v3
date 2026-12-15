import { ApiError } from './http'

export interface GardenMaterial {
  id: string
  name: string
  quantity: number
  place: string
  fee: number
  min: number
  max: number
}

export interface GardenTrade {
  id: string
  itemId: string
  quantity: number
  price: number
  payout: number
  mine: boolean
  assigned: boolean
  ready: boolean
  expiresAt: number
  state: 'open' | 'accepted' | 'done' | 'cancelled'
}

export interface GardenMarket {
  hasPet: boolean
  materials: GardenMaterial[]
  orders: GardenTrade[]
  mine: GardenTrade[]
  page: number
  pageCount: number
}

export interface GardenCommission extends GardenMarket {
  doneToday: number
  earnedWeek: number
}

function invalid(): never {
  throw new ApiError('游园交易数据格式异常，请重新读取', 502, 'invalid_response')
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid()
}

function number(value: unknown, min = 0) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min ? value : invalid()
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : invalid()
}

function flag(value: unknown) {
  return typeof value === 'boolean' ? value : invalid()
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : invalid()
}

function material(value: unknown): GardenMaterial {
  const m = record(value)
  const min = number(m.min, 1)
  return {
    id: text(m.id), name: text(m.name), quantity: number(m.quantity), place: text(m.place),
    fee: number(m.fee, 1), min, max: number(m.max, min),
  }
}

function decodeBoard(value: unknown, commission: boolean): GardenMarket {
  const board = record(value)
  const materials = list(board.materials).map(material)
  const catalog = new Set(materials.map(m => m.id))
  if (catalog.size !== materials.length) invalid()
  const ids = new Set<string>()
  const order = (value: unknown, personal: boolean): GardenTrade => {
    const row = record(value)
    const id = text(row.id), itemId = text(row.itemId)
    if (!/^[1-9][0-9]{0,18}$/.test(id) || ids.has(id) || !catalog.has(itemId)) invalid()
    ids.add(id)
    const state = row.state
    if (state !== 'open' && state !== 'accepted' && state !== 'done' && state !== 'cancelled') invalid()
    const quantity = number(row.quantity, 1), price = number(row.price, 1), payout = number(row.payout, 1)
    const mine = flag(row.mine), assigned = flag(row.assigned), ready = flag(row.ready), expiresAt = number(row.expiresAt)
    if (mine && assigned || personal !== (mine || assigned) || payout > price) invalid()
    if (!personal && state !== 'open' || state === 'open' && assigned) invalid()
    if (state === 'accepted' && (!commission || !expiresAt)) invalid()
    if (ready && (!assigned || state !== 'accepted')) invalid()
    return { id, itemId, quantity, price, payout, mine, assigned, ready, expiresAt, state }
  }
  const orders = list(board.orders).map(item => order(item, false))
  const mine = list(board.mine).map(item => order(item, true))
  const page = number(board.page, 1), pageCount = number(board.pageCount)
  if (page > Math.max(1, pageCount) || (pageCount === 0) !== (orders.length === 0)) invalid()
  return { hasPet: flag(board.hasPet), materials, orders, mine, page, pageCount }
}

export function decodeCommission(value: unknown): GardenCommission {
  const board = record(value)
  return { ...decodeBoard(board, true), doneToday: number(board.doneToday), earnedWeek: number(board.earnedWeek) }
}

export function decodeMarket(value: unknown): GardenMarket {
  return decodeBoard(value, false)
}
