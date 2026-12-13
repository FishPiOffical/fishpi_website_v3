import { onMounted, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import { decodeHomeRead, fetchHomeRead, type HomeData, type HomeRead } from '@/api/v3-home-reads'
import { useHomePublic } from '@/seo/homePublic'
import { shouldInvalidatePublicSnapshot, PUBLIC_DIRECTORY_TTL, PUBLIC_LIST_TTL, readPublicSnapshot, removePublicSnapshot, savePublicSnapshot } from '@/utils/publicSnapshots'
// 仅用于独立 CSR 开发模式。带 SSR 的应用按模块共享各自的首页公开缓存。
const recentReads = new Map<HomeRead, { expires: number; value: unknown }>()
export function useHomeRead<K extends HomeRead>(key: K, initial: unknown, initialExpires = 0, enabled = () => true) {
  const home = useHomePublic()
  const data = shallowRef<HomeData[K] | null>(null), loading = ref(false), error = ref('')
  try { data.value = decodeHomeRead(key, initial) } catch { /* A current read follows mount. */ }
  const snapshotKey = `home:${key}`
  // loading only controls the empty-state UI. Background revalidation is also pending.
  let mounted = false, sequence = 0, fromSnapshot = false, pending = false
  function clear() { fromSnapshot = false; sequence++; data.value = null; loading.value = false; error.value = '' }
  async function read() {
    if (!mounted || !enabled() || import.meta.env.SSR) return
    sequence++; error.value = ''; pending = true
    const run = sequence
    const current = () => mounted && run === sequence
    loading.value = data.value === null
    try {
      const payload = home ? await home.read(key) : null
      const result = payload ? decodeHomeRead(key, payload.homeReads?.[key]) : await fetchHomeRead(key)
      if (!current()) return
      data.value = result
      fromSnapshot = !!payload
      if (!payload) {
        savePublicSnapshot(snapshotKey, result)
        recentReads.set(key, { expires: Date.now() + PUBLIC_LIST_TTL, value: structuredClone(result) })
      }
    } catch (e) {
      if (current()) {
        const invalid = shouldInvalidatePublicSnapshot(e)
        const keep = !invalid && (fromSnapshot || ['offline', 'home_reads_paused'].includes((e as {code?:string})?.code || ''))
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
    const snapshot = await readPublicSnapshot(snapshotKey, key === 'tags' ? PUBLIC_DIRECTORY_TTL : PUBLIC_LIST_TTL, value => decodeHomeRead(key, value))
    if (!mounted || run !== sequence) return
    pending = false
    if (snapshot && (snapshot.fresh || data.value === null)) {
      data.value = snapshot.value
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
  return reactive({ data, loading, error, read })
}
