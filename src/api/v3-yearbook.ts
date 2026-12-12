import { ApiError, request } from './http'

const counts = [
  'activeDays',
  'longestStreak',
  'checkins',
  'articles',
  'comments',
  'breezemoons',
  'reads',
  'reactions',
  'packetsSent',
  'petTrips',
  'parkingTrips',
  'partnerTrades',
  'cultivationDays',
  'repliesReceived',
] as const
export type YearbookReport = Record<(typeof counts)[number], number> & {
  joinedAt?: number
  chatDays?: number
  chatHour?: number
  messages?: number
}
interface Schedule {
  year: 2026
  serverTime: number
  bookingAt: number
  opensAt: number
  endAt: number
}
export type Yearbook = Schedule &
  (
    | { state: 'upcoming' | 'available' | 'reserved' | 'queued' }
    | { state: 'ready'; report: YearbookReport; asOf: number }
  )
export type ReadyYearbook = Extract<Yearbook, { state: 'ready' }>

function invalid(): never {
  throw new ApiError('年报响应不完整', 502, 'invalid_response')
}
function row(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  return value as Record<string, unknown>
}
function count(n: unknown, max = Number.MAX_SAFE_INTEGER) {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0 || n > max) invalid()
  return n
}

function report(value: unknown, asOf: number) {
  const data = row(value)
  const result = {} as YearbookReport
  for (const key of counts) result[key] = count(data[key])
  if (
    result.longestStreak > result.activeDays ||
    Math.max(result.activeDays, result.checkins, result.cultivationDays) > 365
  )
    invalid()
  if (data.joinedAt !== undefined) result.joinedAt = count(data.joinedAt, asOf - 1)
  if (data.chatDays !== undefined || data.messages !== undefined || data.chatHour !== undefined) {
    result.messages = count(data.messages)
    result.chatDays = count(data.chatDays, Math.min(result.messages, 365))
    if (result.messages > 0) {
      if (!result.chatDays) invalid()
      result.chatHour = count(data.chatHour, 23)
    } else if (data.chatHour !== undefined) invalid()
  }
  return result
}
export function decodeYearbook(value: unknown): Yearbook {
  const envelope = row(value)
  const data = row(envelope.data)
  if (envelope.code !== 0 || data.year !== 2026) invalid()
  const schedule: Schedule = {
    year: 2026,
    serverTime: count(data.serverTime),
    bookingAt: count(data.bookingAt),
    opensAt: count(data.opensAt),
    endAt: count(data.endAt),
  }
  const { serverTime, bookingAt, opensAt, endAt } = schedule
  if (
    !(bookingAt > 0 && bookingAt < opensAt && opensAt < endAt && endAt === Date.parse('2027-01-01T00:00:00+08:00'))
  )
    invalid()
  const state = data.state
  if (state === 'ready' && serverTime >= opensAt) {
    const asOf = count(data.asOf, Math.min(serverTime, endAt))
    if (asOf < bookingAt) invalid()
    return { ...schedule, state, asOf, report: report(data.report, asOf) }
  }
  if (data.report !== undefined || data.asOf !== undefined) invalid()
  if (
    (state === 'upcoming' && serverTime < bookingAt) ||
    (state === 'available' && serverTime >= bookingAt) ||
    (state === 'reserved' && serverTime >= bookingAt && serverTime < opensAt) ||
    (state === 'queued' && serverTime >= opensAt)
  )
    return { ...schedule, state }
  return invalid()
}

export async function fetchYearbook(signal: AbortSignal) {
  return decodeYearbook(await request('/api/v3/me/yearbook/2026', { cache: 'no-store', signal }))
}
export async function reserveYearbook(key: string, signal: AbortSignal) {
  const response = await request<{ code: number; data?: { year?: number } }>(
    '/api/v3/me/yearbook/2026/reservation',
    {
      method: 'PUT',
      headers: { 'Idempotency-Key': key },
      cache: 'no-store',
      signal,
    },
  )
  if (response?.code !== 0 || response.data?.year !== 2026) invalid()
}
