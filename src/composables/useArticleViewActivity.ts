import { defineStore } from 'pinia'
import { watch } from 'vue'
import { getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { recordArticleView } from '@/api/v3-activity'
import { useAuthStore } from '@/stores/auth'

// 与长篇专栏的阅读登记分开。只在本次会话内去重，跨设备和重复打开仍由后端判定。
const useViewAttempts = defineStore('activity-article-views', () => {
  const auth = useAuthStore()
  const attempts = new Set<string>()
  let date = ''
  let confirmed = 0
  watch(() => [getAuthContextVersion(), !!auth.accessToken, auth.account?.oId].join(':'),
    () => { attempts.clear(); confirmed = 0 }, { flush: 'sync' })

  async function record(id: string) {
    if (import.meta.env.SSR || !auth.accessToken || !auth.account?.oId) return
    const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
    if (today !== date) { attempts.clear(); confirmed = 0; date = today }
    // 与服务端的五篇日上限一致。已确认五篇不同文章后无需每次打开继续上报。
    if (confirmed >= 5 || attempts.has(id)) return
    const owner = auth.account.oId, generation = getAuthContextVersion()
    attempts.add(id)
    try {
      await recordArticleView(id, profileOperationKey(), AbortSignal.timeout(8000))
      if (owner === auth.account?.oId && generation === getAuthContextVersion() && today === date) confirmed++
    } catch {
      // 上报失败或旧服务未支持此接口时不重试，不干扰正文和评论。
    }
  }
  return { record }
})

/** 登录后可读的正文在前台连续可见一秒才登记。评论分页、正文重读和切换标签不重复计数。 */
export function useArticleViewActivity(id: () => string, viewer: () => string, body: () => HTMLElement | null) {
  if (import.meta.env.SSR || typeof IntersectionObserver === 'undefined') return
  const attempts = useViewAttempts()
  watch([id, viewer, body], ([target, owner, node], _, cleanup) => {
    if (!target || !node) return
    let intersecting = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    function stop() {
      stopped = true
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', schedule)
    }
    function schedule() {
      clearTimeout(timer)
      if (stopped || !intersecting || document.hidden) return
      timer = setTimeout(() => {
        if (!node?.isConnected || stopped || document.hidden || owner !== viewer() || target !== id() || node !== body()) return
        stop()
        void attempts.record(target)
      }, 1000)
    }
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1]
      intersecting = !!entry?.isIntersecting && entry.intersectionRect.height > 0 && entry.intersectionRect.width > 0
      schedule()
    }, { threshold: [0, 0.0001] })
    observer.observe(node)
    document.addEventListener('visibilitychange', schedule)
    cleanup(stop)
  }, { flush: 'post' })
}
