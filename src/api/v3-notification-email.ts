import { ApiError, request } from './http'

export const notificationEmailTypes = { replies: '帖子和评论收到回复', mentions: '帖子、评论或聊天室有人 @ 我', messages: '收到私信' } as const
export type NotificationEmailTypes = Record<keyof typeof notificationEmailTypes, boolean>
export type NotificationEmailSettings = NotificationEmailTypes & { emailAvailable: boolean; verified: boolean }

const path = '/api/v3/me/settings/notification-email'
const invalid = () => new ApiError('邮件提醒响应格式不正确', 502)

async function data(endpoint: string, init: RequestInit): Promise<Record<string, unknown>> {
  const result = await request<{ code: number; data: Record<string, unknown> }>(endpoint, { cache: 'no-store', ...init })
  if (result?.code !== 0 || !result.data || typeof result.data !== 'object' || Array.isArray(result.data)) throw invalid()
  return result.data
}

function settings(result: Record<string, unknown>): NotificationEmailSettings {
  const { emailAvailable, verified, replies, mentions, messages } = result
  if (typeof emailAvailable !== 'boolean' || typeof verified !== 'boolean' || typeof replies !== 'boolean' ||
    typeof mentions !== 'boolean' || typeof messages !== 'boolean' || verified && !emailAvailable ||
    !verified && (replies || mentions || messages)) throw invalid()
  return { emailAvailable, verified, replies, mentions, messages }
}

function write(method: 'PUT' | 'POST', value: object, signal?: AbortSignal): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value), signal }
}

export async function fetchNotificationEmail(signal?: AbortSignal) {
  return settings(await data(path, { signal }))
}

export async function saveNotificationEmail(value: NotificationEmailTypes, signal?: AbortSignal) {
  return settings(await data(path, write('PUT', value, signal)))
}

export async function sendNotificationEmailCode(signal?: AbortSignal) {
  if ((await data(path + '/verification', write('POST', {}, signal))).sent !== true) throw invalid()
}

export async function verifyNotificationEmail(code: string, signal?: AbortSignal) {
  if (!/^[A-Za-z0-9_-]{16}$/.test(code)) throw new ApiError('请输入邮件中的 16 位验证码', 422)
  return settings(await data(path + '/verify', write('POST', { code }, signal)))
}
