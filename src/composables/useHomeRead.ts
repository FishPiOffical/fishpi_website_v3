import { computed, onMounted, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import { decodeHomeRead, fetchHomeRead, HOME_RECENT_TTL_MS, type HomeData, type HomeRead } from '@/api/v3-home-reads'
import { useHomePublic } from '@/seo/homePublic'
import { shouldInvalidatePublicSnapshot, PUBLIC_DIRECTORY_TTL, PUBLIC_LIST_TTL, readPublicSnapshot, removePublicSnapshot, savePublicSnapshot } from '@/utils/publicSnapshots'
// 仅用于独立 CSR 开发模式。带 SSR 的应用按模块共享各自的首页公开缓存。
const recentReads = new Map<HomeRead, { expires: number; value: unknown }>()
export function useHomeRead<K extends HomeRead>(key: K, initial: unknown, initialExpires = 0, enabled = () => true) {
  const home = useHomePublic()
  const data = shallowRef<HomeData[K] | null>(null), loading = ref(false), error = ref('')
  const expires = ref(initialExpires)
  const ttl = key === 'recent' ? HOME_RECENT_TTL_MS : PUBLIC_LIST_TTL
  try { data.value = decodeHomeRead(key, initial) } catch { /* A current read follows mount. */ }
  const snapshotKey = `home:${key}`
  // loading only controls the empty-state UI. Background revalidation is also pending.
  let mounted = false, sequence = 0, fromSnapshot = false, pending = false
  function clear() { fromSnapshot = false; sequence++; data.value = null; loading.value = false; error.value = '' }
  async function read(offer?: (result: HomeData[K]) => void) {
    if (!mounted || !enabled() || import.meta.env.SSR || pending) return
    sequence++; error.value = ''; pending = true
    const run = sequence
    const current = () => mounted && run === sequence
    loading.value = data.value === null
    try {
      const payload = home ? await (key === 'recent' ? home.readRecent(!!offer) : home.read(key)) : null
      const result = payload ? decodeHomeRead(key, payload.homeReads?.[key]) : await fetchHomeRead(key)
      if (!current()) return
      if (offer) offer(result)
      else data.value = result
      expires.value = payload?.homeReadExpires?.[key] ?? Date.now() + ttl
      fromSnapshot = !!payload
      if (!payload) {
        savePublicSnapshot(snapshotKey, result)
        recentReads.set(key, { expires: expires.value, value: structuredClone(result) })
      }
    } catch (e) {
      if (current()) {
        const invalid = shouldInvalidatePublicSnapshot(e)
        const keep = !invalid && (key === 'recent' || fromSnapshot || ['offline', 'home_reads_paused'].includes((e as {code?:string})?.code || ''))
        if (invalid) { removePublicSnapshot(snapshotKey); recentReads.delete(key) }
        if (!keep) data.value = null
        error.value = e instanceof Error ? e.message : '读取失败'
      }
    }
    finally { if (current()) { pending = false; loading.value = false } }
  }
  async function restoreAndRead() {
    if (!mounted || !enabled()) return
    const run = ++sequence
    pending = true
    const snapshot = await readPublicSnapshot(snapshotKey, key === 'tags' ? PUBLIC_DIRECTORY_TTL : ttl, value => decodeHomeRead(key, value))
    if (!mounted || run !== sequence) return
    pending = false
    if (snapshot && (snapshot.fresh || data.value === null)) {
      data.value = snapshot.value
      expires.value = snapshot.expires
      fromSnapshot = true
      if (snapshot.fresh) return
    }
    await read()
  }
  function loadInitial() {
    if (!mounted || !enabled()) return
    if (home) {
      fromSnapshot = data.value !== null
      if (fromSnapshot && initialExpires > Date.now()) return
      const cached = home.cached(key)
      if (cached) {
        try {
          data.value = decodeHomeRead(key, cached.homeReads?.[key])
          expires.value = cached.homeReadExpires?.[key] ?? 0
          fromSnapshot = true
          return
        } catch { /* 格式不匹配时补读，不把它当空列表。 */ }
      }
      void read()
      return
    }
    const cached = recentReads.get(key)
    if (cached && cached.expires > Date.now() && cached.expires >= initialExpires) {
      data.value = decodeHomeRead(key, structuredClone(cached.value))
      expires.value = cached.expires
    } else if (data.value !== null && initialExpires > Date.now()) {
      recentReads.set(key, { expires: initialExpires, value: structuredClone(data.value) })
    } else void restoreAndRead()
  }
  watch(enabled, active => { if (active && !pending && (data.value === null || initialExpires <= Date.now())) loadInitial() })
  onMounted(() => { mounted = true; loadInitial() })
  const retryPublic = () => {
    if (!pending && (error.value || data.value === null)) void read()
  }
  onMounted(()=>{if(typeof window!=='undefined')window.addEventListener('fp:retry-public',retryPublic)})
  onScopeDispose(() => { if(typeof window!=='undefined')window.removeEventListener('fp:retry-public',retryPublic); mounted = false; clear() })
  return reactive({ data, loading, error, expires, read: () => read(), preview: read })
}

/** 最新内容只读公开摘要。到期时先提示，用户确认后再原地替换两列。 */
export function useHomeRecent(initial: unknown, initialExpires: number | undefined, enabled: () => boolean) {
  const source = useHomeRead('recent', initial, initialExpires)
  const offered = shallowRef<HomeData['recent'] | null>(null)
  const count = computed(() => {
    if (!offered.value || !source.data) return 0
    const known = new Set(source.data.map(item => item.oId))
    const newest = Math.max(...source.data.map(item => Date.parse(item.articleCreateTimeStr!)))
    // 取消置顶、重新排序或删除后从下一页补进来的旧帖不算新帖。
    return offered.value.filter(item => !known.has(item.oId) && Date.parse(item.articleCreateTimeStr!) >= newest).length
  })
  watch(() => source.data, () => { offered.value = null }, { flush: 'sync' })
  function apply() {
    if (offered.value && count.value) source.data = offered.value
  }

  let mounted = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let nextAttempt = 0
  function active() {
    return mounted && enabled() && !document.hidden && window.navigator?.onLine !== false
      && source.data !== null && !source.error
  }
  function schedule() {
    clearTimeout(timer)
    if (!active()) return
    const due = Math.max(nextAttempt, Math.min(source.expires, Date.now() + HOME_RECENT_TTL_MS))
    timer = setTimeout(check, Math.max(0, due - Date.now()))
  }
  async function check() {
    if (!active()) return
    // 旧节点响应或时钟偏差也不能导致反复补读。
    nextAttempt = Date.now() + HOME_RECENT_TTL_MS
    await source.preview(result => { offered.value = result })
    schedule()
  }
  watch([enabled, () => source.expires, () => source.error, () => source.data], schedule)
  onMounted(() => {
    if (typeof window === 'undefined') return
    mounted = true
    document.addEventListener?.('visibilitychange', schedule)
    window.addEventListener('online', schedule)
    window.addEventListener('offline', schedule)
    schedule()
  })
  onScopeDispose(() => {
    if (!mounted) return
    mounted = false
    clearTimeout(timer)
    document.removeEventListener?.('visibilitychange', schedule)
    window.removeEventListener('online', schedule)
    window.removeEventListener('offline', schedule)
  })
  return { source, count, apply }
}
