import { ApiError, request } from './http'
import { decodeGarage, decodeSect } from './garden-showcase'
import { decodeCommission, decodeMarket } from './garden-trade'

const base = '/api/v3/me/garden'
const kinds = ['normal', 'lucky', 'festival', 'sect'] as const
export type GardenInput = Record<string, string | number | boolean>
export interface GardenPacket {
  id: string
  kind: typeof kinds[number]
  amount: number
  count: number
  fee: number
  remainingCount: number
  remainingAmount: number
  expiresAt: number
  received: number
  returned: boolean
  mine: boolean
}

function invalid(): never {
  throw new ApiError('游园数据不完整', 502, 'invalid_response')
}
function row(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid()
}
function num(value: unknown, min = 0) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min ? value : invalid()
}
function field(value: unknown, pattern = /^[A-Za-z0-9_-]{1,64}$/) {
  return typeof value === 'string' && pattern.test(value) ? value : invalid()
}
function flag(value: unknown) { return typeof value === 'boolean' ? value : invalid() }
function array(value: unknown, limit = 20): unknown[] {
  return Array.isArray(value) && value.length <= limit ? value : invalid()
}
const packetPattern = /^[a-f0-9]{32}$/
const datePattern = /^\d{4}-\d{2}-\d{2}$/

function packet(value: unknown): GardenPacket {
  const data = row(value)
  const kind = kinds.find(item => item === data.kind)
  if (!kind) return invalid()
  const amount = num(data.amount, 10), count = num(data.count, 1), fee = num(data.fee, 1)
  const remainingCount = num(data.remainingCount), remainingAmount = num(data.remainingAmount)
  const mine = flag(data.mine), returned = flag(data.returned), received = num(data.received)
  if (amount > 2000 || count > 20 || count > amount || fee !== Math.ceil(amount / 10)
    || remainingCount > count || remainingAmount < remainingCount || remainingAmount + received > amount
    || (!remainingCount && remainingAmount) || (returned && remainingCount) || (mine && received)) return invalid()
  return { id: field(data.id, packetPattern), kind, amount, count, fee, remainingCount, remainingAmount,
    mine, returned, received, expiresAt: num(data.expiresAt, 1) }
}

function envelope(value: unknown) {
  const data = row(value)
  return { serverNow: num(data.serverNow, 1), hasSect: flag(data.hasSect), claimedToday: num(data.claimedToday),
    list: array(data.list).map(packet), detail: data.detail === null ? null : packet(data.detail) }
}

function wallet(value: unknown) {
  const data = row(value)
  const days = array(data.days, 7).map(v => {
    const d = row(v)
    return { date: field(d.date, datePattern), income: num(d.income), expense: num(d.expense) }
  })
  if (days.length !== 7) return invalid()
  const sources = array(data.sources, 128).map(v => {
    const s = row(v)
    return { operation: field(s.operation), amount: num(s.amount) }
  })
  const ledger = array(data.ledger).map(v => {
    const entry = row(v)
    return { id: field(entry.id), operation: field(entry.operation), createdAt: num(entry.createdAt, 1),
      amount: num(entry.amount, Number.MIN_SAFE_INTEGER) }
  })
  return { balance: num(data.balance), serverNow: num(data.serverNow, 1), days, sources, ledger,
    page: num(data.page, 1), pageCount: num(data.pageCount), petRemaining: num(data.petRemaining),
    weekStart: field(data.weekStart, datePattern), weekIncome: num(data.weekIncome),
    bonusPaid: num(data.bonusPaid), bonusAvailable: num(data.bonusAvailable) }
}
export type GardenWallet = ReturnType<typeof wallet>
export type GardenEnvelope = ReturnType<typeof envelope>
const decoders = { wallet, envelope, commission: decodeCommission, market: decodeMarket, sect: decodeSect, garage: decodeGarage }
export type GardenTab = keyof typeof decoders
export type GardenData = { [K in GardenTab]: ReturnType<typeof decoders[K]> }

async function data(path: string, init: RequestInit) {
  const result = await request<{code: number; data: unknown}>(base + '/' + path,
    { ...init, cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (result?.code !== 0) return invalid()
  return result.data
}

export async function getGarden<K extends GardenTab>(tab: K, page = 1, id = ''): Promise<GardenData[K]> {
  if (!Object.hasOwn(decoders, tab) || !Number.isSafeInteger(page) || page < 1 || page > 100000
    || (id && (tab !== 'envelope' || !packetPattern.test(id)))) throw new ApiError('游园链接无效', 422)
  const query = new URLSearchParams({ p: String(page) })
  if (id) query.set('id', id)
  const value = decoders[tab](await data(tab + '?' + query, {}))
  if ('page' in value) {
    const actual = tab === 'wallet' ? page : Math.min(page, Math.max(1, value.pageCount))
    if (value.page !== actual) return invalid()
  }
  if ('detail' in value && (value.detail?.id ?? '') !== id) return invalid()
  return value as GardenData[K]
}

export async function writeGarden(action: string, input: GardenInput, key: string) {
  if (!/^[a-z]{3,12}-[a-z]{3,12}$/.test(action)) throw new ApiError('未知游园操作', 422)
  const receipt = row(await data(action, { method: 'POST', body: JSON.stringify(input),
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key } }))
  if (receipt.action !== action) return invalid()
  const id = field(receipt.id, action.startsWith('envelope-') ? packetPattern : undefined)
  if (input.id && input.id !== id) return invalid()
  return { action, id }
}
