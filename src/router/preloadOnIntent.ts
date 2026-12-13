import type { Router } from 'vue-router'

type PublicViews = Record<'home' | 'article' | 'list', () => Promise<unknown>>

// 仅预热公开路由的代码。悬停、聚焦和触屏按下均不读取正文、搜索词或用户数据。
export function preloadOnIntent(router: Router, views: PublicViews) {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  const loaded = new Set<keyof PublicViews>()
  const controller = new AbortController()
  const { signal } = controller
  let timer: ReturnType<typeof setTimeout> | undefined
  function prepare(event: Event) {
    clearTimeout(timer)
    if (loaded.size === 3 || connection?.saveData || connection?.effectiveType?.includes('2g')) return
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="/"]') : null
    if (!link || link.origin !== location.origin || link.target === '_blank' || link.hasAttribute('download')) return
    const preload = () => {
      if (!link.isConnected || link.pathname === router.currentRoute.value.path) return
      const target = router.resolve(link.pathname)
      const key = target.name === 'home' ? 'home' : target.name === 'article' ? 'article' : target.meta.list ? 'list' : null
      if (!key || loaded.has(key)) return
      loaded.add(key)
      void views[key]().catch(() => loaded.delete(key))
    }
    if (event.type === 'pointerover') {
      timer = setTimeout(() => { if (link.matches(':hover')) preload() }, 80)
    } else preload()
  }
  for (const name of ['pointerover', 'pointerdown', 'focusin']) {
    document.addEventListener(name, prepare, { passive: true, signal })
  }
  return () => { clearTimeout(timer); controller.abort() }
}
