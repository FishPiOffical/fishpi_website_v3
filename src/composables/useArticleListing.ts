import { nextTick, onMounted, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { getAuthContextVersion, getHomeReadPause, retryAfterAt } from '@/api/http'
import { decodeArticleListing, fetchArticleListing, type ArticleListing, type ColumnOrder } from '@/api/v3-article-list'
import type { ArticleFeedKind } from '@/api/fishpi'
import { PUBLIC_LIST_TTL, readPublicSnapshot, removePublicSnapshot, savePublicSnapshot, shouldInvalidatePublicSnapshot } from '@/utils/publicSnapshots'

type Page = { value: ArticleListing; expires: number }
let prefetchPausedUntil = 0

function canPrefetch() {
  if (typeof navigator === 'undefined' || navigator.onLine === false || (typeof document !== 'undefined' && document.hidden)) return false
  if (Date.now() < Math.max(prefetchPausedUntil, getHomeReadPause()?.until ?? 0)) return false
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType ?? '')
}

export function useArticleListing(
  kind: Ref<ArticleFeedKind>, extra: Ref<string>, order: Ref<ColumnOrder>, initial: unknown, active: Ref<boolean>,
  routePage: Ref<number>, pushPage: (page: number) => Promise<void>, panel: Ref<HTMLElement | null>,
) {
  const auth = useAuthStore(), value = shallowRef<ArticleListing | null>(null)
  // p 始终对应屏幕上已经确认的内容。目标页失败时仍可用原页码和位置重试。
  const initialPage = routePage.value
  const p = ref(initialPage), requested = ref(initialPage), loading = ref(false), error = ref('')
  let mounted = false, seq = 0, readerContext = getAuthContextVersion()
  let timer: ReturnType<typeof setTimeout> | undefined
  let preview: { page: number; result: Promise<Page | null>; controller: AbortController } | undefined
  let adopted: AbortController | undefined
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
    preview?.controller.abort()
    adopted?.abort()
    adopted = undefined
    preview = undefined
    seq++
    loading.value = false
  }
  function clear() {
    invalidate()
    pages.clear()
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
  async function load(next: number, restore: boolean, valid: () => boolean, signal?: AbortSignal): Promise<Page | null> {
    const currentKind = kind.value, target = extra.value, sort = order.value
    const cacheKey = currentKind === 'search' ? null : key(next)
    if (cacheKey && restore) {
      const snapshot = await readPublicSnapshot(cacheKey, PUBLIC_LIST_TTL, raw => decodeArticleListing(raw, currentKind, target, sort, next))
      if (!valid() || signal?.aborted) return null
      if (snapshot?.fresh) return remember(snapshot)
      if (snapshot && !value.value && loading.value && requested.value === next && routePage.value === next) show(snapshot)
    }
    try {
      const result = await fetchArticleListing(currentKind, target, sort, next, cacheKey ? 'omit' : undefined, signal)
      if (!valid() || signal?.aborted) return null
      const page = { value: result, expires: Date.now() + PUBLIC_LIST_TTL }
      if (!cacheKey) return page
      savePublicSnapshot(cacheKey, result)
      return remember(page)
    } catch (e) {
      const failure = e as { status?: number; retryAfter?: string; code?: string }
      if (failure?.status === 429 || failure?.code === 'captcha' || failure?.code === 'captcha_required') {
        prefetchPausedUntil = Math.max(prefetchPausedUntil, retryAfterAt(failure.retryAfter, Date.now()))
      }
      if (valid() && cacheKey && shouldInvalidatePublicSnapshot(e)) {
        pages.delete(next)
        removePublicSnapshot(cacheKey)
      }
      throw e
    }
  }
  function prefetch(next: number, onStart?: () => void) {
    cancelPrefetch()
    if (!mounted || !active.value || loading.value || preview || error.value || kind.value === 'search' || !canPrefetch()) return
    if (!value.value || Math.abs(p.value - next) !== 1 || next < 1 || next > value.value.pageCount || (pages.get(next)?.expires ?? 0) > Date.now()) return
    const run = seq, context = getAuthContextVersion()
    const valid = () => run === seq && mounted && active.value && context === getAuthContextVersion()
    timer = setTimeout(() => {
      timer = undefined
      if (!valid() || !canPrefetch() || loading.value || error.value) return
      onStart?.()
      const controller = new AbortController()
      const result = load(next, true, valid, controller.signal)
      preview = { page: next, result, controller }
      void result.catch(() => { /* Only report errors when navigation is requested. */ }).finally(() => {
        if (preview?.result === result) preview = undefined
      })
    }, 140)
    return timer
  }
  // 只为无需解析目录、无需身份的公开文章列表准备相邻一页。
  // 观察分页位置，且必须真的向下滚动，首次进入和短列表不主动请求。
  watch([panel, active, value], ([root, visible, list], _, cleanup) => {
    if (!visible || !root || !list || list.p >= list.pageCount || typeof IntersectionObserver === 'undefined' ||
        !['recent', 'hot', 'good', 'reply', 'perfect', 'qna', 'long'].includes(list.kind)) return
    const pager = root.querySelector('.fp-pagination')
    if (!pager) return
    const next = list.p + 1
    let near = false, down = false, stopped = false, last = window.scrollY
    let scheduled: typeof timer
    function unschedule() {
      if (scheduled && timer === scheduled) cancelPrefetch()
      scheduled = undefined
    }
    function consider() {
      if (stopped) return
      if (!near || !down || last < 160 || loading.value || !canPrefetch()) return unschedule()
      if (!timer) scheduled = prefetch(next, stop)
    }
    function scroll() {
      const y = window.scrollY
      if (y === last) return
      down = y > last
      last = y
      consider()
    }
    const observer = new IntersectionObserver(entries => {
      near = entries.at(-1)?.isIntersecting ?? false
      consider()
    }, { rootMargin: '0px 0px ' + Math.round(window.innerHeight * 1.35) + 'px 0px' })
    function stop() {
      stopped = true
      unschedule()
      observer.disconnect()
      window.removeEventListener('scroll', scroll)
    }
    observer.observe(pager)
    window.addEventListener('scroll', scroll, { passive: true })
    cleanup(stop)
  }, { flush: 'post' })

  async function read(next = requested.value, restore = false) {
    if (!active.value || !mounted || import.meta.env.SSR) return
    cancelPrefetch()
    const pending = restore && preview?.page === next ? preview.result : null
    adopted?.abort()
    adopted = pending ? preview?.controller : undefined
    if (!pending) preview?.controller.abort()
    preview = undefined
    if (!pending) seq++
    const run = seq, context = getAuthContextVersion()
    const valid = () => mounted && active.value && run === seq && context === getAuthContextVersion()
    requested.value = next
    loading.value = true
    // 页底重试时保留提示与按钮的高度，避免文档缩短导致浏览器强制上滚。
    if (!value.value) error.value = ''
    try {
      const cached = restore && !pending && kind.value !== 'search' ? pages.get(next) : undefined
      const page = cached && Date.now() < cached.expires
        ? remember(cached) : await (pending ?? load(next, restore, valid))
      // 等目标页成功才写历史记录。让路由先保存原页滚动位置，再替换可能更短的列表。
      if (!page || !valid()) return
      const move = next !== routePage.value
      if (move) await pushPage(next)
      if (!valid()) return
      show(page)
      // 前进、后退的滚动交给路由。只有主动点击翻页才移到列表开头。
      if (move) void nextTick(() => {
        if (valid() && value.value === page.value) panel.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
      })
    } catch (e) {
      if (!valid()) return
      if (shouldInvalidatePublicSnapshot(e)) {
        if (kind.value !== 'search') for (const page of pages.keys()) removePublicSnapshot(key(page))
        pages.clear()
        value.value = null
      }
      error.value = e instanceof Error ? e.message : '列表读取失败'
    } finally {
      if (valid()) { loading.value = false; adopted = undefined }
    }
  }
  watch([kind, extra, order, routePage], ([k, target, sort, next], [oldKind, oldTarget, oldSort]) => {
    const sameList = k === oldKind && target === oldTarget && sort === oldSort
    if (sameList && loading.value && requested.value === next) {
      // 路由已确认翻页。让新行跟本轮路由一起更新，避免旧列表的链接先全部重新渲染一次。
      const ready = pages.get(next)
      if (ready && Date.now() < ready.expires) show(ready)
      return
    }
    // 浏览器前进、后退或直接导航，不产生新的历史记录。
    if (!sameList || k === 'search') clear()
    else if (value.value?.p === next && Date.now() < expires) {
      invalidate()
      requested.value = next
      error.value = ''
      return
    }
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
