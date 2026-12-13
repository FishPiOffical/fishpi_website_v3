import { onMounted, onScopeDispose, ref, watch, type Ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { getAuthContextVersion } from '@/api/http'
import { decodeArticleListing, fetchArticleListing, type ArticleListing, type ColumnOrder } from '@/api/v3-article-list'
import type { ArticleFeedKind } from '@/api/fishpi'
import { PUBLIC_LIST_TTL, readPublicSnapshot, removePublicSnapshot, savePublicSnapshot, shouldInvalidatePublicSnapshot } from '@/utils/publicSnapshots'
export function useArticleListing(kind: Ref<ArticleFeedKind>, extra: Ref<string>, order: Ref<ColumnOrder>, initial: unknown = null, active = ref(true)) {
  const auth = useAuthStore(), value = ref<ArticleListing | null>(null), p = ref(1), loading = ref(false), error = ref('')
  if (initial) { try { value.value = decodeArticleListing(initial, kind.value, extra.value, order.value) } catch { /* Read a current page after mount. */ } }
  let mounted = false, seq = 0, fromSnapshot = !!value.value, readerContext = getAuthContextVersion()
  const initialExpiry = (initial as { expires?: number } | null)?.expires
  let expires = Math.min(Date.now() + PUBLIC_LIST_TTL, initialExpiry ?? Infinity)
  function clear() { fromSnapshot = false; seq++; value.value = null; loading.value = false; error.value = '' }
  async function read(next = p.value, restore = false) {
    if (!active.value) return
    const previous = value.value && value.value.kind===kind.value && value.value.extra===extra.value && value.value.order===order.value && value.value.p===next ? value.value : null
    const previousFromSnapshot = fromSnapshot
    clear(); value.value=previous; fromSnapshot = !!previous && previousFromSnapshot; p.value = next
    if (!mounted || import.meta.env.SSR) return
    const run = seq, context = getAuthContextVersion(), token = auth.accessToken, actor = auth.account?.oId, currentKind = kind.value, target = extra.value, sort = order.value
    const valid = () => mounted && active.value && run === seq && context === getAuthContextVersion()
      && (currentKind !== 'search' || (token === auth.accessToken && actor === auth.account?.oId))
      && currentKind === kind.value && target === extra.value && sort === order.value
    const cacheKey = currentKind === 'search' ? null : JSON.stringify(['listing', currentKind, target, sort, next])
    if (cacheKey && restore && !value.value) {
      const snapshot = await readPublicSnapshot(cacheKey, PUBLIC_LIST_TTL, raw => decodeArticleListing(raw, currentKind, target, sort, next))
      if (!valid()) return
      if (snapshot) { value.value = snapshot.value; fromSnapshot = true; expires = snapshot.expires; if (snapshot.fresh) return }
    }
    loading.value = !fromSnapshot
    try {
      const result = await fetchArticleListing(currentKind, target, sort, next, cacheKey ? 'omit' : undefined)
      if (valid()) {
        value.value = result
        fromSnapshot = false
        expires = Date.now() + PUBLIC_LIST_TTL
        if (cacheKey) savePublicSnapshot(cacheKey, result)
      }
    } catch (e) {
      if (valid()) {
        const invalid = shouldInvalidatePublicSnapshot(e)
        if (cacheKey && invalid) removePublicSnapshot(cacheKey)
        if (invalid || !fromSnapshot && (e as {code?:string})?.code !== 'offline') value.value = null
        error.value = e instanceof Error ? e.message : '列表读取失败'
      }
    }
    finally { if (valid()) loading.value = false }
  }
  const stopTarget = watch([kind, extra, order], () => void read(1, true), { flush: 'sync' })
  const stopIdentity = watch([() => auth.accessToken, () => auth.account?.oId], (_, old) => {
    // 公开列表始终 omit。恢复 token、得到本人资料、同账号换令牌都不改变其可见范围。
    const stable = readerContext === getAuthContextVersion()
    const sameActor = stable && auth.account?.oId === old[1] && !!auth.accessToken === !!old[0]
    if (kind.value !== 'search' && stable && (!old[0] || auth.accessToken) && (!old[1] || old[1] === auth.account?.oId)) return
    readerContext=getAuthContextVersion()
    if(!sameActor)clear()
    if (active.value) void read(sameActor ? p.value : 1, true)
  }, { flush: 'sync' })
  watch(active, visible => {
    if (!visible) {
      // 保留已显示的列表，离页前发出的请求不能改写缓存。
      seq++
      loading.value = false
    } else if (mounted && !error.value && (!value.value || (kind.value !== 'search' && Date.now() >= expires))) {
      fromSnapshot = !!value.value
      void read(p.value, true)
    }
  }, { flush: 'sync' })
  onMounted(() => { mounted = true; if (!value.value || Date.now() >= expires || kind.value === 'search' && auth.accessToken) void read(1, true) })
  const retryPublic=()=>{void read()}
  onMounted(()=>{if(typeof window!=='undefined')window.addEventListener('fp:retry-public',retryPublic)})
  onScopeDispose(() => { if(typeof window!=='undefined')window.removeEventListener('fp:retry-public',retryPublic); mounted = false; stopTarget(); stopIdentity(); clear() })
  return { value, p, loading, error, read }
}
