import {
  START_LOCATION,
  createMemoryHistory,
  createRouter,
  createWebHistory,
  type RouteLocation,
  type RouterHistory,
} from 'vue-router'
import { useClientStartupStore } from '@/stores/clientStartup'
import { useAuthStore } from '@/stores/auth'

export const publicViews = {
  home: () => import('@/views/HomeView.vue'),
  article: () => import('@/views/ArticleView.vue'),
  list: () => import('@/views/ArticleListView.vue'),
}

const routes = [
  ...['/feedback', '/feedback/new', '/feedback/:id'].map(path => ({ path, component: () => import('@/feedback/FeedbackView.vue'), meta: { robots: 'noindex' } })),
  { path: '/', name: 'home', component: publicViews.home },
  { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { robots: 'noindex' } },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { robots: 'noindex' },
  },
  {
    path: '/cr',
    name: 'chatroom',
    component: () => import('@/views/ChatroomView.vue'),
    meta: { robots: 'noindex' },
  },
  { path: '/article/:id', name: 'article', component: publicViews.article },
  { path: '/hot', component: publicViews.list, meta: { title: '热门', list: 'hot' } },
  {
    path: '/recent',
    component: publicViews.list,
    meta: { title: '最新', list: 'recent' },
  },
  {
    path: '/recent/hot',
    component: publicViews.list,
    meta: { title: '热门', list: 'hot' },
  },
  {
    path: '/recent/good',
    component: publicViews.list,
    meta: { title: '好评', list: 'good' },
  },
  {
    path: '/recent/reply',
    component: publicViews.list,
    meta: { title: '最近回帖', list: 'reply' },
  },
  {
    path: '/recent/long',
    component: publicViews.list,
    meta: { title: '专栏', list: 'long' },
  },
  {
    path: '/column',
    component: publicViews.list,
    meta: { title: '专栏', list: 'long' },
  },
  {
    path: '/top/checkin',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '连签榜' },
  },
  {
    path: '/top/online',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '在线榜' },
  },
  {
    path: '/top/balance',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '财富榜' },
  },
  {
    path: '/top/consumption',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '消费榜' },
  },
  {
    path: '/top/profession',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '职业榜' },
  },
  {
    path: '/top/donate',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '鱼排续命师' },
  },
  {
    path: '/top/perfect',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '优选排行' },
  },
  { path: '/top/articleViews', component: () => import('@/views/TopView.vue'), meta: { title: '帖子浏览榜' } },
  {
    path: '/top/invite',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '邀请排行' },
  },
  {
    path: '/top/xiaoice',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '小冰游戏排行' },
  },
  {
    path: '/top/evolve',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '进化排行榜' },
  },
  {
    path: '/top/adr',
    component: () => import('@/views/TopView.vue'),
    meta: { title: 'ADR 游戏总分排行' },
  },
  {
    path: '/top/mofish',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '摸鱼大闯关排行' },
  },
  {
    path: '/top/smallmofish',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '摸鱼小闯关排行' },
  },
  {
    path: '/top/lifeRestart',
    component: () => import('@/views/TopView.vue'),
    meta: { title: '人生重开模拟器排行' },
  },
  {
    path: '/top/emoji',
    component: () => import('@/views/TopView.vue'),
    meta: { title: 'Emoji 真假小黄脸排行' },
  },
  { path: '/qna', component: publicViews.list, meta: { title: '问答', list: 'qna' } },
  {
    path: '/perfect',
    component: publicViews.list,
    meta: { title: '优选', list: 'perfect' },
  },
  {
    path: '/search',
    component: publicViews.list,
    meta: { title: '搜索', list: 'search', robots: 'noindex' },
  },
  {
    path: '/domain/:uri',
    component: publicViews.list,
    meta: { title: '领域', list: 'domain' },
  },
  {
    path: '/pre-post',
    component: () => import('@/views/PrePostView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/post/long',
    component: () => import('@/views/PostView.vue'),
    meta: { auth: true, robots: 'noindex', long: true },
  },
  {
    path: '/post/:id',
    name: 'edit-post',
    component: () => import('@/views/PostView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  { path: '/post', name: 'post', component: () => import('@/views/PostView.vue'), meta: { auth: true, robots: 'noindex' } },
  { path: '/good', component: publicViews.list, meta: { title: '点赞', list: 'good' } },
  {
    path: '/tag/:tag',
    component: publicViews.list,
    meta: { title: '标签', list: 'tag' },
  },
  // 现网标签内排序子页暂无对应 JSON，先落到标签默认列表，避免旧链接 404。
  {
    path: '/tag/:tag/:sort(hot|good|reply|perfect)',
    redirect: (to: RouteLocation) => `/tag/${encodeURIComponent(String(to.params.tag))}`,
  },
  { path: '/tags/:tag', redirect: (to: RouteLocation) => `/tag/${encodeURIComponent(String(to.params.tag))}` },
  {
    path: '/stars',
    name: 'stars',
    component: () => import('@/views/CollectionsView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/yearbook/2026',
    name: 'yearbook-2026',
    component: () => import('@/views/YearbookView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/points',
    name: 'points',
    component: () => import('@/views/PointsView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/forget-pwd',
    name: 'forget-pwd',
    component: () => import('@/views/ForgetPwdView.vue'),
    meta: { robots: 'noindex' },
  },
  {
    path: '/reset-pwd',
    name: 'reset-pwd',
    component: () => import('@/views/ResetPwdView.vue'),
    meta: { robots: 'noindex' },
  },
  { path: '/following', redirect: '/watch' },
  ...([['/watch', 'tags'], ['/watch/users', 'users'], ['/watch/breezemoons', 'breezemoons']] as const).map(
    ([path, watchTab]) => ({
      path,
      component: () => import('@/views/WatchView.vue'),
      meta: { auth: true, robots: 'noindex', watchTab },
    }),
  ),
  {
    path: '/activity',
    name: 'activity',
    component: () => import('@/views/ActivityView.vue'),
  },
  {
    path: '/vote',
    name: 'contests',
    component: () => import('@/views/ContestView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/download',
    name: 'download',
    component: () => import('@/views/DownloadView.vue'),
  },
  {
    path: '/agreement',
    name: 'agreement',
    component: () => import('@/views/LegalView.vue'),
    meta: { legal: 'agreement' },
  },
  {
    path: '/privacy',
    name: 'privacy',
    component: () => import('@/views/LegalView.vue'),
    meta: { legal: 'privacy' },
  },
  {
    path: '/city/:cityName',
    name: 'city',
    component: () => import('@/views/CityView.vue'),
    meta: { robots: 'noindex' },
  },
  { path: '/member/:userName/following', redirect: (to: RouteLocation) => `/member/${String(to.params.userName)}/following/users` },
  ...(
    [
      ['long', 'long'],
      ['comments', 'comments'],
      ['articles/anonymous', 'articlesAnonymous'],
      ['comments/anonymous', 'commentsAnonymous'],
      ['watching/articles', 'watchingArticles'],
      ['following/users', 'followingUsers'],
      ['following/tags', 'followingTags'],
      ['following/articles', 'followingArticles'],
      ['followers', 'followers'],
      ['breezemoons', 'breezemoons'],
      ['breezemoons/:breezemoonId', 'breezemoons'],
      ['points', 'points'],
    ] as const
  ).map(([sub, memberTab]) => ({
    path: `/member/:userName/${sub}`,
    component: memberTab === 'points'
      ? () => import('@/views/MemberPointsView.vue')
      : memberTab === 'articlesAnonymous' || memberTab === 'commentsAnonymous'
      ? () => import('@/views/AnonymousContentView.vue')
      : memberTab === 'followingUsers' || memberTab === 'followers'
        ? () => import('@/views/UserRelationsView.vue')
        : memberTab === 'followingTags' || memberTab === 'followingArticles' || memberTab === 'watchingArticles'
          ? () => import('@/views/SavedContentView.vue')
          : () => import('@/views/MemberView.vue'),
    meta: { memberTab, ...(memberTab === 'points' ? { robots: 'noindex' } : {}) },
  })),
  { path: '/member/:userName/profession', component: () => import('@/views/MemberProfessionView.vue') },
  {
    path: '/member/:userName/medals',
    redirect: (to: RouteLocation) => ({ path: `/member/${encodeURIComponent(String(to.params.userName))}`, query: to.query, hash: '#member-medals' }),
  },
  { path: '/domains', component: () => import('@/views/DomainView.vue') },
  { path: '/tags', component: () => import('@/views/TagsView.vue') },
  { path: '/breezemoons', component: () => import('@/views/BreezemoonView.vue') },
  { path: '/repeater', component: () => import('@/views/RepeaterView.vue') },
  { path: '/logs', component: () => import('@/views/LogsView.vue'), meta: { auth: true, robots: 'noindex' } },
  { path: '/top/parking', component: () => import('@/views/TopView.vue'), meta: { auth: true, robots: 'noindex' } },
  { path: '/top/pets', component: () => import('@/views/TopView.vue') },
  { path: '/pets/profile/:petId', name: 'ranked-pet-profile', component: () => import('@/views/PetProfileView.vue'), meta: { robots: 'noindex' } },
  { path: '/top/links', component: () => import('@/views/TopView.vue') },
  { path: '/top', component: () => import('@/views/TopView.vue') },
  { path: '/member/:userName', name: 'member', component: () => import('@/views/MemberView.vue') },
  {
    path: '/notifications',
    name: 'notifications',
    component: () => import('@/views/NotificationsView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/chat/:userName?',
    name: 'whisper',
    component: () => import('@/views/WhisperView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'profile' },
  },
  {
    path: '/settings/account',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'account' },
  },
  {
    path: '/settings/function',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'function' },
  },
  {
    path: '/settings/emojis',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'emojis' },
  },
  {
    path: '/settings/system',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'system' },
  },
  {
    path: '/settings/avatar',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'avatar' },
  },
  {
    path: '/settings/profession',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'profession' },
  },
  {
    path: '/settings/privacy',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'privacy' },
  },
  {
    path: '/settings/point',
    name: 'transfer',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'point' },
  },
  {
    path: '/settings/invite',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'invite' },
  },
  {
    path: '/settings/identity',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'identity' },
  },
  {
    path: '/settings/data',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'data' },
  },
  {
    path: '/settings/i18n',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'i18n' },
  },
  {
    path: '/settings/help',
    component: () => import('@/views/SettingsView.vue'),
    meta: { robots: 'noindex', settingsTab: 'help' },
  },
  {
    path: '/column/:columnId',
    name: 'column',
    component: () => import('@/views/ColumnView.vue'),
  },
  {
    path: '/charge/point',
    name: 'charge-point',
    component: () => import('@/views/ChargePointView.vue'),
    meta: { robots: 'noindex' },
  },
  { path: '/statistic', name: 'statistics', component: () => import('@/views/StatisticsView.vue') },
  {
    path: '/milestones',
    name: 'milestones',
    component: () => import('@/views/MilestonesView.vue'),
  },
  {
    path: '/games',
    name: 'games',
    component: () => import('@/views/GamesView.vue'),
  },
  {
    path: '/pets/chat/:messageId',
    name: 'chat-pet-profile',
    component: () => import('@/views/PetProfileView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  {
    path: '/pets/brawl',
    name: 'pet-brawl',
    component: () => import('@/views/PetBrawlView.vue'),
    meta: { auth: true, robots: 'noindex' },
  },
  { path: '/cultivation', name: 'cultivation', component: () => import('@/views/CultivationView.vue'), meta: { auth: true, robots: 'noindex' } },
  ...(import.meta.env.DEV ? [{
    path: '/cultivation/preview/chibi', name: 'cultivation-chibi-preview',
    component: () => import('@/views/CultivationPortraitStudy.vue'), meta: { robots: 'noindex' },
  }] : []),
  { path: '/partners', name: 'partners', component: () => import('@/views/PartnersView.vue'), meta: { auth: true, robots: 'noindex' } },
  { path: '/town/riddle', name: 'town-riddle', component: () => import('@/views/TownRiddleView.vue'), meta: { robots: 'noindex' } },
  { path: '/town', name: 'town', component: () => import('@/views/TownView.vue'), meta: { auth: true, robots: 'noindex' } },
  { path: '/farm', name: 'farm', component: () => import('@/views/FarmView.vue'), meta: { auth: true, robots: 'noindex' } },
  { path: '/garden', name: 'garden', component: () => import('@/views/GardenView.vue'), meta: { auth: true, robots: 'noindex' } },
  { path: '/parking', name: 'parking', component: () => import('@/views/ParkingView.vue'), meta: { auth: true, robots: 'noindex' } },
  {
    path: '/pets',
    name: 'pets',
    component: () => import('@/views/PetsView.vue'),
    meta: { robots: 'noindex' },
  },
  {
    path: '/vips',
    name: 'vips',
    component: () => import('@/views/VipView.vue'),
    meta: { robots: 'noindex' },
  },
  ...([401, 403, 500] as const).map((errorCode) => ({
    path: `/error/${errorCode}`,
    component: () => import('@/views/ErrorView.vue'),
    meta: { robots: 'noindex', errorCode },
  })),
  {
    path: '/error/404',
    name: 'error-404',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { robots: 'noindex', errorCode: 404 },
  },
  {
    path: '/offline',
    name: 'offline',
    component: () => import('@/views/OfflineView.vue'),
    meta: { robots: 'noindex', errorCode: 503 },
  },
  {
    path: '/error/offline',
    redirect: (to: RouteLocation) => ({ path: '/offline', query: to.query }),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { robots: 'noindex', errorCode: 404 },
  },
]

export function createAppRouter(history?: RouterHistory) {
  const router = createRouter({
    history: history || (import.meta.env.SSR ? createMemoryHistory() : createWebHistory()),
    routes,
    scrollBehavior(to, from, savedPosition) {
      // 引用由聊天室按 ID 读取小窗口后定位，不能先滚到旧列表里同名的节点。
      if (to.path === '/town' && from.path === to.path && !savedPosition) return false
      // 切换种植方式时保留手记的位置，尤其是田地位于手记上方的手机布局。
      if (to.path === '/farm' && from.path === to.path && !savedPosition &&
        (to.query.tab !== from.query.tab || (to.query.tab === 'challenge' && to.query.puzzle !== from.query.puzzle))) return false
      if (to.path === '/cr' && /^#chatroom\d{1,32}$/.test(to.hash)) return false
      if (savedPosition) {
        // 缓存未命中时占位列表比原页短，等真实内容渲染完再恢复路由保存的位置。
        if (!to.meta?.list || savedPosition.top <= 0) return savedPosition
        const panel = document.querySelector('.list-content[data-list-pending]')
        if (!panel) return savedPosition
        return new Promise<typeof savedPosition | false>(resolve => {
          const finish = () => {
            observer.disconnect()
            clearTimeout(timeout)
            resolve(panel.isConnected && panel.hasAttribute('data-public-content') ? savedPosition : false)
          }
          const observer = new MutationObserver(finish)
          const timeout = setTimeout(finish, 10_000)
          observer.observe(panel, { attributes: true, attributeFilter: ['data-list-pending'] })
        })
      }
      if (to.hash) {
        const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fp-nav-h')) || 58
        let anchor = ''
        try { anchor = decodeURIComponent(to.hash.slice(1)) } catch { /* Malformed fragments must not abort navigation. */ }
        const el = anchor ? document.getElementById(anchor) : null
        if (el) return { el, top: navH + 12 }
      }
      if (to.path === from.path && to.hash !== from.hash) return false
      return { top: 0 }
    },
  })

  router.beforeEach(async (to, from) => {
    // SSR 不知道登录态：需登录页由 AppShell 输出空占位，客户端再决定渲染或跳登录。
    if (import.meta.env.SSR) return true
    // The first client tree must match credential-free SSR. AppShell gates private routes.
    if (from === START_LOCATION) {
      if (to.name === 'offline') {
        const navigation = window.performance?.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
        to.meta.reloadedOffline = navigation?.type === 'reload'
      }
      return true
    }
    const startup = useClientStartupStore()
    startup.navigationStarted()
    if (!to.meta.auth) return true
    const auth = useAuthStore()
    if (!auth.initialized || (auth.accessToken && !auth.account)) {
      await startup.start(router, false)
    }
    if (auth.initialized && !auth.isLoggedIn) {
      return { path: '/login', query: { redirect: to.fullPath } }
    }
    return true
  })

  // 弱网下页面 chunk 加载失败后，浏览器会缓存这次失败，后续跳转一直失败；直接整页加载目标地址。
  router.onError((err, to) => {
    if (import.meta.env.SSR) return
    const msg = err instanceof Error ? err.message : String(err)
    if (/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(msg)) {
      window.location.assign(to.fullPath)
    }
  })

  return router
}
