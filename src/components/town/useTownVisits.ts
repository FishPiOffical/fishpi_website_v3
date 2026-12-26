import { computed, nextTick, onBeforeUnmount, useTemplateRef, watch, type Ref } from 'vue'
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router'
import { townStop, type TownStop, type ValleyRoute } from '@/api/v3-town'
import { pondChapter } from './pond/pond'
import { petPanelHash } from '@/components/pets/petNavigation'
import { townTrail, type TownPanel } from './town'

export const destinations = {
  farm: '农场', pets: '家园', cultivation: '修仙', parking: '车库', partners: '搭子', garden: '钱包',
} as const
export type Destination = keyof typeof destinations
const targets: Record<Destination, string[]> = {
  farm: ['tab', 'plot', 'puzzle'], pets: ['route', 'region'], cultivation: ['tab', 'route', 'region', 'practice', 'petId'],
  parking: ['host', 'route', 'region'], partners: ['tab', 'peer', 'route', 'region'], garden: ['tab', 'id'],
}
const returns: Record<TownPanel, string> = {
  home: '回小院', pet: '回伙伴身边', delivery: '回驿站', market: '回鱼丸摊', book: '回收藏',
  walk: '继续逛', valley: '回青竹谷', pond: '回池塘', harvest: '回夜市', album: '回画册', window: '回小展', post: '回两岸通邮',
  shift: '回换班掌勺', guide: '回小镇导游', host: '回一日东家', exhibit: '回三年小展', flower: '回花市',
}
function destination(value: unknown) {
  return typeof value === 'string' && Object.hasOwn(destinations, value) ? value as Destination : undefined
}
// 小镇用 page 记来处。钱包的页码单独保存，切换游戏时不带上一个游戏的参数。
function options(key: Destination, query: LocationQuery, standalone: boolean): LocationQueryRaw {
  const result: LocationQueryRaw = {}
  for (const field of targets[key]) if (typeof query[field] === 'string') result[field] = query[field]
  const page = query[standalone ? 'ledgerPage' : 'page']
  if (key === 'garden' && typeof page === 'string') result[standalone ? 'page' : 'ledgerPage'] = page
  return result
}
function petHash(key: Destination, hash: string) {
  return key === 'pets' ? petPanelHash(hash) : ''
}

export function useTownVisits({ panel, stop, trail, openPlot, open }: {
  panel: Ref<TownPanel>
  stop: Ref<TownStop | undefined>
  trail: Ref<ValleyRoute>
  openPlot: (plot: number, source: HTMLElement) => boolean
  open: (page: TownPanel) => Promise<void>
}) {
  const route = useRoute()
  const router = useRouter()
  const room = computed(() => destination(route.query.visit))
  const home = useTemplateRef<HTMLElement>('home')
  const bar = useTemplateRef<HTMLElement>('bar')
  // 各玩法都有自己的 tab。出门时单独保留池塘章节，返回时还能继续选路或试灯。
  const chapter = computed(() => panel.value === 'pond'
    ? pondChapter(room.value ? route.query.pondTab : route.query.tab) : undefined)
  const onTables = computed(() => panel.value === 'harvest'
    && (room.value ? route.query.harvestTab : route.query.tab) === 'tables')
  const backLabel = computed(() => chapter.value === 'trail' ? '回荷塘小路'
    : chapter.value === 'lights' ? '回渡口点灯' : onTables.value ? '回丰收换桌' : returns[panel.value])
  const scene = computed(() => {
    const page = panel.value
    return {
      page: page !== 'home' ? page : undefined,
      pondTab: chapter.value,
      harvestTab: onTables.value ? 'tables' : undefined,
      stop: page === 'walk' ? stop.value ?? townStop(route.query.stop) : undefined,
      trail: page === 'valley' || page === 'book' ? (room.value ? townTrail(route.query.trail) : trail.value) : undefined,
    }
  })
  const standalone = computed(() => {
    const key = room.value
    if (!key) return '/town'
    const { page, stop, trail, pondTab, harvestTab } = scene.value
    return { path: '/' + key, query: { from: 'town', back: page, stop, trail, pondTab, harvestTab, ...options(key, route.query, true) },
      hash: petHash(key, route.hash) }
  })
  let trigger: HTMLElement | undefined
  let top = 0
  let returning = false
  let active = true
  function resetVisit() {
    trigger = undefined
    top = 0
    returning = false
  }
  async function enter(key: Destination, query: LocationQuery = {}, hash = '', source?: HTMLElement) {
    const place = scene.value
    const to = { path: '/town', query: { ...place, visit: key, ...options(key, query, false) }, hash: petHash(key, hash) }
    // 整次出门只占一条历史记录，后退一次就能回到出发位置。
    if (room.value) return router.replace(to)
    const opener = source ?? (document.activeElement instanceof HTMLElement ? document.activeElement : undefined)
    // 走路和选择山谷路线不会改地址。出门时补记到原历史项，整页刷新后也可直接后退。
    if ((place.stop && place.stop !== route.query.stop) || (place.trail && place.trail !== route.query.trail)) {
      const failure = await router.replace({ path: '/town', query: { ...route.query, ...place }, hash: route.hash })
      if (failure || route.path !== '/town' || room.value || !active) return
    }
    trigger = opener
    top = window.scrollY
    return router.push({ ...to, state: { townOrigin: route.fullPath } })
  }
  function leave() {
    if (returning || !room.value) return
    const { back, townOrigin } = router.options.history.state
    if (typeof back === 'string' && back === townOrigin && /^\/town(?:[?#]|$)/.test(back)
      && !destination(router.resolve(back).query.visit)) {
      returning = true
      router.back()
    } else {
      // 直接打开分享地址时，不能把人送回来源网站。
      const query = chapter.value ? { page: 'pond', tab: chapter.value }
        : onTables.value ? { page: 'harvest', tab: 'tables' } : scene.value
      void router.replace({ path: '/town', query })
    }
  }
  // 仅处理小镇内的普通同站点击。链接本身仍是原地址，复制、新标签打开和独立页面不受影响。
  function follow(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
    if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')
      || anchor.origin !== location.origin || !anchor.pathname.startsWith('/')) return
    // 农场的送货、换粮和开饭入口直接翻到相应手记，手机上也能看见操作区。
    if (room.value === 'farm' && anchor.pathname === '/town') {
      const page = new URLSearchParams(anchor.search).get('page') ?? 'home'
      if (page === 'harvest' && onTables.value && new URLSearchParams(anchor.search).get('tab') === 'tables') {
        event.preventDefault()
        leave()
        return
      }
      if (page !== 'delivery' && page !== 'pet' && page !== 'home' && page !== 'pond' && page !== 'flower') return
      event.preventDefault()
      if (page === panel.value) leave()
      else {
        trigger = undefined
        void open(page)
      }
      return
    }
    const key = destination(anchor.pathname.slice(1))
    if (!key) return
    const { query, hash } = router.resolve(anchor.pathname + anchor.search + anchor.hash)
    if (!room.value && query.from !== 'town') return
    event.preventDefault()
    if (!room.value && key === 'farm' && typeof query.plot === 'string' && /^[123]$/.test(query.plot)
      && openPlot(Number(query.plot), anchor)) return
    void enter(key, query, hash, anchor)
  }
  onBeforeUnmount(() => { active = false })
  watch(room, async (key, previous) => {
    returning = false
    if (key && !previous && !trigger) {
      top = window.scrollY
      if (document.activeElement instanceof HTMLElement) trigger = document.activeElement
    }
    await nextTick()
    if (!active || key !== room.value || route.path !== '/town') return
    if (key) {
      if (!bar.value?.contains(document.activeElement)) bar.value?.focus({ preventScroll: true })
      bar.value?.scrollIntoView({ block: 'start', behavior: 'instant' })
    } else {
      const target = trigger?.isConnected && home.value?.contains(trigger) ? trigger : home.value
      target?.focus({ preventScroll: true })
      if (trigger) window.scrollTo({ top, behavior: 'instant' })
      trigger = undefined
    }
  })
  return { room, backLabel, standalone, enter, leave, follow, resetVisit, chapter, onTables }
}
