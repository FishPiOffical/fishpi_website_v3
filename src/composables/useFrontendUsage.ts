import { onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const DAY = 86_400_000
const SHANGHAI_OFFSET = 8 * 3_600_000

/** 只在本人实际使用前台时记当天一次。失败留到下一次交互，不打断浏览或触发登录。 */
export function useFrontendUsage() {
  const auth = useAuthStore()
  const route = useRoute()
  let mounted = false
  let confirmedDay = -1
  let retryAt = 0
  let pending: AbortController | undefined

  function reset() {
    pending?.abort()
    pending = undefined
    confirmedDay = -1
    retryAt = 0
  }

  async function record() {
    if (!mounted || document.visibilityState !== 'visible' || !auth.isLoggedIn || pending) return
    const now = Date.now()
    const day = Math.floor((now + SHANGHAI_OFFSET) / DAY)
    if (day === confirmedDay || now < retryAt) return
    if (/^\/(?:admin|manage|offline|error)(?:\/|$)/i.test(route.path) || route.name === 'not-found') return
    // 同一标签页刷新后复用当天成功标记。只记日期，不缓存凭据或统计响应。
    const owner = auth.account?.oId
    if (!owner) return
    const usageKey = 'fp.frontend-usage.day.' + owner
    try {
      if (window.sessionStorage.getItem(usageKey) === String(day)) {
        confirmedDay = day
        return
      }
    } catch { /* 存储不可用时仍按当前页面去重。 */ }
    const controller = new AbortController()
    pending = controller
    retryAt = now + 60_000
    try {
      const origin = String(import.meta.env.VITE_BROWSER_API_ORIGIN || '').replace(/\/$/, '')
      const response = await fetch(origin + '/api/v3/me/frontend-usage', {
        method: 'PUT', headers: { Authorization: 'Bearer ' + auth.accessToken },
        credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      })
      if (!response.ok) return
      const receipt = await response.json()
      if (pending === controller && receipt?.code === 0 && typeof receipt.data?.date === 'string'
          && /^\d{4}-\d{2}-\d{2}$/.test(receipt.data.date)) {
        // 本地日期仅用于减少请求；账号与入账日期由服务端事务决定。
        confirmedDay = day
        retryAt = 0
        if (receipt.data.date === new Date(day * DAY).toISOString().slice(0, 10)) {
          try { window.sessionStorage.setItem(usageKey, String(day)) } catch { /* 仅内存去重。 */ }
        }
      }
    } catch {
      // 单独的统计请求不应启动全站断线跳转、验证码或凭据刷新。
    } finally {
      if (pending === controller) pending = undefined
    }
  }

  watch(() => auth.isLoggedIn ? auth.account?.oId : null, () => {
    reset()
    void record()
  }, { flush: 'sync' })
  watch(() => route.fullPath, record)
  onMounted(() => {
    mounted = true
    document.addEventListener('visibilitychange', record)
    document.addEventListener('pointerdown', record, { passive: true, capture: true })
    document.addEventListener('keydown', record, true)
    void record()
  })
  onUnmounted(() => {
    mounted = false
    reset()
    document.removeEventListener('visibilitychange', record)
    document.removeEventListener('pointerdown', record, true)
    document.removeEventListener('keydown', record, true)
  })
}
