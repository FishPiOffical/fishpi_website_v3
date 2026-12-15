import { defineStore } from 'pinia'
import { onMounted, onScopeDispose, ref, watch, type Ref } from 'vue'
import { getAuthContextVersion, onConfirmedWrite } from '@/api/http'
import { affectsActivity, fetchCheckinState, fetchRewardState } from '@/api/v3-activity'
import { useAuthStore } from '@/stores/auth'
import { useV3ActivityStore } from '@/stores/v3Activity'

const CACHE_MS = 30_000
const beijingDate = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short' })
const today = () => beijingDate.format(Date.now())

const useActivityReadStore = defineStore('activity-read-status', () => {
  const auth = useAuthStore()
  const writes = useV3ActivityStore()
  const identity = () => JSON.stringify([getAuthContextVersion(), !!auth.accessToken, auth.account?.oId])
  let consumers = 0
  const visible = () => consumers > 0 && (typeof document === 'undefined' || !document.hidden)

  function resource<T>(fetch: () => Promise<T>) {
    const value = ref<T | null>(null)
    const loading = ref(false)
    const error = ref('')
    let expires = 0
    let day = ''
    let flight: Promise<void> | null = null
    let invalidated = false

    function clear() {
      flight = null
      invalidated = false
      expires = 0
      value.value = null
      loading.value = false
      error.value = ''
    }

    function read(preferCache = false) {
      if (!visible() || !auth.accessToken || !auth.account?.oId || import.meta.env.SSR) return
      const date = today()
      if (day !== date) { clear(); day = date }
      if (flight) return flight
      if (preferCache && Date.now() < expires) return
      const reader = identity()
      invalidated = false
      const current = () => !invalidated && flight === task && reader === identity() && date === today()
      expires = 0
      error.value = ''
      loading.value = true
      const task = fetch().then(data => {
        if (!current()) return
        value.value = data
        expires = Date.now() + CACHE_MS
      }).catch((failure: unknown) => {
        if (!current()) return
        value.value = null
        error.value = failure instanceof Error ? failure.message : '活动状态读取失败'
      }).finally(() => {
        if (flight !== task) return
        flight = null
        loading.value = false
        if (invalidated || date !== today()) read(true)
      })
      flight = task
      return task
    }

    function invalidate() { expires = 0; invalidated = true }
    return { value, loading, error, read, clear, invalidate, currentDay: () => day === today() }
  }

  const checkin = resource(fetchCheckinState)
  const reward = resource(fetchRewardState)
  let update: ReturnType<typeof setTimeout> | undefined
  let rollover: ReturnType<typeof setTimeout> | undefined
  let settlement: ReturnType<typeof setTimeout> | undefined
  let settlementDay = ''
  let lastFocus = 0
  let lastUpdate = 0

  // 达标后签到由服务端定时完成。仅在卡片可见时补查一次，不常驻轮询。
  function checkSettlement() {
    const state = checkin.value.value
    if (!visible() || !state || state.checkedIn || state.liveness < state.threshold || !checkin.currentDay()) {
      clearTimeout(settlement)
      settlement = undefined
      return
    }
    if (settlement || settlementDay === today() || typeof window === 'undefined') return
    settlement = setTimeout(() => {
      settlement = undefined
      if (!visible() || !checkin.currentDay()) return
      settlementDay = today()
      void checkin.read()
    }, 65_000)
  }
  watch(checkin.value, checkSettlement)

  function pause() {
    clearTimeout(update)
    clearTimeout(rollover)
    clearTimeout(settlement)
    update = rollover = settlement = undefined
  }

  function resume() {
    if (!visible()) { pause(); return }
    void checkin.read(true)
    void reward.read(true)
    checkSettlement()
    if (typeof window === 'undefined' || rollover) return
    const day = 86_400_000
    rollover = setTimeout(() => {
      rollover = undefined
      resume()
    }, day - (Date.now() + 8 * 3_600_000) % day + 100)
  }

  function focus() {
    if (!visible()) return
    // 从其他标签页回来也可能已经完成游戏，合并 visibilitychange 和 focus。
    if (!checkin.loading.value && Date.now() - lastFocus > 3000) checkin.invalidate()
    lastFocus = Date.now()
    resume()
  }

  const stopWrites = onConfirmedWrite((method, path) => {
    const kind = affectsActivity(method, path)
    if (!kind || !auth.accessToken || !auth.account?.oId) return
    const state = checkin.value.value
    if (state && checkin.currentDay() && (state.checkedIn && state.liveness >= 100
      || kind === 'game' && state.gameLimit !== undefined && state.gamePoints === state.gameLimit)) return
    // 离开卡片后只作废缓存。即使写入时已有旧 GET 在途，其迟到响应也不会覆盖新结果。
    checkin.invalidate()
    if (visible() && !update) update = setTimeout(() => {
      update = undefined
      lastUpdate = Date.now()
      void checkin.read(true)
    }, Math.max(800, lastUpdate + 5000 - Date.now()))
  })

  function refresh() {
    pause()
    checkin.clear()
    reward.clear()
    resume()
  }
  watch(identity, () => {
    settlementDay = ''
    lastFocus = lastUpdate = 0
    refresh()
  }, { flush: 'sync' })
  watch(() => writes.revision, refresh, { flush: 'sync' })

  function detach() {
    pause()
    if (typeof window !== 'undefined') window.removeEventListener('focus', focus)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', resume)
  }
  function attach() {
    if (++consumers === 1) {
      if (typeof window !== 'undefined') window.addEventListener('focus', focus)
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', resume)
    }
    resume()
    return () => {
      if (--consumers === 0) detach()
    }
  }
  onScopeDispose(() => {
    stopWrites()
    detach()
    checkin.clear()
    reward.clear()
  })
  return { attach, resources: () => ({ checkin, reward }) }
})

export function useActivityStatus(element: Ref<HTMLElement | null>) {
  const store = useActivityReadStore()
  let detach: (() => void) | undefined
  let observer: IntersectionObserver | undefined
  onMounted(() => {
    if (typeof IntersectionObserver === 'undefined') { detach = store.attach(); return }
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target !== element.value) continue
        if (entry.isIntersecting) detach ??= store.attach()
        else { detach?.(); detach = undefined }
      }
    })
    watch(element, node => {
      observer?.disconnect()
      detach?.()
      detach = undefined
      if (node) observer?.observe(node)
    }, { immediate: true, flush: 'post' })
  })
  onScopeDispose(() => { observer?.disconnect(); detach?.() })
  return store.resources()
}
