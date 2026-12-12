import { formatDate } from '@/utils/time'

// 只记录提醒偏好。已预约与主动关闭提醒共用一个值，不在浏览器保存年报或预约明细。
export const invitationKey = (owner: string) => 'fp.yearbook.2026.invite.' + owner
const fallback = new Map<string, string>()

export function mayInvite(owner: string) {
  const key = invitationKey(owner)
  let value = fallback.get(key)
  try {
    value ??= window.localStorage.getItem(key) ?? undefined
  } catch {
    /* 禁用存储时使用当前页面的选择。 */
  }
  return value !== 'off' && value !== formatDate(Date.now())
}

export function dismissInvitation(owner: string, permanently: boolean) {
  const key = invitationKey(owner)
  if (!permanently && !mayInvite(owner)) return
  const value = permanently ? 'off' : formatDate(Date.now())
  try {
    window.localStorage.setItem(key, value)
    fallback.delete(key)
  } catch {
    fallback.set(key, value)
  }
}
