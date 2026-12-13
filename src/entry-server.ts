import { AsyncLocalStorage } from 'node:async_hooks'
import { setSsrReadGate } from './api/http'
import { createSsrUpstreamGate } from './seo/ssrUpstreamGate'
import { fetchDirectoryPage } from './api/v3-directory'
import { fetchHomeBootstrap, fetchHomeRead, type HomeRead } from './api/v3-home-reads'
import { createPublicHomeCache, PUBLIC_HOME_CACHE_TTL_MS } from './seo/publicHomeCache'
import { createNicknamePage, createPublicNicknameCache } from './seo/publicNicknameStyles'
import { fetchArticleListing } from './api/v3-article-list'
import { fetchRecentMembers } from './api/v3-discovery-extras'
import { fetchPublicUser } from './api/v3-public-user'
import { fetchRanking, rankingTitles, type RankingType } from './api/v3-rankings'
import { fetchStatistics } from './api/v3-statistics'
import { renderToString } from 'vue/server-renderer'
import { renderSSRHead } from '@unhead/vue/server'
import { createFishpiApp } from './app'
import {
  fetchArticle,
  fetchRepeaterItems,
  type ArticleFeedKind,
} from './api/fishpi'
import { SSR_PAYLOAD_KEY, type SsrPayload } from './seo/payload'
import { fetchV3Breezemoons } from './api/v3-breezemoons'
import { listMilestones } from './api/v3-milestones'
import { shouldPrefetchSsr } from './seo/ssrRoutes'

// 首页公开模块与跨页面共享的昵称快照使用同一受限队列。
const homePriority = new AsyncLocalStorage<number>()
const upstream = createSsrUpstreamGate()
setSsrReadGate(load => upstream(load, homePriority.getStore()))
const readPublicHome = createPublicHomeCache(PUBLIC_HOME_CACHE_TTL_MS, 16, 30_000)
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
type WithinBudget = <T>(task: Promise<T>) => Promise<T>

async function prefetchHome(withinBudget: WithinBudget): Promise<SsrPayload> {
  const expires: Partial<Record<HomeRead, number>> = {}
  const rankingExpires: Partial<Record<'checkin' | 'online', number>> = {}
  let recentMembersExpires: number | undefined
  let homeBreezemoonFetchedAt: number | undefined
  const foreground: Promise<unknown>[] = []
  let stopWaiting!: () => void
  const cutoff = new Promise<never>((_, reject) => {
    stopWaiting = () => reject(new Error('SSR first screen ready'))
  })
  function homeRead<T>(key: HomeKey, load: () => Promise<T>, onExpiry?: (expires: number) => void) {
    const priority = homeOrder.indexOf(key)
    const stale = key !== 'breezemoons:8' && key !== 'repeater:joke'
    const read = readPublicHome(`${upstreamOrigin()}:${key}`, () => homePriority.run(priority, load), stale, onExpiry)
    const result = withinBudget(read.catch(error => {
      // Resource and status only: never log upstream bodies, credentials or request headers.
      if (error?.code !== 'ssr_deferred') console.warn('[SSR homepage] preload failed', key, typeof error?.status === 'number' ? error.status : 'network')
      throw error
    }))
    if (priority >= firstScreen.length) return Promise.race([result, cutoff])
    foreground.push(result)
    return result
  }
  const tasks = [
    fetchHomeBootstrap(key => homeRead(key, () => fetchHomeRead(key), expiry => { expires[key] = expiry })),
    homeRead('ranking:checkin:8', () => fetchRanking('checkin', 1, undefined, 8, 'omit'), expiry => { rankingExpires.checkin = expiry }),
    homeRead('ranking:online:8', () => fetchRanking('online', 1, undefined, 8, 'omit'), expiry => { rankingExpires.online = expiry }),
    homeRead('recent-members', fetchRecentMembers, expiry => { recentMembersExpires = expiry }),
    homeRead('breezemoons:8', () => fetchV3Breezemoons(1, 8), expiry => { homeBreezemoonFetchedAt = expiry - PUBLIC_HOME_CACHE_TTL_MS }),
    homeRead('repeater:joke', () => fetchRepeaterItems('joke')),
  ]
  // Keep completed secondary results. Outstanding loads still populate the shared cache.
  void Promise.allSettled(foreground).then(stopWaiting)
  const settled = await Promise.allSettled(tasks)
  const val = <T>(i: number, fallback: T): T =>
    settled[i].status === 'fulfilled' ? (settled[i] as PromiseFulfilledResult<T>).value : fallback
  return {
    homeReads: val(0, null),
    homeReadExpires: { ...expires },
    homeCheckinRanking: val(1, null),
    homeOnlineRanking: val(2, null),
    homeRankingExpires: { ...rankingExpires },
    recentMembers: val(3, null),
    recentMembersExpires,
    homeBreezemoonPage: val(4, null),
    homeBreezemoonFetchedAt,
    repeater: val(5, undefined),
  }
}

async function prefetch(url: string): Promise<SsrPayload> {
  const path = url.split('?')[0] || '/'
  if (!shouldPrefetchSsr(path)) return {}

  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('SSR prefetch deadline')), SSR_PREFETCH_BUDGET_MS)
  })
  const withinBudget: WithinBudget = task => Promise.race([task, deadline])
  let upstreamCaptcha = false
  const observed: WithinBudget = task => withinBudget(task).catch(error => {
    if (['captcha', 'captcha_required', 'ssr_upstream_captcha'].includes(error?.code)) upstreamCaptcha = true
    throw error
  })
  try {
    // Each home resource shares the deadline but keeps its own successful result.
    const payload = path === '/' ? await prefetchHome(observed) : await observed(prefetchPage(path))
    return { ...payload, ...(upstreamCaptcha ? { upstreamCaptcha: true } : {}) }
  } catch {
    return upstreamCaptcha ? { upstreamCaptcha: true } : {}
  } finally {
    clearTimeout(timer)
  }
}

function publicListing(kind: ArticleFeedKind, extra = '') {
  return readPublicListing(JSON.stringify([upstreamOrigin(), kind, extra]), () => fetchArticleListing(kind, extra), true)
}

async function prefetchPage(path: string): Promise<SsrPayload> {
  if (path === '/statistic') return { statistics: await fetchStatistics() }
  if (path === '/milestones') return { milestonePage: await readPublicOverview(`${upstreamOrigin()}:milestones`, () => listMilestones(), true) }
  const articleMatch = path.match(/^\/article\/([^/]+)$/)
  if (articleMatch) {
    const article = await fetchArticle(articleMatch[1])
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
  if (ranking && Object.hasOwn(rankingTitles, ranking)) return { rankingPage: await readPublicOverview(`${upstreamOrigin()}:ranking:${ranking}`, () => fetchRanking(ranking as RankingType), true) }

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
    return { articleListing: await publicListing(kind) }
  }

  const domainMatch = path.match(/^\/domain\/([^/]+)$/)
  if (domainMatch) {
    return {
      articleListing: await publicListing('domain', decodeURIComponent(domainMatch[1])),
    }
  }

  const tagMatch = path.match(/^\/tag\/([^/]+)$/)
  if (tagMatch) {
    return {
      articleListing: await publicListing('tag', decodeURIComponent(tagMatch[1])),
    }
  }
  return {}
}

async function prefetchNicknameStyles(url: string) {
  const path = url.split('?')[0] || '/'
  if (!shouldPrefetchSsr(path) || !/^\/(?:$|(?:article|member|top|recent|domain|tag)\/|recent$|hot$|column$|good$|perfect$|qna$|breezemoons$)/.test(path)) return
  // 冷启动时和页面数据并行。慢请求继续填充缓存，不能拖住整页。
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      homePriority.run(homeOrder.indexOf('nickname-styles'), () => readNicknameStyles(upstreamOrigin())),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 350) }),
    ])
  } finally {
    clearTimeout(timer)
  }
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
