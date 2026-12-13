import { computed, onScopeDispose, ref } from 'vue'
import { defineStore } from 'pinia'
import type { UnreadCount } from '@/api/fishpi'
import { ApiError, getAccessToken, onAccessTokenChange } from '@/api/http'
import { fetchV3UnreadCount } from '@/api/v3-notifications'
import { subscribeNotificationChanges } from '@/api/v3-realtime'

export const useNoticeStore = defineStore('notices', () => {
  const unread = ref<UnreadCount>({})
  const loading = ref(false)
  const error = ref('')
  const revision = ref(0)
  /** Legacy urgent broadcast is not part of the notification invalidation protocol. */
  const warnBroadcast = ref<{ text: string; who: string } | null>(null)
  let generation = 0, sequence = 0
  let refreshTimer: ReturnType<typeof setTimeout> | undefined
  let stopSubscription: (() => void) | null = null
  let pausedCount = false, resumeRevision = 0
  const total = computed(() => Number(unread.value.unreadNotificationCnt || 0))

  // 取票可以先恢复，ready 触发的未读数 GET 此时可能仍被首页拦下。
  function resumeCount() {
    resumeRevision++
    if (pausedCount && stopSubscription && getAccessToken() && !loading.value && refreshTimer === undefined) void refresh()
  }
  async function refresh() {
    const token = getAccessToken(), version = generation, id = ++sequence, resume = resumeRevision
    pausedCount = false
    if (!token) { unread.value = {}; loading.value = false; error.value = ''; return }
    loading.value = true
    try {
      const result = await fetchV3UnreadCount()
      if (id === sequence && version === generation && getAccessToken() === token) { unread.value = result; error.value = '' }
    } catch (failure) {
      if (id === sequence && version === generation && getAccessToken() === token) {
        pausedCount = !!stopSubscription && failure instanceof ApiError && failure.code === 'home_reads_paused'
        unread.value = {}; error.value = failure instanceof Error ? failure.message : '未读数加载失败'
      }
    } finally {
      if (id === sequence && version === generation) {
        loading.value = false
        // 暂停的拒绝可能比恢复事件晚一个微任务到达。
        if (pausedCount && resume !== resumeRevision && refreshTimer === undefined) void refresh()
      }
    }
  }
  function invalidate() {
    clearTimeout(refreshTimer)
    refreshTimer = undefined
    revision.value++
    void refresh()
  }
  function scheduleRefresh() {
    if (!getAccessToken() || refreshTimer !== undefined) return
    refreshTimer = setTimeout(invalidate, 100)
  }
  function disconnect() {
    generation++; sequence++; pausedCount = false; loading.value = false
    clearTimeout(refreshTimer); refreshTimer = undefined
    stopSubscription?.(); stopSubscription = null
  }
  function connect() {
    disconnect()
    const version = generation
    stopSubscription = subscribeNotificationChanges(
      () => { if (version === generation) scheduleRefresh() },
      () => { if (version === generation && !loading.value && refreshTimer === undefined) void refresh() },
    )
  }
  function clear() {
    disconnect()
    unread.value = {}; error.value = ''; warnBroadcast.value = null
    revision.value++
  }
  const unsubscribe = onAccessTokenChange((token) => { clear(); if (token) connect() })
  const focus = scheduleRefresh
  if (!import.meta.env.SSR) {
    window.addEventListener('focus', focus)
    window.addEventListener('fp:home-reads-resumed', resumeCount)
  }
  onScopeDispose(() => {
    unsubscribe(); clear()
    if (!import.meta.env.SSR) {
      window.removeEventListener('focus', focus)
      window.removeEventListener('fp:home-reads-resumed', resumeCount)
    }
  })
  return { unread, loading, error, revision, total, warnBroadcast, refresh, invalidate, clear, connect, disconnect }
})
