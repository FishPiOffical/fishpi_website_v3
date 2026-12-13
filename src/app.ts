import { createSSRApp, type App } from 'vue'
import { createPinia, type Pinia } from 'pinia'
import { createHead as createClientHead } from '@unhead/vue/client'
import { createHead as createServerHead } from '@unhead/vue/server'
import AppRoot from './App.vue'
import { createAppRouter } from './router'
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

export function createFishpiApp(): FishpiAppContext {
  const app = createSSRApp(AppRoot)
  const pinia = createPinia()
  const head = import.meta.env.SSR ? createServerHead() : createClientHead()
  const router = createAppRouter()

  // 纯 CSR 开发服务器没有 Node SSR 入口。
  if (!import.meta.env.SSR && (!import.meta.env.DEV || document.getElementById('app')?.hasChildNodes())) {
    app.provide(HOME_PUBLIC, createHomePublic(() => router.currentRoute.value.name === 'home'))
  }
  app.use(pinia)
  app.use(router)
  app.use(head)

  return { app, router, pinia, head }
}
