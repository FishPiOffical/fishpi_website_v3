import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { EXTENSION_MARKET_ORIGIN } from '@/utils/extensionMarket'

interface WebExtensionHost {
  update(href: string): 'ready' | 'reload'
  hadScripts(): boolean
  dispose(): void
}

/** The marketplace module exports a factory; importing it does not activate any user code. */
export function useExtensionMarket() {
  const auth = useAuthStore()
  const route = useRoute()
  let host: WebExtensionHost | undefined
  let session: AbortController | undefined
  let cancelIdle: (() => void) | undefined
  let needsFreshDocument = false
  let reloading = false
  let loadNumber = 0

  function dispose() {
    cancelIdle?.()
    cancelIdle = undefined
    session?.abort()
    session = undefined
    host?.dispose()
    host = undefined
  }

  function reloadWhenReady() {
    // Logout clears the local identity before the server has revoked its refresh cookie.
    if (!needsFreshDocument || reloading || auth.logoutPending || auth.loading) return
    reloading = true
    window.location.reload()
  }

  function applyRoute() {
    if (!host || needsFreshDocument) return
    try {
      if (host.update(window.location.href) !== 'reload') return
    } catch {
      console.warn('扩展未能应用到当前页面。')
      return
    }
    needsFreshDocument = true
    dispose()
    reloadWhenReady()
  }

  function changeOwner(userId: string | undefined) {
    // A classic script may leave listeners or timers behind. Only a fresh document
    // can ensure those effects cannot follow a different account.
    if (host?.hadScripts()) needsFreshDocument = true
    dispose()
    if (!userId || !/^\d{1,19}$/.test(userId) || needsFreshDocument) return
    const controller = new AbortController()
    session = controller
    const load = async () => {
      if (controller.signal.aborted) return
      // ES modules are cached by URL for the document lifetime, even with no-store.
      // A fresh login must re-read enabled items. The fragment stays in the browser.
      const url = `${EXTENSION_MARKET_ORIGIN}/api/items/${userId}/web-v3.js#${++loadNumber}`
      try {
        const market = await import(/* @vite-ignore */ url)
        if (controller.signal.aborted) return
        host = market.createWebHost({ userId, signal: controller.signal })
        applyRoute()
      } catch {
        if (controller.signal.aborted) return
        dispose()
        console.warn('扩展市场暂时无法加载，刷新页面可重试。')
      }
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => void load(), { timeout: 3000 })
      cancelIdle = () => window.cancelIdleCallback(id)
    } else {
      const id = window.setTimeout(() => void load(), 1000)
      cancelIdle = () => window.clearTimeout(id)
    }
  }

  onMounted(() => {
    const owner = () => auth.isLoggedIn ? auth.account?.oId : undefined
    watch(owner, changeOwner, { immediate: true, flush: 'sync' })
    watch(() => route.fullPath, applyRoute, { flush: 'post' })
    watch([owner, () => auth.logoutPending, () => auth.loading], reloadWhenReady, { flush: 'post' })
  })
  onBeforeUnmount(dispose)
}
