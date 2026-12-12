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
interface ChatHit {
  text: string
  count: number
}
export type YearbookReport = Record<(typeof counts)[number], number> & {
  joinedAt?: number
  chatDays?: number
  chatHour?: number
  messages?: number
  chatPhrases?: ChatHit[]
  chatEmoji?: ChatHit
  chatLateAt?: number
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

function isChatEmoji(text: unknown): text is string {
  if (typeof text !== 'string' || text.length > 64) return false
  if (/^:[a-zA-Z0-9_+-]{1,60}:$/.test(text) || /^[0-9#*]\ufe0f?\u20e3$/u.test(text)) return true
  if (!/^[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u.test(text)) return false
  if (
    !/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\u{e0020}-\u{e007f}]+$/u.test(
      text,
    )
  )
    return false
  return !Intl.Segmenter || Array.from(new Intl.Segmenter().segment(text)).length === 1
}

// 口头禅可能被用户主动分享到 Markdown 聊天室，只接受可直接展示的纯文本。
function chatHighlights(data: Record<string, unknown>, result: YearbookReport, asOf: number) {
  if (data.chatPhrases === undefined && data.chatEmoji === undefined && data.chatLateAt === undefined) return
  if (!result.messages) invalid()
  if (data.chatPhrases !== undefined) {
    const list = data.chatPhrases
    if (!Array.isArray(list) || !list.length || list.length > 3) invalid()
    const phrases: ChatHit[] = []
    let remaining = result.messages
    for (const item of list) {
      const hit = row(item)
      const text = hit.text
      const n = count(hit.count, remaining)
      if (
        typeof text !== 'string' ||
        text.length > 80 ||
        [...text].length > 40 ||
        text !== text.trim() ||
        !/^[\p{L}\p{M}\p{N} ，。！？、；：…～~,.!?‘’“”「」（）()]+$/u.test(text) ||
        !/[\p{L}\p{N}]/u.test(text) ||
        /(?:\p{N} *){6}|[a-z0-9-]\.[a-z]{2,}|~~/iu.test(text) ||
        n < 2 ||
        n > (phrases.at(-1)?.count ?? remaining) ||
        phrases.some((p) => p.text === text)
      )
        invalid()
      phrases.push({ text, count: n })
      remaining -= n
    }
    result.chatPhrases = phrases
  }
  if (data.chatEmoji !== undefined) {
    const hit = row(data.chatEmoji)
    const text = hit.text
    const n = count(hit.count)
    if (!n || !isChatEmoji(text)) invalid()
    result.chatEmoji = { text, count: n }
  }
  if (data.chatLateAt !== undefined) {
    const time = count(data.chatLateAt, asOf - 1)
    const hour = (new Date(time).getUTCHours() + 8) % 24
    if (time < Date.parse('2026-01-01T00:00:00+08:00') || (hour >= 6 && hour < 22)) invalid()
    result.chatLateAt = time
  }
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
  chatHighlights(data, result, asOf)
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
