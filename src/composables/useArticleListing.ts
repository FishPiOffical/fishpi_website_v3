import { onMounted, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { getAuthContextVersion } from '@/api/http'
import { decodeArticleListing, fetchArticleListing, type ArticleListing, type ColumnOrder } from '@/api/v3-article-list'
import type { ArticleFeedKind } from '@/api/fishpi'
import { PUBLIC_LIST_TTL, readPublicSnapshot, removePublicSnapshot, savePublicSnapshot, shouldInvalidatePublicSnapshot } from '@/utils/publicSnapshots'

type Page = { value: ArticleListing; expires: number }

function canPrefetch() {
  if (typeof navigator === 'undefined' || navigator.onLine === false || (typeof document !== 'undefined' && document.hidden)) return false
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType ?? '')
}

export function useArticleListing(
  kind: Ref<ArticleFeedKind>, extra: Ref<string>, order: Ref<ColumnOrder>, initial: unknown, active: Ref<boolean>,
  routePage: Ref<number>, pushPage: (page: number) => Promise<void>,
) {
  const auth = useAuthStore(), value = shallowRef<ArticleListing | null>(null)
  // p 始终对应屏幕上已经确认的内容。目标页失败时仍可用原页码和位置重试。
  const initialPage = routePage.value
  const p = ref(initialPage), requested = ref(initialPage), loading = ref(false), error = ref('')
  let mounted = false, seq = 0, readerContext = getAuthContextVersion()
  let timer: ReturnType<typeof setTimeout> | undefined
  let preview: { page: number; result: Promise<Page | null> } | undefined
  const pages = new Map<number, Page>()
  const initialExpiry = (initial as { expires?: number } | null)?.expires
  let expires = Math.min(Date.now() + PUBLIC_LIST_TTL, initialExpiry ?? Infinity)
  if (initial) {
    try {
      value.value = decodeArticleListing(initial, kind.value, extra.value, order.value, initialPage)
      if (kind.value !== 'search') pages.set(initialPage, { value: value.value, expires })
    } catch { /* Read a current page after mount. */ }
  }
  function key(page: number) { return JSON.stringify(['listing', kind.value, extra.value, order.value, page]) }
  function remember(page: Page) {
    pages.delete(page.value.p)
    pages.set(page.value.p, page)
    // SSR 直达页未写入 IndexedDB，保留它原来的到期时间，再留最近访问的三页。
    if (pages.size > 4) {
      for (const number of pages.keys()) {
        if (number === initialPage && Date.now() < pages.get(number)!.expires) continue
        pages.delete(number)
        break
      }
    }
    return page
  }
  function cancelPrefetch() {
    clearTimeout(timer)
    timer = undefined
  }
  function invalidate() {
    cancelPrefetch()
    preview = undefined
    seq++
    loading.value = false
  }
  function clear(keepPages = false) {
    invalidate()
    if (!keepPages) pages.clear()
    p.value = requested.value = routePage.value
    value.value = null
    error.value = ''
  }
  function show(page: Page) {
    error.value = ''
    value.value = page.value
    p.value = page.value.p
    expires = page.expires
  }
  async function load(next: number, restore: boolean, valid: () => boolean): Promise<Page | null> {
    const currentKind = kind.value, target = extra.value, sort = order.value
    const cacheKey = currentKind === 'search' ? null : key(next)
    if (cacheKey && restore) {
      const cached = pages.get(next)
      if (cached && Date.now() < cached.expires) return remember(cached)
      const snapshot = await readPublicSnapshot(cacheKey, PUBLIC_LIST_TTL, raw => decodeArticleListing(raw, currentKind, target, sort, next))
      if (!valid()) return null
      if (snapshot?.fresh) return remember(snapshot)
      if (snapshot && !value.value && loading.value && requested.value === next && routePage.value === next) show(snapshot)
    }
    try {
      const result = await fetchArticleListing(currentKind, target, sort, next, cacheKey ? 'omit' : undefined)
      if (!valid()) return null
      const page = { value: result, expires: Date.now() + PUBLIC_LIST_TTL }
      if (!cacheKey) return page
      savePublicSnapshot(cacheKey, result)
      return remember(page)
    } catch (e) {
      if (valid() && cacheKey && shouldInvalidatePublicSnapshot(e)) {
        pages.delete(next)
        removePublicSnapshot(cacheKey)
      }
      throw e
    }
  }
  function prefetch(next: number) {
    cancelPrefetch()
    if (!mounted || !active.value || loading.value || preview || error.value || kind.value === 'search' || !canPrefetch()) return
    if (!value.value || Math.abs(p.value - next) !== 1 || next < 1 || next > value.value.pageCount || (pages.get(next)?.expires ?? 0) > Date.now()) return
    const run = seq, context = getAuthContextVersion()
    const valid = () => run === seq && mounted && active.value && context === getAuthContextVersion()
    timer = setTimeout(() => {
      if (!valid() || !canPrefetch()) return
      const result = load(next, true, valid)
      preview = { page: next, result }
      void result.catch(() => { /* Only report errors when navigation is requested. */ }).finally(() => {
        if (preview?.result === result) preview = undefined
      })
    }, 140)
  }
  async function read(next = requested.value, restore = false) {
    if (!active.value || !mounted || import.meta.env.SSR) return
    cancelPrefetch()
    const pending = restore && preview?.page === next ? preview.result : null
    preview = undefined
    if (!pending) seq++
    const run = seq, context = getAuthContextVersion()
    const valid = () => mounted && active.value && run === seq && context === getAuthContextVersion()
    requested.value = next
    loading.value = true
    // 页底重试时保留提示与按钮的高度，避免文档缩短导致浏览器强制上滚。
    if (!value.value) error.value = ''
    try {
      const page = await (pending ?? load(next, restore, valid))
      // 等目标页成功才写历史记录。让路由先保存原页滚动位置，再替换可能更短的列表。
      if (page && valid() && next !== routePage.value) await pushPage(next)
      if (page && valid()) show(page)
    } catch (e) {
      if (!valid()) return
      if (shouldInvalidatePublicSnapshot(e)) {
        if (kind.value !== 'search') for (const page of pages.keys()) removePublicSnapshot(key(page))
        pages.clear()
        value.value = null
      }
      error.value = e instanceof Error ? e.message : '列表读取失败'
    } finally {
      if (valid()) loading.value = false
    }
  }
  watch([kind, extra, order, routePage], ([k, target, sort, next], [oldKind, oldTarget, oldSort]) => {
    const sameList = k === oldKind && target === oldTarget && sort === oldSort
    if (sameList && loading.value && requested.value === next) return
    // 浏览器前进、后退或直接导航，不产生新的历史记录。
    clear(sameList)
    void read(next, true)
  })
  watch([() => auth.accessToken, () => auth.account?.oId], (_, old) => {
    // 公开列表始终 omit。恢复 token、得到本人资料、同账号换令牌都不改变其可见范围。
    const stable = readerContext === getAuthContextVersion()
    const sameActor = stable && auth.account?.oId === old[1] && !!auth.accessToken === !!old[0]
    if (kind.value !== 'search' && stable && (!old[0] || auth.accessToken) && (!old[1] || old[1] === auth.account?.oId)) return
    readerContext = getAuthContextVersion()
    if (!sameActor) clear()
    if (active.value) void read(routePage.value, true)
  }, { flush: 'sync' })
  watch(active, visible => {
    if (!visible) {
      invalidate()
      if (!error.value) requested.value = p.value
    } else if (mounted && !error.value && (!value.value || (kind.value !== 'search' && Date.now() >= expires))) {
      void read(p.value, true)
    }
  }, { flush: 'sync' })
  const retryPublic = () => { if (kind.value !== 'search' && !loading.value) void read() }
  onMounted(() => {
    mounted = true
    if (!value.value || Date.now() >= expires || kind.value === 'search' && auth.accessToken) void read(routePage.value, true)
    if (typeof window !== 'undefined') window.addEventListener('fp:retry-public', retryPublic)
  })
  onScopeDispose(() => {
    if (typeof window !== 'undefined') window.removeEventListener('fp:retry-public', retryPublic)
    mounted = false
    invalidate()
  })
  return { value, p, requested, loading, error, read, prefetch, cancelPrefetch }
}
