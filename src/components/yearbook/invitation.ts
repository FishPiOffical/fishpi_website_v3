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

// 连续刷新只记下次自动核对时间。手动打开年报或提交预约不受限制，不缓存任何本人状态。
const cooldown = 60_000
export function nextInvitationCheck(owner: string) {
  const now = Date.now()
  const key = invitationKey(owner) + '.next'
  try {
    const until = Number(window.sessionStorage.getItem(key))
    if (until > now && until <= now + cooldown) return until
    window.sessionStorage.setItem(key, String(now + cooldown))
  } catch {
    // 禁用存储时仍由组件确保本页只自动核对一次。
  }
  return 0
}
