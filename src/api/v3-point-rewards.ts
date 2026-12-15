import { ApiError, request } from './http'

export const stepNames = {
  registration: '注册激活', profile: '完善昵称和简介', comment: '首次有效评论',
  article: '首次公开发布好帖', active3: '累计活跃 3 天', active7: '累计活跃 7 天',
}
type Row = Record<string, unknown>
const endpoint = '/api/v3/me/point-rewards'
const invalid = () => new ApiError('积分奖励响应不完整', 502, 'invalid_response')
function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid()
  return value as Row
}
function count(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw invalid()
  return value
}
function flag(value: unknown) {
  if (typeof value !== 'boolean') throw invalid()
  return value
}
function day(value: unknown, compact = false) {
  if (typeof value !== 'string' || !(compact ? /^\d{8}$/ : /^\d{4}-\d{2}-\d{2}$/).test(value)) throw invalid()
  const iso = compact ? value.slice(0, 4) + '-' + value.slice(4, 6) + '-' + value.slice(6) : value
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) throw invalid()
  return value
}
function professionMonth(value: unknown) {
  if (value === undefined) return null
  const item = row(value)
  if (typeof item.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(item.month)) throw invalid()
  const limit = count(item.limit)
  if (!limit) throw invalid()
  return { month: item.month, limit, earned: count(item.earned) }
}
function result(value: unknown) {
  const body = row(value)
  if (body.code !== 0) throw invalid()
  return row(body.data)
}
export async function fetchPointRewards(signal: AbortSignal) {
  const data = result(await request(endpoint, { cache: 'no-store', signal }))
  const growth = row(data.newcomer), week = row(data.professionWeek)
  if (!Array.isArray(data.days) || data.days.length !== 3 || !Array.isArray(growth.steps)) throw invalid()
  const days = data.days.map(source => {
    const item = row(source)
    const date = day(item.date, true), amount = count(item.amount), claimed = flag(item.claimed), claimable = flag(item.claimable)
    if (claimable && (claimed || amount === 0)) throw invalid()
    // 已领日期只展示真实入账。旧响应缺少明细时，不从到账额反推活跃分或兑换档位。
    const hasQuote = item.score !== undefined || item.percent !== undefined
    const quote = hasQuote ? { score: count(item.score), percent: count(item.percent) } : null
    if (quote && (!claimable || !quote.score || !quote.percent || quote.percent > 100)) throw invalid()
    return { date, amount, claimed, claimable, quote }
  })
  if (new Set(days.map(item => item.date)).size !== days.length) throw invalid()
  const eligible = flag(growth.eligible)
  const steps = growth.steps.map(source => {
    const item = row(source)
    if (typeof item.code !== 'string' || !Object.hasOwn(stepNames, item.code)) throw invalid()
    return { code: item.code as keyof typeof stepNames, amount: count(item.amount), completed: flag(item.completed), granted: flag(item.granted) }
  })
  if (steps.length !== (eligible ? Object.keys(stepNames).length : 0) || new Set(steps.map(s => s.code)).size !== steps.length) throw invalid()
  return {
    days,
    month: professionMonth(data.professionMonth),
    newcomer: { eligible, steps, earned: count(growth.earned), total: count(growth.total), activeDays: count(growth.activeDays) },
    week: { start: day(week.weekStart), end: day(week.weekEnd), days: count(week.days), target: count(week.target),
      amount: count(week.amount), granted: flag(week.granted) },
  }
}
export type PointRewards = Awaited<ReturnType<typeof fetchPointRewards>>

export async function claimPointReward(date: string, key: string) {
  const receipt = result(await request(endpoint + '/claim', {
    method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ date: day(date, true) }),
  }))
  if (receipt.date !== date || receipt.claimed !== true || count(receipt.amount) <= 0) throw invalid()
  return count(receipt.amount)
}
