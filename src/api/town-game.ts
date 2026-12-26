import { ApiError, request } from './http'

export type GameArea = 'farm' | 'town' | 'town/pond'
export type GameInput = Readonly<Record<string, string | number | boolean | readonly [string, string] | readonly [string, string, string] | Readonly<Record<string, number>>>>

export function invalid(): never {
  throw new ApiError('游戏数据不完整，请重新读取', 502, 'invalid_response')
}

export function row(value: unknown) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : invalid()
}
export function list(value: unknown, max: number, min = 0): unknown[] {
  return Array.isArray(value) && value.length >= min && value.length <= max ? value : invalid()
}
export function count(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max ? value : invalid()
}
export function flag(value: unknown) { return typeof value === 'boolean' ? value : invalid() }
export function label(value: unknown, max = 128) {
  return typeof value === 'string' && value.trim() && value.length <= max ? value : invalid()
}
export function option<const T extends readonly string[]>(value: unknown, options: T): T[number] {
  return typeof value === 'string' && options.includes(value) ? value : invalid()
}

export async function gameData(area: GameArea, path = '', init: RequestInit = {}) {
  const result = await request<{ code: number; data: unknown }>('/api/v3/me/' + area + path,
    { ...init, cache: 'no-store', signal: AbortSignal.timeout(20000) })
  return result?.code === 0 ? row(result.data) : invalid()
}

export async function sendGameCommand(area: GameArea, action: string, input: GameInput, key: string) {
  if (!/^[a-z][a-z-]{1,23}$/.test(action)) throw new ApiError('未知游戏操作', 422)
  const receipt = await gameData(area, '/' + action, {
    method: 'POST', body: JSON.stringify(input),
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
  })
  if (receipt.action !== action) return invalid()
  return { action, message: label(receipt.message, 256) }
}
