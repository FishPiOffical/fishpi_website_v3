import { ApiError, request } from './http'

export const limitedProductIds = ['night-voyage', 'aquarium', 'moonrise', 'lighthouse'] as const
export type LimitedProductId = typeof limitedProductIds[number]
export interface LimitedProduct {
  productId: LimitedProductId
  name: string
  price: number
  days: number
  revision: number
  owned: boolean
  equipped: boolean
  expiresAt: number
}
export interface Lighthouse {
  userId: string
  userName: string
  userNickname: string
  expiresAt: number
}
export interface LimitedInventory {
  serverNow: number
  balance: number
  list: LimitedProduct[]
  lighthouse: Lighthouse | null
}
export type LimitedCommand =
  | { kind: 'buy'; productId: LimitedProductId; revision: number; price: number; key: string }
  | { kind: 'wear'; productId: Exclude<LimitedProductId, 'lighthouse'>; equipped: boolean; key: string }

const invalid = () => new ApiError('限定外观响应无效', 502, 'invalid_response')
function row(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid()
  return value as Record<string, unknown>
}
function amount(value: unknown, min = 1) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > 2147483647) throw invalid()
  return value
}
function timestamp(value: unknown, allowZero = false) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < (allowZero ? 0 : 1) || value > 8.64e15) throw invalid()
  return value
}
function label(value: unknown) {
  if (typeof value !== 'string' || value.length > 128) throw invalid()
  return value
}

export function decodeLighthouse(value: unknown): Lighthouse | null {
  if (value === null) return null
  const sponsor = row(value)
  const userId = label(sponsor.userId), userName = label(sponsor.userName), userNickname = label(sponsor.userNickname)
  // 账号不可公开时仍占用赞助席位。只允许整组身份字段同时留空。
  if (userId ? !/^[1-9]\d{0,18}$/.test(userId) || !userName : userName || userNickname) throw invalid()
  return { userId, userName, userNickname, expiresAt: timestamp(sponsor.expiresAt) }
}

function product(value: unknown): LimitedProduct {
  const item = row(value)
  const productId = limitedProductIds.find(id => id === item.productId)
  const name = label(item.name)
  if (!productId || !name.trim() || typeof item.owned !== 'boolean' || typeof item.equipped !== 'boolean') throw invalid()
  const days = amount(item.days, 0), expiresAt = timestamp(item.expiresAt, true)
  if ((productId === 'moonrise') !== (days === 0) || (!days && expiresAt) || (item.equipped && !item.owned)) throw invalid()
  return {
    productId, name, days, expiresAt, price: amount(item.price), revision: amount(item.revision),
    owned: item.owned, equipped: item.equipped,
  }
}

async function data(path: string, init: RequestInit) {
  const body = row(await request('/api/v3/me/limited-' + path, init))
  if (body.code !== 0) throw invalid()
  return row(body.data)
}

export async function readLimitedShop(signal: AbortSignal): Promise<LimitedInventory> {
  const inventory = await data('shop', { cache: 'no-store', signal })
  if (!Array.isArray(inventory.list) || inventory.list.length !== limitedProductIds.length) throw invalid()
  const list = inventory.list.map(product)
  if (new Set(list.map(item => item.productId)).size !== list.length) throw invalid()
  const serverNow = timestamp(inventory.serverNow)
  const lighthouse = decodeLighthouse(inventory.lighthouse)
  if (lighthouse && lighthouse.expiresAt <= serverNow) throw invalid()
  for (const item of list) {
    if (item.days && item.owned !== (item.expiresAt > serverNow)) throw invalid()
    if (item.productId === 'lighthouse' && item.owned && item.expiresAt !== lighthouse?.expiresAt) throw invalid()
  }
  return { list, serverNow, balance: amount(inventory.balance, -2147483648), lighthouse }
}

export async function executeLimitedShop(command: LimitedCommand) {
  const { productId, key } = command
  const purchase = command.kind === 'buy'
  const payload = purchase ? { productId, revision: command.revision } : { productId, equipped: command.equipped }
  const receipt = await data(purchase ? 'purchases' : 'equipment', {
    method: purchase ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(payload),
  })
  if (receipt.productId !== productId) throw invalid()
  if (purchase) {
    const expiresAt = timestamp(receipt.expiresAt, true)
    if (!/^[1-9]\d{0,18}$/.test(label(receipt.id)) || amount(receipt.paidPoints) !== command.price || (productId === 'moonrise') !== (expiresAt === 0)) throw invalid()
  } else if (receipt.equipped !== command.equipped) throw invalid()
}
