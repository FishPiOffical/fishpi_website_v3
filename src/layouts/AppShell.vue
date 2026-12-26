<script setup lang="ts">
import { siteShortcut, useWorkModeStore } from '@/stores/workMode'
import { classicSwitchHref, navigateCommunityLink } from '@/router/communityLinks'
import { useArticleNavigation } from '@/router/articleNavigation'
import { useLoginLink } from '@/composables/useLoginLink'
import { avatarThumbnail } from '@/utils/avatar'
import { EXTENSION_MARKET_URL, EXTENSION_PURCHASES_URL } from '@/utils/extensionMarket'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, nextTick, provide, onMounted, onUnmounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useDeferredPanel } from '@/composables/useDeferredPanel'
import { useRouteDomBoundary } from '@/composables/useRouteDomBoundary'
import { useExtensionMarket } from '@/composables/useExtensionMarket'
import { useFrontendUsage } from '@/composables/useFrontendUsage'
import { useClientStartupStore } from '@/stores/clientStartup'
import { useAuthStore } from '@/stores/auth'
import { getAuthContextVersion } from '@/api/http'
import { useAppearanceStore } from '@/stores/appearance'
import NotificationLauncher from '@/components/notifications/NotificationLauncher.vue'
import { usePrivateInboxStore } from '@/stores/privateInbox'
import { useChatStore } from '@/stores/chat'
import AdSlot from '@/components/ads/AdSlot.vue'
import { useLocalBrandingStore } from '@/stores/localBranding'
import LogoMark from '@/components/LogoMark.vue'
import NavIcon from '@/components/navigation/NavIcon.vue'
import NavUnreadBadge from '@/components/navigation/NavUnreadBadge.vue'
import AdminConsoleLink from '@/components/navigation/AdminConsoleLink.vue'
import WebsiteUpdate from '@/updates/WebsiteUpdate.vue'
import FpConfirmHost from '@/components/FpConfirmHost.vue'
import RiskCaptchaGate from '@/components/RiskCaptchaGate.vue'
import { siteDialogCountKey, topSiteDialog } from '@/composables/useDialog'
import SystemAlertDialog from '@/components/SystemAlertDialog.vue'
import WarnBroadcastDialog from '@/components/WarnBroadcastDialog.vue'
import CountToast from '@/components/count/CountToast.vue'
import { useAppearanceShopStore } from '@/stores/appearanceShop'
import { useLimitedShopStore } from '@/stores/limitedShop'
import { useV3ChatRedPacketsStore } from '@/stores/v3ChatRedPackets'
import { usePetDisplayStore } from '@/stores/petDisplay'
import ChatMountOverlay from '@/components/chat/ChatMountOverlay.vue'
import PetRiskVerification from '@/components/pets/PetRiskVerification.vue'
import ChatBarrageOverlay from '@/components/chat/ChatBarrageOverlay.vue'
import SettingsLauncher from '@/components/settings/SettingsLauncher.vue'
import MemberLayout from '@/components/member/MemberLayout.vue'
import SideBar from '@/components/SideBar.vue'
import UserHoverCard from '@/components/user/UserHoverCard.vue'
import { useEmojiPreferencesStore } from '@/stores/emojiPreferences'
import { useFunctionPreferencesStore } from '@/stores/functionPreferences'
import { useChatPreferencesStore } from '@/stores/chatPreferences'
import { useSettingsDrawerStore } from '@/stores/settingsDrawer'
import { useLayoutStore } from '@/stores/layout'

const PetDesktop = defineAsyncComponent(() => import('@/components/pets/PetDesktop.vue'))
const petDisplay = usePetDisplayStore()
const shop = useAppearanceShopStore()
const limited = useLimitedShopStore()
const packets = useV3ChatRedPacketsStore()
const ChatRedPacketDialog = useDeferredPanel('红包详情', () => !!packets.selectedId, packets.close,
  () => import('@/components/chat/ChatRedPacketDialog.vue'))
const AppearanceShop = useDeferredPanel('外观商城', () => shop.open, () => { shop.open = false },
  () => import('@/components/packs/AppearanceShop.vue'))
const LimitedShop = useDeferredPanel('深海鎏金', () => limited.open, limited.close,
  () => import('@/components/limited/LimitedShop.vue'))

const branding = useLocalBrandingStore()
const logoFailed = ref(false)
watch(() => branding.logo, () => { logoFailed.value = false })

const baseNav = [
  { to: '/recent', label: '最新' },
  { to: '/column', label: '专栏' },
  { to: '/hot', label: '热门' },
  { to: '/cr', label: '聊天室' },
  { to: '/vote', label: '评选' },
  { to: '/domains', label: '领域' },
  { to: '/breezemoons', label: '清风明月' },
  { to: '/qna', label: '问答' },
  { to: '/perfect', label: '优选' },
] as const

/** 与现网 footer 赞助卡对齐（静态，非广告位拉取） */
const partnerCards = [
  {
    href: 'https://www.tsyvps.com/',
    title: 'CDN由蓝易云支持',
    desc: '性价比主机，高防 CDN',
    color: '#0f8cee',
    bg: '#e3f9fd',
    icon: 'https://file.fishpi.cn/2024/11/lanyiyun-e749f98f.png',
  },
  {
    href: 'https://zhuayuya.com/',
    title: '抓鱼鸭 - 新标签页',
    desc: '是一个有趣的新标签页',
    color: '#39b362',
    bg: '#d9ffcfc9',
    icon: '',
  },
]

const goodSites = [
  { href: 'https://bbs.tampermonkey.net.cn/', label: '油猴中文网' },
  { href: 'https://www.lundao.pub/', label: '论道社区' },
  { href: 'https://nbtab.com/', label: 'NBtab新标签页' },
  { href: 'https://www.haozpay.com/', label: '皓臻聚合支付' },
]

const ecosystemLinks = [
  {
    href: 'https://market.time-pack.com/',
    title: '鱼排市场',
    desc: '摸鱼派交易市场',
    color: '#a9442f',
    bg: '#fff0e9',
    icon: 'https://market.time-pack.com/favicon.ico',
  },
  {
    href: 'https://room.adventext.fun/',
    title: '竞技大厅',
    desc: '摸鱼派竞技大厅',
    color: '#4d6da8',
    bg: '#edf3ff',
    icon: 'https://tiaoom.com/logo.svg',
  },
  {
    href: EXTENSION_MARKET_URL,
    title: '插件市场',
    desc: '摸鱼派插件市场',
    color: '#47885d',
    bg: '#eaf7ed',
    icon: '/images/partners/plugin-market.png',
  },
]

const exploreLinks = [
  { href: 'https://github.com/orgs/FishPiOffical/repositories', label: '摸鱼派开源项目组', external: true },
  { href: 'https://github.com/FishPiOffical/rhythm', label: 'Rhythm社区引擎', external: true },
  { href: '/milestones', label: '大事记', external: false },
  { href: '/domains', label: '领域', external: false },
  { href: '/tags', label: '标签', external: false },
  { href: 'https://cloudy.iwpz.cn', label: 'Cloudy 词云', external: true },
]

const clientLinks = [
  { href: '/download#client-ios-retired', label: 'iOS' },
  { href: '/download#client-windows', label: 'PC' },
  { href: '/download#client-idea', label: 'IDEA' },
  { href: '/download#client-chrome', label: 'Chrome' },
  { href: '/download#client-android-recommended', label: '安卓' },
  { href: '/download#client-vscode', label: 'VSCode' },
  { href: '/download#client-python', label: 'Python' },
  { href: '/download#client-golang-terminal', label: 'Golang' },
  { href: '/download#client-utools', label: 'uTools' },
]

const legalLinks = [
  { href: '/article/1630569106133', label: '关于', external: false },
  { href: '/tag/announcement', label: '系统公告', external: false },
  { href: '/statistic', label: '数据统计', external: false },
  { href: '/agreement', label: '用户协议', external: false },
  { href: '/privacy', label: '隐私政策', external: false },
  { href: '/logs', label: '日志公开', external: false },
  { href: '/article/1636516552191', label: '开放 API', external: false },
  { href: '/article/1782119519493', label: '接入 OAuth', external: false },
]

const loginLink = useLoginLink()
const route = useRoute()
/** 私有页面首帧保持 SSR 占位；挂载并恢复当前认证后才渲染子页面。 */
const mounted = ref(false)
// SSR 看不到锚点，挂载后再补上评论位置。
const classicHref = computed(() => classicSwitchHref(mounted.value ? route.fullPath : route.fullPath.replace(/#.*$/, '')))
const startup = useClientStartupStore()
const ssrAuthShell = computed(() => Boolean(route.meta.auth) && (!mounted.value || !auth.isLoggedIn))
const router = useRouter()
const auth = useAuthStore()
const { capture: captureArticle, phase: articlePhase, cancel: cancelArticle } =
  useArticleNavigation(router, auth, () => startup.pending)
// 主聊天室、消息抽屉和上下文共用一个弹窗。列表只呈现卡片，点击时才加载本人详情。
const gardenPacket = ref('')
function closeGardenPacket() { gardenPacket.value = '' }
provide('openGardenEnvelope', (id: string) => {
  if (/^[a-f0-9]{32}$/.test(id)) gardenPacket.value = id
})
watch([() => route.path, () => auth.account?.oId, () => !!auth.accessToken, getAuthContextVersion], closeGardenPacket, { flush: 'sync' })
const ChatGardenDialog = useDeferredPanel('游园币红包', () => !!gardenPacket.value, closeGardenPacket,
  () => import('@/components/chat/ChatGardenDialog.vue'))
useExtensionMarket()
useFrontendUsage()
const appearance = useAppearanceStore()
const isDarkTheme = computed(() => appearance.state.theme === 'classic-dark')
const themeToggleLabel = computed(() => isDarkTheme.value ? '切换到浅色主题' : '切换到暗色主题')
const whispers = usePrivateInboxStore()
const chat = useChatStore()
const settingsDrawer = useSettingsDrawerStore()
const chatPreferences = useChatPreferencesStore()
const work = useWorkModeStore()
const functionPreferences = useFunctionPreferencesStore()
watch(() => JSON.stringify([mounted.value, getAuthContextVersion(), !!auth.accessToken, auth.account?.oId || '']), () => {
  if (mounted.value && auth.accessToken && auth.account?.oId) void functionPreferences.load().catch(() => {})
}, { flush: 'post' })
const emojiPreferences = useEmojiPreferencesStore()
const { immersive } = storeToRefs(useLayoutStore())
const { isLoggedIn: authenticated, account, isVip } = storeToRefs(auth)
watch(() => auth.membershipPending, pending => {
  if (!pending && auth.isLoggedIn) appearance.enforceVip()
})
const isLoggedIn = computed(() => mounted.value && authenticated.value)
const { unreadTotal: whisperUnread,error: whisperUnreadError } = storeToRefs(whispers)

const siteDialogs = ref(0)
provide(siteDialogCountKey, siteDialogs)
const cultivationPage = computed(isCultivationPage)
const overlayOnGame = computed(() => cultivationPage.value && siteDialogs.value > 0)
watch([overlayOnGame, siteDialogs], async () => {
  await nextTick()
  if (!overlayOnGame.value) return
  const top = topSiteDialog()
  if (top && !top.contains(document.activeElement)) top.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]')?.focus({ preventScroll: true })
}, { flush: 'post' })

const isChatroom = computed(() => route.path === '/cr')
const isModernChat = computed(() => isChatroom.value && chat.chatStyle === 'modern')

const memberPath = computed(() => (account.value?.userName ? `/member/${account.value.userName}` : '/login'))
const avatarUrl = computed(() => account.value?.userAvatarURL || '')
const failedAvatarUrl = ref('')
const visibleAvatarUrl = computed(() => work.active || avatarUrl.value === failedAvatarUrl.value ? '' : avatarUrl.value)
watch([avatarUrl, () => account.value?.oId], () => { failedAvatarUrl.value = '' })
function onAvatarError(event: Event) {
  const image = event.currentTarget as HTMLImageElement | null
  // Ignore an error from an old URL after the account or avatar has changed.
  const source = image?.getAttribute('src')
  if (source && (source === avatarThumbnail(avatarUrl.value, 34) || source === avatarThumbnail(avatarUrl.value, 40))) {
    failedAvatarUrl.value = avatarUrl.value
  }
}
const displayName = computed(() => account.value?.userNickname || account.value?.userName || '')
const userCity = computed(() => (account.value?.userCity || '').trim())
const menuOpen = ref(false)

/** 与现网 header.ftl nav-tabs 顺序一致：优选 → [城市] → 总榜 → [关注] */
const navItems = computed(() => {
  const items: { to: string; label: string; key: string }[] = baseNav.map((item) => ({
    ...item,
    key: item.to,
  }))
  if (isLoggedIn.value && userCity.value) {
    items.push({
      to: `/city/${encodeURIComponent(userCity.value)}`,
      label: userCity.value,
      key: 'city',
    })
  }
  items.push({ to: '/top', label: '总榜', key: 'top' })
  if (isLoggedIn.value) {
    items.push({ to: '/watch', label: '关注', key: 'watch' })
  }
  return items
})

function navCurrent(item: { to: string; key: string }) {
  const path = route.path
  if (item.key === 'city') return path.startsWith('/city/')
  if (item.to === '/recent') return path === '/recent' || (path.startsWith('/recent/') && path !== '/recent/long')
  if (item.to === '/column') {
    return path === '/column' || path === '/recent/long' || path.startsWith('/column/')
  }
  if (item.to === '/top') return path === '/top' || path.startsWith('/top/')
  if (item.to === '/watch') return path === '/watch' || path.startsWith('/watch/')
  return path === item.to || path.startsWith(`${item.to}/`)
}

/** 与现网 person-list 对齐（倒计时为按钮，插在设置后） */
const accountMenuTop = computed(() => {
  const name = account.value?.userName
  return [
    { to: name ? `/member/${name}` : '/login', label: '我的主页' },
    { to: '/yearbook/2026', label: '2026 摸鱼年报' },
    { to: '/settings', label: '设置' },
  ]
})
const accountMenuBottom = computed(() => [
  { to: '/charge/point', label: '❤ 捐助' },
  { to: '/vips', label: isVip.value ? '👑 我的 VIP' : '👑 开通 VIP' },
  { to: '/settings/help', label: '帮助' },
])

watch(
  () => auth.accessToken,
  (key) => {
    if (!key) {
      chat.floatingChatroomOpen = false
      // 时间线自身按身份边界清空，页面使用权保留以便重新登录后恢复。
    }
  },
  { immediate: true },
)

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false
  },
)

function onSearch(e: Event) {
  const q = (e.target as HTMLInputElement).value.trim()
  if (q) router.push({ path: '/search', query: { q } })
}

function logout() {
  menuOpen.value = false
  auth.logout()
  if (route.meta.auth) router.push('/')
}

function openCountSettings() {
  menuOpen.value = false
  settingsDrawer.show('income')
}

function toggleMenu(e: Event) {
  e.stopPropagation()
  menuOpen.value = !menuOpen.value
}

function onSiteShortcut(event: KeyboardEvent) {
  if (!work.shortcuts || immersive.value || settingsDrawer.open || siteDialogs.value ||
    menuOpen.value || document.visibilityState !== 'visible') return
  const shortcut = siteShortcut(event)
  if (!shortcut || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return
  event.preventDefault()
  if (!shortcut.path) work.setActive(!work.active)
  else if (route.path !== shortcut.path) void router.push(shortcut.path)
}

watch(() => work.active, active => {
  if (!mounted.value) return
  document.documentElement.toggleAttribute('data-work-mode', active)
  if (active) window.dispatchEvent(new Event('fp:hide-media'))
}, { flush: 'sync' })

function onDocClick(e: MouseEvent) {
  navigateCommunityLink(e, router)
  const t = e.target as HTMLElement | null
  if (!t?.closest?.('.user-menu')) menuOpen.value = false
}

const pageHost = ref<HTMLElement | null>(null)
const routeView = ref<(ComponentPublicInstance & { canRecoverOffline?: boolean }) | null>(null)
const pageRevision = useRouteDomBoundary(pageHost, routeView, () => route.fullPath, () => route.path === '/')
const apiOffline = ref(false)
// 首次恢复会话分两步完成，不要在取得 token 和账号时各销毁一次公开列表。
const listingCacheIdentity = ref(0)
let readerBoundary = getAuthContextVersion(), readerActor = auth.account?.oId, readerHasToken = Boolean(auth.accessToken)
watch(() => route.fullPath, () => { apiOffline.value=false })
watch([() => auth.accessToken, () => auth.account?.oId], () => {
  const next = getAuthContextVersion(), actor = auth.account?.oId, hasToken = Boolean(auth.accessToken)
  if (next !== readerBoundary || (readerActor && actor !== readerActor) || (readerHasToken && !hasToken)) listingCacheIdentity.value++
  if (next !== readerBoundary || actor !== readerActor || hasToken !== readerHasToken) apiOffline.value = false
  readerBoundary = next; readerActor = actor; readerHasToken = hasToken
}, { flush: 'sync' })

function isCultivationPage() {
  return route.name === 'cultivation' || (route.name === 'town' && route.query.visit === 'cultivation')
}
let offlineNavigation = false
function retryPublicContent(){apiOffline.value=false;window.dispatchEvent(new CustomEvent('fp:retry-public'))}
function onApiOffline(event?: Event) {
  // 题码只在地址片段里，本地解谜不依赖其他模块的请求，也不应把片段带到离线页的查询串。
  if (route.name === 'offline' || route.name === 'town-riddle' || offlineNavigation) return
  // 已打开的洞府、老铺和可续玩的小镇故事会在原位显示读错和待核对的命令。首次加载仍走全站处理。
  const farm = route.name === 'farm' || (route.name === 'town' && route.query.visit === 'farm')
  const story = route.name === 'town' && !route.query.visit
    && typeof route.query.page === 'string' && ['guide', 'host', 'exhibit'].includes(route.query.page)
  if ((isCultivationPage() || farm || story) && routeView.value?.canRecoverOffline) return
  // 已有公开首页时，单个模块自己显示错误，连续断线由首页统一提示和恢复。
  if (route.name === 'home' && (event as CustomEvent | undefined)?.detail?.homeRead &&
      pageHost.value?.querySelector('[data-public-content="ready"]')) return
  apiOffline.value = true
  // Only already-rendered public content can stay; authentication/permission cleanup remains local.
  if (pageHost.value?.querySelector('[data-public-content="ready"]')) return
  // 已打开的乱斗页保留订单和原命令，网络恢复后可以在本页核对原结果。
  if (route.name === 'pet-brawl' && pageHost.value?.querySelector('[data-brawl-ready="true"]')) return
  offlineNavigation = true
  // Keep a banner if navigation is rejected; never retry the failed API command.
  void router.replace({ path: '/offline', query: { from: route.fullPath } })
    .catch(() => {}).finally(() => { offlineNavigation = false })
}

function syncWebsiteSession() {
  if (document.visibilityState === 'visible') void auth.syncWebsiteSession()
}

onMounted(() => {
  window.addEventListener('focus', syncWebsiteSession)
  document.addEventListener('visibilitychange', syncWebsiteSession)
  mounted.value = true
  branding.restore()
  appearance.restore()
  chat.restoreStyle()
  work.restore()
  document.addEventListener('keydown', onSiteShortcut)
  chatPreferences.restore()
  emojiPreferences.restore()
  petDisplay.restore()
  document.addEventListener('click', onDocClick)
  window.addEventListener('fp:api-offline', onApiOffline)
})
onUnmounted(() => {
  document.removeEventListener('keydown', onSiteShortcut)
  document.documentElement.removeAttribute('data-work-mode')
  window.removeEventListener('focus', syncWebsiteSession)
  document.removeEventListener('visibilitychange', syncWebsiteSession)
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('fp:api-offline', onApiOffline)
})
</script>

<template>
  <div class="shell" :inert="overlayOnGame">
    <div v-if="articlePhase === 'reading' || articlePhase === 'slow'" class="opening-progress"
      role="progressbar" aria-label="正在打开帖子" />
    <div v-if="articlePhase === 'slow' || articlePhase === 'timeout'" class="opening-status" role="status">
      <template v-if="articlePhase === 'slow'">
        正在打开帖子
        <button type="button" class="fp-btn" @click="cancelArticle">取消</button>
      </template>
      <template v-else>打开超时，请重新点击帖子。</template>
    </div>
    <div v-if="auth.logoutPending && auth.error" class="offline-banner" role="alert">
      <span>{{ auth.error }}</span>
      <button type="button" aria-label="重试退出登录" @click="auth.logout()">↻</button>
    </div>
    <div v-if="apiOffline && route.name !== 'offline'" class="offline-banner">
      <span>网络暂不可用，已显示内容可继续浏览。</span>
      <button type="button" @click="retryPublicContent">重试读取</button>
      <RouterLink :to="{ path: '/offline', query: { from: route.fullPath } }" @click="apiOffline = false">
        查看详情
      </RouterLink>
      <button type="button" class="dismiss" aria-label="关闭" @click="apiOffline = false">×</button>
    </div>
    <header v-if="!immersive" class="nav" data-site-navigation>
      <RouterLink to="/" class="logo" :aria-label="branding.name || '摸鱼派'">
        <img v-if="branding.logo && !logoFailed" class="custom-logo" :src="branding.logo" alt="" @error="logoFailed = true" />
        <LogoMark v-else />
        <span v-if="branding.name" class="custom-site-name">{{ branding.name }}</span>
      </RouterLink>
      <a class="classic-switch" :href="classicHref" referrerpolicy="no-referrer" rel="nofollow">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 8h16l-4.5-4.5M20 16H4l4.5 4.5" />
        </svg>
        切换旧版
      </a>
      <nav class="nav-tabs">
        <WebsiteUpdate v-if="mounted && !work.active" />
        <RouterLink
          v-for="item in navItems"
          :key="item.key"
          :to="item.to"
          :class="{ current: navCurrent(item), 'nav-vote': item.to === '/vote' }"
          :title="item.to === '/vote' ? '鱼派评选' : undefined"
        >
          <img v-if="item.to === '/vote'" src="../components/contests/art/option.svg" width="23" height="23" alt="" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <input class="search" aria-label="搜索" placeholder="搜索你感兴趣的内容" @keydown.enter="onSearch" />
      <div class="user">
        <button type="button" class="bar-icon work-toggle" aria-label="工作模式" :aria-pressed="work.active"
          :aria-keyshortcuts="work.shortcuts ? 'Alt+W' : undefined"
          :title="(work.active ? '退出工作模式' : '开启工作模式') + (work.shortcuts ? ' (Alt + W)' : '')"
          @click="work.setActive(!work.active)">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="7" width="18" height="14" rx="2" />
            <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12l9 2 9-2M12 12v4" />
          </svg>
        </button>
        <template v-if="isLoggedIn">
          <RouterLink to="/games" class="bar-icon" title="活动" aria-label="活动">
            <NavIcon name="game" />
          </RouterLink>
          <button type="button" class="bar-icon theme" :title="themeToggleLabel" :aria-label="themeToggleLabel" @click="appearance.toggleTheme()">
            <NavIcon :name="isDarkTheme ? 'theme-dark' : 'theme'" />
          </button>
          <span class="tool-divider" aria-hidden="true" />
          <NotificationLauncher />
          <RouterLink
            to="/chat"
            class="bar-icon count-link"
            :class="{ 'has-msg': (whisperUnread||0) > 0 }"
            title="私信"
            :aria-label="whisperUnreadError||((whisperUnread||0)>0?`私信（${whisperUnread} 条未读）`:'私信')"
          >
            <NavIcon name="message" />
            <NavUnreadBadge :count="whisperUnread ?? 0" />
          </RouterLink>
          <RouterLink to="/pre-post" class="nav-pre-post" title="发帖" aria-label="发帖">
            <NavIcon name="write" />
            <span>发帖</span>
          </RouterLink>
          <div class="user-menu" :class="{ open: menuOpen }">
            <button
              type="button"
              class="avatar-btn"
              :title="displayName"
              :aria-label="`${displayName}，打开用户菜单`"
              aria-haspopup="menu"
              :aria-expanded="menuOpen"
              @click="toggleMenu"
            >
              <img v-if="visibleAvatarUrl" class="avatar" :src="avatarThumbnail(visibleAvatarUrl, 34)" alt="" @error="onAvatarError" />
              <span v-else class="avatar fallback">{{ (account?.userName || '?').slice(0, 1) }}</span>
            </button>
            <div class="menu" role="menu">
              <div class="menu-head">
                <RouterLink :to="memberPath" class="menu-user" @click="menuOpen = false">
                  <img v-if="visibleAvatarUrl" :src="avatarThumbnail(visibleAvatarUrl, 40)" alt="" @error="onAvatarError" />
                  <div>
                    <b>{{ displayName }}</b>
                    <span>@{{ account?.userName }}</span>
                  </div>
                </RouterLink>
                <p v-if="account?.userPoint != null" class="menu-points">
                  积分 {{ Number(account.userPoint).toLocaleString() }}
                  <em v-if="isVip">VIP</em>
                </p>
              </div>
              <RouterLink
                v-for="item in accountMenuTop"
                :key="item.to"
                :to="item.to"
                role="menuitem"
                @click="menuOpen = false"
              >
                {{ item.label }}
              </RouterLink>
              <button type="button" class="menu-btn" role="menuitem" @click="openCountSettings">⏰ 下班倒计时</button>
              <a :href="EXTENSION_PURCHASES_URL" target="_blank" rel="noopener noreferrer" role="menuitem" @click="menuOpen = false">我的扩展</a>
              <RouterLink
                v-for="item in accountMenuBottom"
                :key="item.to"
                :to="item.to"
                role="menuitem"
                @click="menuOpen = false"
              >
                {{ item.label }}
              </RouterLink>
              <AdminConsoleLink @navigate="menuOpen = false" />
              <button type="button" class="logout" role="menuitem" @click="logout">退出登录</button>
            </div>
          </div>
        </template>
        <template v-else>
          <RouterLink :to="loginLink">登录</RouterLink>
          <RouterLink to="/register">注册</RouterLink>
          <button type="button" class="bar-icon theme" :title="themeToggleLabel" :aria-label="themeToggleLabel" @click="appearance.toggleTheme()">
            <NavIcon :name="isDarkTheme ? 'theme-dark' : 'theme'" />
          </button>
        </template>
      </div>
    </header>
    <CountToast />
    <template v-if="!work.active">
      <ChatBarrageOverlay />
      <ChatMountOverlay />
      <PetDesktop v-if="isLoggedIn && petDisplay.visible" />
    </template>
    <AppearanceShop />
    <LimitedShop />
    <PetRiskVerification />
    <ChatRedPacketDialog />
    <ChatGardenDialog :packet-id="gardenPacket" @close="closeGardenPacket" />
    <SettingsLauncher />
    <UserHoverCard />
    <AdSlot v-if="!immersive" slot-key="home.top" />
    <main :key="pageRevision" ref="pageHost" @click.capture="captureArticle" :class="{
      'main--cr-modern': isModernChat,
      'main--cultivation': cultivationPage,
      'main--immersive': immersive,
    }">
      <RouterView v-slot="{ Component, route: viewRoute }">
        <div v-if="ssrAuthShell" class="auth-shell">
          <template v-if="startup.error">
            <p role="alert">{{ startup.error }}</p>
            <button type="button" :disabled="startup.pending" @click="startup.start(router)">重试恢复登录</button>
          </template>
          <p v-else role="status">正在恢复登录状态…</p>
        </div>
        <MemberLayout v-else-if="viewRoute.path.startsWith('/member/') && typeof viewRoute.params.userName === 'string'">
          <component :is="Component" ref="routeView" />
        </MemberLayout>
        <component v-else-if="!viewRoute.meta.list" :is="Component" ref="routeView" />
        <div v-show="!ssrAuthShell && viewRoute.meta.list" class="fp-page fp-page--wide fp-ui fp-list-page">
          <div class="content">
            <KeepAlive :key="listingCacheIdentity" :max="6">
              <component v-if="!ssrAuthShell && viewRoute.meta.list" :is="Component" :key="JSON.stringify([viewRoute.path, viewRoute.query.q])" :listing-route="viewRoute" />
            </KeepAlive>
          </div>
          <div v-if="!ssrAuthShell && viewRoute.meta.list" class="side"><SideBar /></div>
        </div>
      </RouterView>
    </main>
    <footer v-if="!isModernChat && !immersive && !cultivationPage" class="foot">
      <div class="foot-inner">
        <div class="partner-row">
          <a
            v-for="p in partnerCards"
            :key="p.href"
            class="partner partner-support"
            :href="p.href"
            target="_blank"
            rel="noopener"
            :style="{ '--partner-ink': p.color, '--partner-tint': p.bg }"
          >
            <span class="partner-title">
              <img v-if="p.icon" :src="p.icon" width="16" height="16" alt="" />
              {{ p.title }}
            </span>
            <span class="partner-desc">{{ p.desc }}</span>
          </a>
          <span class="partner-divider" aria-hidden="true">丨</span>
          <a
            v-for="item in ecosystemLinks"
            :key="item.href"
            class="partner"
            :href="item.href"
            target="_blank"
            rel="noopener noreferrer"
            :style="{ '--partner-ink': item.color, '--partner-tint': item.bg }"
          >
            <span class="partner-title">
              <img :src="item.icon" width="16" height="16" alt="" />
              {{ item.title }}
            </span>
            <span class="partner-desc">{{ item.desc }}</span>
          </a>
        </div>

        <div class="foot-nav">
          <div class="foot-col">
            <div class="foot-label">摸鱼好站</div>
            <div class="foot-links">
              <a v-for="s in goodSites" :key="s.href" :href="s.href" target="_blank" rel="noopener">{{ s.label }}</a>
            </div>
          </div>
          <div class="foot-col">
            <div class="foot-label">探索</div>
            <div class="foot-links">
              <template v-for="s in exploreLinks" :key="s.href">
                <a v-if="s.external" :href="s.href" target="_blank" rel="noopener">{{ s.label }}</a>
                <RouterLink v-else :to="s.href">{{ s.label }}</RouterLink>
              </template>
            </div>
          </div>
          <div class="foot-col">
            <div class="foot-label">摸鱼派客户端</div>
            <div class="foot-links">
              <RouterLink to="/download" class="client-main">客户端下载</RouterLink>
              <div class="client-icons">
                <RouterLink v-for="c in clientLinks" :key="c.href" :to="c.href" :title="c.label">{{ c.label }}</RouterLink>
              </div>
            </div>
          </div>
          <div class="foot-col">
            <div class="foot-label">关于 & 支持</div>
            <div class="foot-links">
              <template v-for="item in legalLinks" :key="item.href">
                <a v-if="item.external" :href="item.href" target="_blank" rel="noopener">{{ item.label }}</a>
                <RouterLink v-else :to="item.href">{{ item.label }}</RouterLink>
              </template>
            </div>
          </div>
        </div>

        <div class="foot-bottom">
          <div class="slogan-box">
            <img :src="branding.logo && !logoFailed ? branding.logo : '/logo.png'" @error="logoFailed = true" alt="" class="foot-logo" width="24" height="24" />
            <span class="slogan">{{ branding.name || '摸鱼派 - 鱼油专属摸鱼社区' }}</span>
          </div>
          <div class="copy">
            <p>Copyright © 2021 - 2026 W&amp;P Tech. All Rights Reserved. 北京白与画科技有限公司 版权所有</p>
            <p class="beian">
              <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">京ICP备2022000226号-1</a>
              <a
                href="http://www.beian.gov.cn/portal/registerSystemInfo?recordcode=11011302003886"
                target="_blank"
                rel="noopener"
                class="police"
              >
                <img
                  src="https://mbdp01.bdstatic.com/static/landing-pc/img/icon_police.7296bdfd.png"
                  width="16"
                  height="16"
                  alt=""
                />
                京公网安备 11011302003886号
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
    <FpConfirmHost />
    <RiskCaptchaGate />
    <SystemAlertDialog />
    <WarnBroadcastDialog />
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
}
main :deep(a[data-opening-article]) {
  color: var(--fp-primary);
  background: var(--fp-primary-soft);
  box-shadow: 0 0 0 3px var(--fp-primary-soft);
  border-radius: 3px;
}
.opening-progress {
  position: fixed;
  inset: 0 0 auto;
  height: 3px;
  z-index: 100;
  background: var(--fp-primary-soft);
  pointer-events: none;
  overflow: hidden;
}
.opening-progress::after {
  content: '';
  display: block;
  height: 100%;
  background: var(--fp-primary);
}
@media (prefers-reduced-motion: no-preference) {
  .opening-progress::after {
    width: 40%;
    animation: opening-post 1.2s ease-in-out infinite;
  }
  @keyframes opening-post {
    from { transform: translateX(-100%); }
    to { transform: translateX(250%); }
  }
}
.opening-status {
  position: fixed;
  top: calc(12px + env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  display: flex;
  align-items: center;
  gap: 12px;
  width: max-content;
  max-width: 94vw;
  padding: 8px 14px;
  font-size: 14px;
  background: var(--fp-elevated);
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-radius-md);
  box-shadow: var(--fp-card-shadow);
}
.offline-banner {
  position: sticky;
  top: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 8px 44px 8px 16px;
  background: color-mix(in srgb, var(--fp-accent) 18%, var(--fp-card));
  border-bottom: 1px solid var(--fp-border);
  color: var(--fp-title);
  font-size: 13px;
}
.offline-banner a {
  color: var(--fp-link);
}
.offline-banner .dismiss {
  position: absolute;
  right: 12px;
  min-width: 26px;
  min-height: 26px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--fp-muted);
  font-size: 18px;
  cursor: pointer;
  line-height: 1;
}
.nav {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: 8px;
  padding: 5px var(--fp-page-gutter);
  height: var(--fp-nav-h);
  background: var(--fp-nav);
  box-shadow: var(--fp-nav-shadow);
  font-weight: 500;
}
.logo {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.custom-logo { width:36px; height:36px; object-fit:contain; }
.custom-site-name { max-width:120px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-left:8px; font-size:15px; color:var(--fp-title); }
.logo :deep(.logo-animate) {
  display: block;
}
.classic-switch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  gap: 5px;
  height: 32px;
  padding-inline: 10px;
  border: 1px solid var(--fp-border-strong);
  border-radius: 18px;
  background: var(--fp-nav);
  color: var(--fp-nav-text);
  font-size: 13px;
  line-height: 1.3;
  letter-spacing: 0.1px;
  white-space: nowrap;
  text-decoration: none;
}
.nav-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: 1;
  min-width: 0;
  justify-content: safe center;
  overflow-x: auto;
  scrollbar-width: none;
}
.nav-tabs::-webkit-scrollbar {
  display: none;
}
.nav-tabs a {
  color: var(--fp-nav-text);
  text-decoration: none;
  font-size: 14px;
  white-space: nowrap;
  padding: 6px 10px;
  border-radius: 6px;
  flex: none;
  scroll-margin-inline: 4px;
}
.classic-switch:hover,
.nav-tabs a:hover {
  background: var(--fp-hover);
}
.nav-tabs a.current {
  color: var(--fp-primary-ink);
  background: var(--fp-primary-soft);
}
.classic-switch:focus-visible,
.nav-tabs a:focus-visible {
  outline: 2px solid var(--fp-primary);
  outline-offset: -2px;
}
.nav-tabs .nav-vote {
  display: flex;
  align-items: center;
  gap: 3px;
  font-weight: 600;
  padding-block: 5px;
}
.nav-vote:not(.current) span {
  padding-inline: 2px;
  margin-inline: -2px;
  border-radius: 2px;
  box-shadow: inset 0 -6px #ffe37dde;
}
html[data-theme='classic-dark'] .nav-vote:not(.current) span {
  box-shadow: inset 0 -6px #805d18;
}
.search {
  width: 210px;
  height: 36px;
  background: var(--fp-search-bg);
  border: 1px solid transparent;
  color: var(--fp-nav-text);
  border-radius: var(--fp-radius-md, 8px);
  padding: 5px 12px;
  flex-shrink: 0;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}
.search:focus {
  border-color: var(--fp-primary);
  box-shadow: var(--fp-focus-ring);
}
.user {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 14px;
  flex-shrink: 0;
}
.user > a {
  color: var(--fp-nav-text);
  text-decoration: none;
  white-space: nowrap;
}
.user > a:hover {
  text-decoration: underline;
}
.bar-icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  flex: none;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--fp-nav-text);
  text-decoration: none;
  cursor: pointer;
  line-height: 1;
  transition: background-color 160ms ease, transform 160ms ease;
}
.user > .bar-icon:hover {
  background: var(--fp-hover);
  text-decoration: none;
  transform: translateY(-1px);
}
.user > .work-toggle[aria-pressed="true"] {
  box-shadow: inset 0 0 0 1px currentColor;
  background: var(--fp-hover);
}
.bar-icon.theme:hover {
  background: var(--fp-hover);
  transform: translateY(-1px);
}
.tool-divider {
  width: 1px;
  height: 18px;
  margin: 0 5px;
  background: color-mix(in srgb, var(--fp-nav-text) 14%, transparent);
}
.user > .count-link.has-msg {
  color: var(--fp-accent);
}
.nav-pre-post {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  margin-left: 5px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--fp-nav-text) 12%, transparent);
  border-radius: 9px;
  background: var(--fp-hover);
  color: var(--fp-nav-text);
  text-decoration: none;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 500;
  transition: background-color 160ms ease, transform 160ms ease;
}
.nav-pre-post :deep(.nav-icon) {
  width: 16px;
  height: 16px;
}
.user > .nav-pre-post:hover {
  background: color-mix(in srgb, var(--fp-nav-text) 8%, var(--fp-nav));
  text-decoration: underline;
  text-underline-offset: 3px;
  transform: translateY(-1px);
}
.bar-icon:focus-visible, .nav-pre-post:focus-visible, .avatar-btn:focus-visible {
  outline: 2px solid var(--fp-primary);
  outline-offset: 3px;
}
.user-menu {
  position: relative;
  margin-left: 8px;
}
.avatar-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  border-radius: var(--fp-avatar-radius);
}
.avatar {
  width: 34px;
  height: 34px;
  border-radius: var(--fp-avatar-radius);
  object-fit: cover;
  display: block;
  box-shadow: 0 0 0 2px transparent;
  transition: box-shadow 160ms ease;
}
.avatar-btn:hover .avatar,
.user-menu.open .avatar {
  box-shadow: 0 0 0 2px var(--fp-accent);
}
.avatar.fallback {
  display: grid;
  place-items: center;
  background: var(--fp-hover);
  color: var(--fp-nav-text);
  font-size: 14px;
  font-weight: 600;
}
.menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 220px;
  max-width: calc(100vw - 2 * var(--fp-page-gutter));
  max-height: calc(100dvh - var(--fp-nav-h) - 12px);
  overflow: auto;
  background: var(--fp-card);
  color: var(--fp-text);
  border: 1px solid var(--fp-border);
  border-radius: 10px;
  box-shadow: var(--fp-card-shadow, 0 8px 24px rgba(0, 0, 0, 0.12));
  padding: 0;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-4px);
  transition:
    opacity 0.12s ease,
    transform 0.12s ease,
    visibility 0.12s;
  z-index: 40;
  overflow: hidden;
}
.user-menu:hover .menu,
.user-menu.open .menu {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}
.menu-head {
  padding: 10px 12px 12px;
  border-bottom: 1px solid var(--fp-border);
}
.menu-user {
  display: flex;
  gap: 10px;
  align-items: center;
  width: auto;
  padding: 0;
  border: 0;
  background: transparent !important;
  text-decoration: none;
  color: inherit !important;
  cursor: pointer;
}
.menu-user:hover,
.menu-user.router-link-active,
.menu-user.router-link-exact-active {
  background: transparent !important;
  color: inherit !important;
}
.menu-user img {
  width: 40px;
  height: 40px;
  border-radius: var(--fp-avatar-radius);
  object-fit: cover;
  flex-shrink: 0;
}
.menu-user b {
  display: block;
  font-size: 14px;
  color: var(--fp-title);
}
.menu-user span {
  font-size: 12px;
  color: var(--fp-muted);
}
.menu-points {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--fp-muted);
}
.menu-points em {
  margin-left: 6px;
  font-style: normal;
  color: var(--fp-accent);
  font-weight: 600;
}
.menu > a:not(.menu-user),
.menu-btn,
.logout {
  display: block;
  width: 100%;
  padding: 8px 14px;
  font-size: 13px;
  color: var(--fp-text);
  text-decoration: none;
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--fp-border);
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  box-sizing: border-box;
  line-height: 21px;
}
.menu > :last-child {
  border-bottom: 0;
}
.menu > a:not(.menu-user):hover,
.menu-btn:hover,
.logout:hover {
  background: var(--fp-hover);
}
.logout {
  color: #c45c4a;
}
.shell > main {
  max-width: calc(var(--fp-page-wide) + 2 * var(--fp-page-gutter));
  margin: 0 auto;
  padding: var(--fp-page-top) var(--fp-page-gutter) 24px;
}
main.main--immersive {
  max-width: none;
  padding: 0;
}
main.main--cr-modern {
  padding-block-end: 0;
}
@media (max-height: 690px) and (max-width: 700px) {
  .shell > .main--cultivation { padding-block-end: 6px; }
}
.foot {
  background: var(--fp-footer);
  color: var(--fp-nav-text);
  border-top: 1px solid var(--fp-border);
  padding: 32px 0;
}
.foot-inner {
  max-width: var(--fp-wrap);
  margin: 0 auto;
  padding: 0 var(--fp-page-gutter);
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.partner-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr)) auto repeat(3, minmax(0, 1fr));
  align-items: stretch;
  gap: 10px;
}
.partner-divider {
  display: flex;
  align-items: center;
  color: var(--fp-muted);
  user-select: none;
}
.partner {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: center;
  padding: 12px;
  line-height: 1.4;
  border-radius: 8px;
  text-decoration: none;
  font-size: 13px;
  overflow-wrap: anywhere;
  border: 1px solid color-mix(in srgb, var(--partner-ink) 16%, var(--fp-border));
  background: color-mix(in srgb, var(--partner-tint) 55%, var(--fp-card));
  color: color-mix(in srgb, var(--partner-ink) 60%, var(--fp-title));
  transition: transform 0.2s;
}
html[data-theme='classic-dark'] .partner {
  background: color-mix(in srgb, var(--partner-ink) 11%, var(--fp-card));
  color: color-mix(in srgb, var(--partner-ink) 35%, var(--fp-title));
}
.partner:hover {
  transform: translateY(-2px);
}
.partner-title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
  font-weight: 600;
  margin-bottom: 4px;
}
.partner-title img {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  flex: none;
}
.partner-desc {
  display: block;
  color: var(--fp-muted);
}
.foot-nav {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
  border-top: 1px solid var(--fp-border);
  border-bottom: 1px solid var(--fp-border);
  padding: 24px 0;
}
.foot-col {
  min-width: 0;
}
.foot-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--fp-title);
  margin-bottom: 12px;
}
.foot-links {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
}
.foot-links a {
  color: var(--fp-nav-text);
  text-decoration: none;
  transition: color 0.2s;
}
.foot-links a:hover {
  text-decoration: underline;
}
.client-main {
  font-weight: 600;
  color: var(--fp-primary) !important;
}
.client-icons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}
.client-icons a {
  background: var(--fp-bg);
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 12px;
  border: 1px solid var(--fp-border);
  opacity: 0.85;
}
.client-icons a:hover {
  border-color: var(--fp-accent);
  background: var(--fp-hover);
  text-decoration: none;
}
.foot-bottom {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  font-size: 12px;
}
.slogan-box {
  display: flex;
  align-items: center;
  gap: 8px;
}
.slogan {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--fp-title);
}
.copy {
  text-align: right;
  line-height: 1.6;
}
.copy p {
  margin: 0 0 6px;
  color: var(--fp-muted);
}
.beian {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}
.beian a {
  color: var(--fp-nav-text);
  text-decoration: none;
}
.beian a:hover {
  text-decoration: underline;
}
.police {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

@media (max-width: 768px) {
  .foot-nav {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .foot-bottom {
    flex-direction: column;
    align-items: flex-start;
  }
  .copy, .beian {
    text-align: left;
    justify-content: flex-start;
  }
}
.beian {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  align-items: center;
}
.police {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.legal-links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  margin-top: 10px;
}
@media (max-width: 1320px) {
  .nav-tabs a {
    padding-inline: 7px;
  }
}
@media (max-width: 1260px) {
  .search {
    width: 150px;
  }
}
@media (min-width: 961px) and (max-width: 1150px) {
  .nav-tabs a { padding-inline: 4px; }
}
@media (max-width: 960px) {
  .nav {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    grid-template-rows: minmax(0, 1fr) 36px;
    gap: 2px 8px;
    padding-block: 4px;
  }
  .logo { min-width: 0; justify-self: start; max-width: 100%; }
  .user { grid-column: 2 / -1; grid-row: 1; }
  .classic-switch {
    grid-column: 3;
    grid-row: 2;
    height: 30px;
    padding-inline: 9px;
    gap: 4px;
    font-size: 12px;
  }
  .nav-tabs {
    grid-column: 1 / 3;
    grid-row: 2;
    justify-content: flex-start;
    align-self: stretch;
    padding-block: 2px;
  }
  .nav-tabs a {
    padding-inline: 9px;
  }
  .search {
    display: none;
  }
  .user {
    gap: 2px;
  }
  .tool-divider {
    margin: 0 2px;
  }
  .nav-pre-post {
    width: 34px;
    padding: 0;
    justify-content: center;
  }
  .user-menu {
    margin-left: 5px;
  }
  .nav-pre-post span {
    display: none;
  }
  .foot-inner {
    gap: 18px;
  }
  .partner-row {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .partner-row .partner {
    grid-column: span 2;
  }
  .partner-row .partner-support {
    grid-column: span 3;
  }
  .partner-divider {
    grid-column: 1 / -1;
    height: 1px;
    background: var(--fp-border);
    font-size: 0;
  }
}
@media (max-width: 480px) {
  .foot { padding-block: 22px; }
  .partner-row { gap: 6px; }
  .partner { padding: 9px 5px; font-size: 11px; }
  .partner-title { gap: 4px; }
  .partner-desc { font-size: 10px; }
  .foot-nav { gap: 20px 12px; padding-block: 18px; }
  .foot-links { gap: 8px; }
}
@media (max-width: 350px) {
  .user { gap: 0; }
  .bar-icon { width: 31px; }
  .user-menu { margin-left: 2px; }
}
@media (prefers-reduced-motion: reduce) {
  .bar-icon, .nav-pre-post, .avatar, .partner { transition: none; }
  .user > .bar-icon:hover, .bar-icon.theme:hover, .user > .nav-pre-post:hover, .partner:hover { transform: none; }
}
</style>

<style scoped lang="scss">
.auth-shell {
  max-width: 1200px;
  min-height: 180px;
  margin: 24px auto;
  padding: 0 20px;
  p { line-height: 1.6; }
  button {
    padding: 8px 14px;
    color: var(--fp-text);
    background: var(--fp-card);
    border: 1px solid var(--fp-border);
    border-radius: 6px;
    cursor: pointer;
    &:disabled { opacity: .5; cursor: default; }
  }
}
</style>
