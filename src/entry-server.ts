import { AsyncLocalStorage } from 'node:async_hooks'
import { setSsrReadGate } from './api/http'
import { createSsrUpstreamGate } from './seo/ssrUpstreamGate'
import { fetchDirectoryPage } from './api/v3-directory'
import { decodeHomeBootstrap, fetchHomeRead, HOME_RECENT_TTL_MS, homeReadKeys } from './api/v3-home-reads'
import { createPublicHomeCache, PUBLIC_HOME_CACHE_TTL_MS } from './seo/publicHomeCache'
import { createNicknamePage, createPublicNicknameCache } from './seo/publicNicknameStyles'
import { fetchArticleListing } from './api/v3-article-list'
import { parseQuery, type LocationQuery } from 'vue-router'
import { listingOrder, listingPage } from './seo/listingQuery'
import { v3PublicArticleBody } from './api/v3-content'
import { fetchRecentMembers } from './api/v3-discovery-extras'
import { fetchPublicUser } from './api/v3-public-user'
import { fetchRanking, rankingTitles, type RankingType } from './api/v3-rankings'
import { fetchStatistics } from './api/v3-statistics'
import { renderToString } from 'vue/server-renderer'
import { renderSSRHead } from '@unhead/vue/server'
import { createFishpiApp } from './app'
import {
  fetchRepeaterItems,
  type ArticleFeedKind,
} from './api/fishpi'
import { SSR_PAYLOAD_KEY, type SsrPayload } from './seo/payload'
import { fetchV3Breezemoons } from './api/v3-breezemoons'
import { listMilestones } from './api/v3-milestones'
import { shouldPrefetchSsr } from './seo/ssrRoutes'
import { shouldInvalidatePublicSnapshot } from './utils/publicSnapshots'

// 首页公开模块与跨页面共享的昵称快照使用同一受限队列。
const homePriority = new AsyncLocalStorage<number>()
const upstream = createSsrUpstreamGate()
let onUpstreamRead: (() => void) | undefined
// 只有实际通过 SSR 调度的回源才占主站入口名额，缓存命中与被拒绝的读取不计。
export function observeUpstreamReads(dispatched: () => void) {
  onUpstreamRead = dispatched
}
setSsrReadGate(load => upstream(() => {
  onUpstreamRead?.()
  return load()
}, homePriority.getStore()))
const readPublicHome = createPublicHomeCache(PUBLIC_HOME_CACHE_TTL_MS, 16, 30_000)
const readPublicRecent = createPublicHomeCache(HOME_RECENT_TTL_MS, 4)
const readPublicDirectory = createPublicHomeCache(1_800_000, 8)
const readPublicListing = createPublicHomeCache(300_000, 64)
const readPublicOverview = createPublicHomeCache(300_000, 24)
const readNicknameStyles = createPublicNicknameCache()
const firstScreen = ['recent', 'ranking:checkin:8', 'ranking:online:8'] as const
const homeOrder = [
  ...firstScreen,
  'nickname-styles',
  'hot', 'columnsRecent', 'tags', 'recent-members',
  'columnsHot', 'breezemoons:8', 'repeater:joke',
] as const
type HomeKey = typeof homeOrder[number]
const upstreamOrigin = () => process.env.VITE_API_TARGET || process.env.API_TARGET || 'https://fishpi.cn'

const SSR_PREFETCH_BUDGET_MS = 750
// 最新内容就绪后只给榜单和首屏昵称留一小段时间，其他任务继续填充共享缓存。
const HOME_PREVIEW_MS = 350
const HOME_COMPLETION_BUDGET_MS = 8_000
type WithinBudget = <T>(task: Promise<T>) => Promise<T>
type HomePart = (key: HomeKey, part: SsrPayload) => void
type HomeMode = 'preview' | 'all' | 'recent'

async function prefetchHome(withinBudget: WithinBudget, mode: HomeMode, emit?: HomePart): Promise<SsrPayload> {
  const payload: SsrPayload = { homeReads: decodeHomeBootstrap(null), homeReadExpires: {}, homeRankingExpires: {} }
  const failures: NonNullable<SsrPayload['homeFailures']> = {}
  async function homeRead<T>(key: HomeKey, load: () => Promise<T>, project: (data: T, expires: number) => SsrPayload) {
    const priority = homeOrder.indexOf(key)
    const stale = mode === 'preview' && key !== 'breezemoons:8' && key !== 'repeater:joke'
    let expires = 0
    const cache = key === 'recent' ? readPublicRecent : readPublicHome
    const read = cache(`${upstreamOrigin()}:${key}`, () => homePriority.run(priority, load), stale, expiry => { expires = expiry })
    let part: SsrPayload
    try {
      part = project(await withinBudget(read), expires)
    } catch (error) {
      const failure = shouldInvalidatePublicSnapshot(error) ? 'gone' : 'unavailable'
      failures[key] = failure
      emit?.(key, { homeFailures: { [key]: failure } })
      return
    }
    const { homeReads, homeReadExpires, homeRankingExpires, ...other } = part
    Object.assign(payload.homeReads as object, homeReads)
    Object.assign(payload.homeReadExpires!, homeReadExpires)
    Object.assign(payload.homeRankingExpires!, homeRankingExpires)
    Object.assign(payload, other)
    emit?.(key, part)
    return part
  }
  const readFeed = (key: typeof homeReadKeys[number]) => homeRead(key, () => fetchHomeRead(key), (value, expires) => ({
    homeReads: { [key]: value }, homeReadExpires: { [key]: expires },
  }))
  if (mode === 'recent') return await readFeed('recent') ?? { homeFailures: failures }
  await Promise.all([
    ...homeReadKeys.map(readFeed),
    homeRead('ranking:checkin:8', () => fetchRanking('checkin', 1, undefined, 8, 'omit'),
      (homeCheckinRanking, checkin) => ({ homeCheckinRanking, homeRankingExpires: { checkin } })),
    homeRead('ranking:online:8', () => fetchRanking('online', 1, undefined, 8, 'omit'),
      (homeOnlineRanking, online) => ({ homeOnlineRanking, homeRankingExpires: { online } })),
    homeRead('recent-members', fetchRecentMembers, (recentMembers, recentMembersExpires) => ({ recentMembers, recentMembersExpires })),
    homeRead('breezemoons:8', () => fetchV3Breezemoons(1, 8),
      (homeBreezemoonPage, expires) => ({ homeBreezemoonPage, homeBreezemoonFetchedAt: expires - PUBLIC_HOME_CACHE_TTL_MS })),
    homeRead('repeater:joke', () => fetchRepeaterItems('joke'), (repeater, repeaterExpires) => ({ repeater, repeaterExpires })),
  ])
  if (Object.keys(failures).length) payload.homeFailures = failures
  return { homeCheckinRanking: null, homeOnlineRanking: null, recentMembers: null, homeBreezemoonPage: null, ...payload }
}

async function prefetch(url: string, mode: HomeMode = 'preview', emit?: HomePart): Promise<SsrPayload> {
  const path = url.split('?')[0] || '/'
  if (!shouldPrefetchSsr(path)) return {}

  const budget = mode === 'preview' ? SSR_PREFETCH_BUDGET_MS : HOME_COMPLETION_BUDGET_MS
  let timer: ReturnType<typeof setTimeout> | undefined
  let previewTimer: ReturnType<typeof setTimeout> | undefined
  let finishPreview: (() => void) | undefined
  let latestReady = false, previewElapsed = false
  const deadline = new Promise<never>((_, reject) => {
    const stop = () => reject(new Error('SSR prefetch deadline'))
    timer = setTimeout(stop, budget)
    if (mode === 'preview' && path === '/') {
      finishPreview = () => { if (latestReady && previewElapsed) stop() }
      previewTimer = setTimeout(() => { previewElapsed = true; finishPreview?.() }, HOME_PREVIEW_MS)
    }
  })
  let upstreamCaptcha = false
  const observed: WithinBudget = task => Promise.race([task, deadline]).catch(error => {
    if (['captcha', 'captcha_required', 'ssr_upstream_captcha'].includes(error?.code)) upstreamCaptcha = true
    throw error
  })
  try {
    const payload = path === '/' ? await prefetchHome(observed, mode, (key, part) => {
      if (key === 'recent') { latestReady = true; finishPreview?.() }
      emit?.(key, part)
    }) : await observed(prefetchPage(path, parseQuery(url.slice(path.length))))
    return { ...payload, ...(upstreamCaptcha ? { upstreamCaptcha: true } : {}) }
  } catch {
    return upstreamCaptcha ? { upstreamCaptcha: true } : {}
  } finally {
    clearTimeout(timer)
    clearTimeout(previewTimer)
  }
}

async function publicListing(kind: ArticleFeedKind, query: LocationQuery, extra = '') {
  const p = listingPage(query.p), order = listingOrder(kind, query.order)
  let expires = 0
  const page = await readPublicListing(JSON.stringify([upstreamOrigin(), kind, extra, order, p]),
    () => fetchArticleListing(kind, extra, order, p, 'omit'), true, expiry => { expires = expiry })
  return { ...page, expires }
}

async function prefetchPage(path: string, query: LocationQuery): Promise<SsrPayload> {
  if (path === '/statistic') return { statistics: await fetchStatistics() }
  if (path === '/milestones') return { milestonePage: await readPublicOverview(`${upstreamOrigin()}:milestones`, () => listMilestones(), true) }
  const articleMatch = path.match(/^\/article\/([^/]+)$/)
  if (articleMatch) {
    const article = await v3PublicArticleBody(articleMatch[1])
    return { article }
  }

  const memberMatch = path.match(/^\/member\/([^/]+)$/)
  if (memberMatch) {
    const { userCity: _city, userOnlineFlag: _online, ...member } = await fetchPublicUser(decodeURIComponent(memberMatch[1]), undefined, { includeLoginTime: true })
    return { member }
  }

  if (path === '/domains' || path === '/tags') {
    const kind = path === '/domains' ? 'domains' : 'tags'
    return { directoryPage: await readPublicDirectory(`${upstreamOrigin()}:${kind}:1`, () => fetchDirectoryPage(kind), true) }
  }

  if (path === '/breezemoons') {
    return { breezemoonPage: await fetchV3Breezemoons(1, 20) }
  }

  const ranking = path.match(/^\/top\/([^/]+)$/)?.[1]
  if (ranking && ranking !== 'articleViews' && Object.hasOwn(rankingTitles, ranking)) return { rankingPage: await readPublicOverview(`${upstreamOrigin()}:ranking:${ranking}`, () => fetchRanking(ranking as RankingType), true) }

  if (path === '/repeater') {
    return { repeater: await fetchRepeaterItems() }
  }

  const listMap: Record<string, ArticleFeedKind> = {
    '/hot': 'hot',
    '/recent': 'recent',
    '/recent/long': 'long',
    '/recent/hot': 'hot',
    '/recent/good': 'good',
    '/recent/reply': 'reply',
    '/column': 'long',
    '/qna': 'qna',
    '/perfect': 'perfect',
    '/good': 'good',
  }
  if (listMap[path]) {
    const kind = listMap[path]
    return { articleListing: await publicListing(kind, query) }
  }

  const domainMatch = path.match(/^\/domain\/([^/]+)$/)
  if (domainMatch) {
    return {
      articleListing: await publicListing('domain', query, decodeURIComponent(domainMatch[1])),
    }
  }

  const tagMatch = path.match(/^\/tag\/([^/]+)$/)
  if (tagMatch) {
    return {
      articleListing: await publicListing('tag', query, decodeURIComponent(tagMatch[1])),
    }
  }
  return {}
}

async function prefetchNicknameStyles(url: string, completion = false) {
  const path = url.split('?')[0] || '/'
  if (!shouldPrefetchSsr(path) || !/^\/(?:$|(?:article|member|top|recent|domain|tag)\/|recent$|hot$|column$|good$|perfect$|qna$|breezemoons$)/.test(path)) return
  // 冷启动时和页面数据并行。慢请求继续填充缓存，不能拖住整页。
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      homePriority.run(homeOrder.indexOf('nickname-styles'), () => readNicknameStyles(upstreamOrigin())),
      new Promise<undefined>(resolve => {
        const budget = completion ? HOME_COMPLETION_BUDGET_MS : HOME_PREVIEW_MS
        timer = setTimeout(() => resolve(undefined), budget)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/** 站内导航、缺项和重试只读取固定的公开首页，不接受调用方传入的 URL 或身份。 */
export async function readHomePayload(emit?: HomePart, only?: 'recent'): Promise<SsrPayload> {
  if (only === 'recent') return prefetch('/', 'recent', emit)
  const boards: SsrPayload = {}
  let names: Promise<SsrPayload> | undefined
  let remaining = 2
  // 昵称只投影榜单中的 ID。不要为它们等待标签、专栏等无关资源。
  const full = prefetch('/', 'all', (key, part) => {
    emit?.(key, part)
    if (key !== 'ranking:checkin:8' && key !== 'ranking:online:8') return
    Object.assign(boards, part)
    if (--remaining > 0) return
    names = snapshot.then(styles => {
      const projected: SsrPayload = {}
      if (styles && styles.expiresAt > Date.now()) {
        const { page, lookup } = createNicknamePage(styles)
        for (const board of [boards.homeCheckinRanking, boards.homeOnlineRanking]) {
          for (const row of board?.list ?? []) if (row.user) lookup(row.user.id)
        }
        if (Object.keys(page.styles).length) projected.nicknamePage = page
      }
      emit?.('nickname-styles', projected)
      return projected
    })
  })
  const snapshot = prefetchNicknameStyles('/', true)
  const payload = await full
  return { ...payload, ...await names }
}

export async function render(url: string) {
  const [payload, snapshot] = await Promise.all([prefetch(url), prefetchNicknameStyles(url)])
  // Clone before render — views consume the live payload during SSR.
  const clientPayload = JSON.parse(JSON.stringify(payload)) as typeof payload

  const { app, router, head } = createFishpiApp()
  app.provide(SSR_PAYLOAD_KEY, payload)
  await router.push(url)
  await router.isReady()

  const names = snapshot && snapshot.expiresAt > Date.now() ? createNicknamePage(snapshot) : undefined
  const ctx = { modules: new Set<string>(), nickname: names?.lookup }
  const appHtml = await renderToString(app, ctx)
  if (names && Object.keys(names.page.styles).length) clientPayload.nicknamePage = names.page
  const headPayload = await renderSSRHead(head)

  return {
    appHtml,
    headPayload,
    payload: clientPayload,
    modules: ctx.modules || new Set<string>(),
    status: Number(router.currentRoute.value.meta.errorCode) || 200,
  }
}
