import { createSSRApp, type App } from 'vue'
import { createPinia, type Pinia } from 'pinia'
import { trackPendingWrites } from './updates/pendingWrites'
import { createHead as createClientHead } from '@unhead/vue/client'
import { createHead as createServerHead } from '@unhead/vue/server'
import AppRoot from './App.vue'
import { createAppRouter, publicViews } from './router'
import { preloadOnIntent } from './router/preloadOnIntent'
import { installBff } from './api/bff-client'
import type { SsrPayload } from './seo/payload'
import { createHomePublic, HOME_PUBLIC } from './seo/homePublic'
import type { Router } from 'vue-router'
import './styles/base.css'
import './packs'
import './styles/inner-pages.css'

export interface FishpiAppContext {
  app: App
  router: Router
  pinia: Pinia
  head: ReturnType<typeof createClientHead> | ReturnType<typeof createServerHead>
}

export function createFishpiApp(initial?: SsrPayload): FishpiAppContext {
  const app = createSSRApp(AppRoot)
  const pinia = createPinia()
  if (!import.meta.env.SSR) pinia.use(trackPendingWrites)
  const head = import.meta.env.SSR ? createServerHead() : createClientHead()
  const router = createAppRouter()

  // 纯 CSR 开发服务器没有 Node SSR 入口。
  if (!import.meta.env.SSR && (!import.meta.env.DEV || document.getElementById('app')?.hasChildNodes())) {
    app.provide(HOME_PUBLIC, createHomePublic(() => router.currentRoute.value.name === 'home', initial))
  }
  app.use(pinia)
  if (!import.meta.env.SSR) app.onUnmount(installBff(app, router, pinia))
  app.use(router)
  app.use(head)
  if (!import.meta.env.SSR) app.onUnmount(preloadOnIntent(router, publicViews))

  return { app, router, pinia, head }
}
