import { onMounted, onScopeDispose, provide, ref, watch } from 'vue'
import type { Router, RouteLocationNormalized } from 'vue-router'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { v3ArticleBody, v3ArticleComments } from '@/api/v3-content'
import type { useAuthStore } from '@/stores/auth'

interface ArticleRead {
  body: ReturnType<typeof v3ArticleBody>
  comments: ReturnType<typeof v3ArticleComments>
  controller: AbortController
}

interface Opening {
  to: RouteLocationNormalized
  link: HTMLAnchorElement
  context: number
  controller: AbortController
  reader?: string
  read?: ArticleRead
  ready: Promise<void>
}

export type TakeArticleRead = (id: string, reader: string) => ArticleRead | undefined

/** 一次点击、一次导航、一次交接。受限正文不进入路由、历史记录、Pinia 或跨页缓存。 */
export function useArticleNavigation(router: Router, auth: ReturnType<typeof useAuthStore>, restoring: () => boolean) {
  const phase = ref<'idle' | 'reading' | 'slow' | 'timeout'>('idle')
  const reader = () => [getAuthContextVersion(), !!auth.accessToken, auth.account?.oId || ''].join(':')
  const guarded = new WeakSet<RouteLocationNormalized>()
  let intent: HTMLAnchorElement | null = null
  let pending: Opening | undefined
  let intentTimer: ReturnType<typeof setTimeout>
  let timers: ReturnType<typeof setTimeout>[] = []

  function reset(adopt = false) {
    if (pending) {
      pending.link.removeAttribute('data-opening-article')
      if (!adopt) pending.controller.abort()
      pending = undefined
    }
    timers.forEach(clearTimeout)
    timers = []
    phase.value = 'idle'
  }

  function cancel() {
    const link = pending?.link
    reset()
    link?.focus({ preventScroll: true })
  }

  function capture(event: MouseEvent) {
    intent = null
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
    if (!link || link.origin !== location.origin || link.search || link.hash || link.hasAttribute('download') ||
        (link.target && link.target !== '_self') || !/^\/article\/\d{1,32}$/.test(link.pathname)) return
    if (pending?.to.fullPath === link.pathname) {
      event.preventDefault()
      return
    }
    // 仍由 RouterLink 处理。只有本次点击实际触发导航，且已经通过离页守卫，才读正文。
    intent = link
    clearTimeout(intentTimer)
    intentTimer = setTimeout(() => { intent = null }, 0)
  }

  function begin(to: RouteLocationNormalized, from: RouteLocationNormalized) {
    const link = intent
    intent = null
    reset()
    const list = from.meta.list && from.meta.list !== 'search'
    const saved = ['long', 'followingArticles', 'watchingArticles', 'articlesAnonymous'].includes(String(from.meta.memberTab))
    if (!link || to.name !== 'article' || to.fullPath !== link.pathname || (!auth.initialized && !restoring()) ||
        !(list || saved || from.meta.watchTab || ['home', 'member', 'stars', 'notifications'].includes(String(from.name)))) return

    const id = String(to.params.id)
    const controller = new AbortController()
    const { signal } = controller
    let finish!: () => void
    const ready = new Promise<void>(resolve => { finish = resolve })
    const opening: Opening = { to, link, context: getAuthContextVersion(), controller, ready }
    function startRead() {
      if (pending !== opening || signal.aborted) return
      if (!auth.initialized || opening.context !== getAuthContextVersion()) return finish()
      opening.reader = reader()
      const body = v3ArticleBody(id, !!auth.accessToken, signal)
      const comments = v3ArticleComments(id, 1, true, signal)
      opening.read = { body, comments, controller }
      // 正文失败也交给详情页原有的错误和重试流程。评论慢不拦截正文，拒绝访问则提前结束。
      body.then(finish, finish)
      comments.catch(error => {
        if (error instanceof ApiError && [401, 403, 404, 410].includes(error.status)) finish()
      })
    }
    guarded.add(to)
    pending = opening
    signal.addEventListener('abort', finish, { once: true })
    // 首屏点得很快时共用正在执行的登录恢复，不先发一次游客读取。
    if (auth.initialized) startRead()
    else void auth.restore().then(startRead, finish)
    link.setAttribute('data-opening-article', '')
    timers = [
      setTimeout(() => { phase.value = 'reading' }, 150),
      setTimeout(() => { phase.value = 'slow' }, 800),
      setTimeout(() => {
        reset()
        phase.value = 'timeout'
        timers.push(setTimeout(() => { phase.value = 'idle' }, 5000))
      }, 15000),
    ]
  }

  const take: TakeArticleRead = (id, identity) => {
    if (!pending || pending.to !== router.currentRoute.value || pending.to.params.id !== id ||
        pending.reader !== identity || reader() !== identity) return
    const { read } = pending
    reset(true)
    return read
  }
  provide('takeArticleRead', take)
  watch(reader, () => {
    if (pending && !pending.reader && pending.context === getAuthContextVersion()) return
    reset()
  }, { flush: 'sync' })

  function onKey(event: KeyboardEvent) {
    if (pending && event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) cancel()
  }
  const cleanup: (() => void)[] = []
  onMounted(() => {
    document.addEventListener('keydown', onKey)
    cleanup.push(
      router.beforeEach(begin),
      router.beforeResolve(async to => {
        if (!guarded.has(to)) return
        if (pending?.to !== to) return false
        await pending.ready
        if (pending?.to !== to || pending.context !== getAuthContextVersion()) return false
        // 恢复暂时失败，由原详情页展示登录/读取重试。
        if (!pending.read) { reset(); return true }
        return pending.reader === reader()
      }),
      router.afterEach((to, _from, failure) => {
        if (pending?.to === to && failure) reset()
      }),
      router.onError((_error, to) => { if (pending?.to === to) reset() }),
    )
  })
  onScopeDispose(() => {
    if (!import.meta.env.SSR) document.removeEventListener('keydown', onKey)
    cleanup.forEach(stop => stop())
    clearTimeout(intentTimer)
    reset()
  })

  return { capture, phase, cancel }
}
