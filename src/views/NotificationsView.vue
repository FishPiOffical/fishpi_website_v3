<script setup lang="ts">
import { formatDisplayTime } from '@/utils/time'

import { computed, onBeforeUnmount, ref, watch, useId } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { getAuthContextVersion } from '@/api/http'
import {
  type NoticeItem,
  type NoticeType,
  type UnreadCount,
} from '@/api/fishpi'
import { fetchNotificationPage, isChatNotification, markV3NotificationsRead, notificationReadKey } from '@/api/v3-notifications'
import { useAuthStore } from '@/stores/auth'
import { useNoticeStore } from '@/stores/notices'
import FpLoading from '@/components/FpLoading.vue'
import { DEFAULT_AVATAR, avatarThumbnail, fallbackAvatar } from '@/utils/avatar'
import NoticeIcon from '@/components/notifications/NoticeIcon.vue'

defineProps<{ embedded?: boolean }>()
const viewId = useId()
const titleId = `notifications-title-${viewId}`
const listId = `notification-list-${viewId}`

const tabs: { id: NoticeType; label: string; hint: string; unreadKey: keyof UnreadCount }[] = [
  { id: 'commented', label: '回帖', hint: '你发布的帖子有了新的回帖', unreadKey: 'unreadCommentedNotificationCnt' },
  { id: 'reply', label: '回复', hint: '与你的评论相关的回复', unreadKey: 'unreadReplyNotificationCnt' },
  { id: 'at', label: '@我', hint: '帖子、评论与聊天室中的提及', unreadKey: 'unreadAtNotificationCnt' },
  { id: 'following', label: '关注', hint: '你关注的人与内容的新动态', unreadKey: 'unreadFollowingNotificationCnt' },
  { id: 'point', label: '积分', hint: '积分收支与奖励通知', unreadKey: 'unreadPointNotificationCnt' },
  { id: 'broadcast', label: '同城', hint: '来自同城鱼油的消息', unreadKey: 'unreadBroadcastNotificationCnt' },
  { id: 'sys-announce', label: '系统', hint: '站点公告与系统消息', unreadKey: 'unreadSysAnnounceNotificationCnt' },
  { id: 'other', label: '其他', hint: '其他类型的站内通知', unreadKey: 'unreadOtherNotificationCnt' },
]

const auth = useAuthStore()
const notices = useNoticeStore()
const { accessToken, account } = storeToRefs(auth)
const { unread } = storeToRefs(notices)

function firstUnread(u: UnreadCount): NoticeType {
  return tabs.find((tab) => Number(u[tab.unreadKey] || 0) > 0)?.id || 'commented'
}

const type = ref<NoticeType>(firstUnread(unread.value))
const items = ref<NoticeItem[]>([])
const page = ref(1)
const pageCount = ref(0)
const shownPage = ref<number | null>(null)
let readingPage = 0, refreshQueued = false
let requestVersion = 0, active = true
function identity() { return JSON.stringify([getAuthContextVersion(), !!accessToken.value, account.value?.oId || '']) }
let boundary = identity()
type ReadTarget = NoticeType | 'all'
const pendingReadKeys = ref(new Map<ReadTarget, string>())
const reading = ref(new Set<ReadTarget>())
const loading = ref(false)
const error = ref('')
const marking = computed(() => reading.value.size > 0)
const readFailed = computed(() => [type.value, 'all' as const].find(
  target => pendingReadKeys.value.has(target) && !reading.value.has(target),
))
const currentTab = computed(() => tabs.find((tab) => tab.id === type.value)!)
const currentUnread = computed(() => tabUnread(currentTab.value.unreadKey))
const canReadType = computed(() => currentUnread.value > 0 || items.value.some((n) => n.hasRead === false))

function tabUnread(key: keyof UnreadCount) {
  return Math.max(0, Number(unread.value[key] || 0))
}

function countLabel(count: number) {
  return count > 99 ? '99+' : String(count)
}

function selectType(tab: typeof tabs[number]) {
  const shouldMark = tab.id !== 'commented' && (
    pendingReadKeys.value.has(tab.id) || unread.value[tab.unreadKey] !== 0 ||
    (type.value === tab.id && canReadType.value)
  )
  page.value = 1
  type.value = tab.id
  if (shouldMark) return mark(tab.id)
}

function clearPage() {
  shownPage.value = null
  items.value = []
  pageCount.value = 0
}

function resetPage() {
  requestVersion++
  readingPage = 0
  refreshQueued = loading.value = false
  error.value = ''
  clearPage()
}

function move(next: number) {
  if (marking.value || loading.value || next < 1 || next > pageCount.value) return
  if (page.value === next) void load()
  else page.value = next
}

async function load() {
  const token = accessToken.value, owner = identity(), category = type.value, p = page.value
  if (!token || !account.value?.oId) { resetPage(); return }
  // 合并一次读取期间的多次通知失效，结束后仅为仍打开的页补读一次。
  if (loading.value && readingPage === p) { refreshQueued = true; return }
  const version = ++requestVersion
  readingPage = p
  refreshQueued = false
  loading.value = true
  error.value = ''
  const current = () => active && version === requestVersion && owner === identity() && category === type.value && p === page.value
  try {
    const data = await fetchNotificationPage(category, p)
    if (current() && !refreshQueued) { items.value = data.items; pageCount.value = data.pageCount; shownPage.value = p }
  } catch (failure) {
    if (current()) {
      // 失败由用户显式重试。不能让等待中的失效事件绕过限流或反复读取错误页。
      refreshQueued = false
      if ([401, 403, 404, 410].includes((failure as { status?: number })?.status ?? 0)) {
        clearPage()
      }
      error.value = failure instanceof Error ? failure.message : '通知加载失败'
    }
  } finally {
    if (current()) {
      loading.value = false
      if (refreshQueued) void load()
    }
  }
}

watch(type, resetPage, { flush: 'sync' })
watch([accessToken, () => account.value?.oId], () => {
  const current = identity()
  if (current === boundary) return
  boundary = current
  resetPage(); pendingReadKeys.value.clear(); reading.value.clear(); page.value = 1
}, { flush: 'sync' })
watch(
  () => [accessToken.value, account.value?.oId, type.value, page.value, notices.revision],
  () => { void load() },
  { immediate: true },
)
onBeforeUnmount(() => { active = false; requestVersion++; pendingReadKeys.value.clear() })

const router = useRouter()
const SITE = /^https?:\/\/fishpi\.cn(?=\/|$)/

function localize(url: string) {
  return url.replace(SITE, '') || '/'
}

function noticeHref(n: NoticeItem) {
  const url = n.commentSharpURL || n.url || ''
  return url ? localize(url) : ''
}

function noticeTitle(n: NoticeItem) {
  return n.commentArticleTitle || n.articleTitle || ''
}

function noticeAuthor(n: NoticeItem) {
  return n.commentAuthorName || n.authorName || n.userName || ''
}

function noticeAvatar(n: NoticeItem) {
  return n.commentAuthorThumbnailURL || n.thumbnailURL || n.userAvatarURL || DEFAULT_AVATAR
}

/** 聊天室 @（dataType 38）的 content 是原始 Markdown，其余为服务端渲染好的 HTML。 */
function isPlain(n: NoticeItem) {
  return !n.commentContent && !n.description && Boolean(n.content)
}

function plainText(n: NoticeItem) {
  return (n.content || '').replace(/<[^>]*>/g, '').trim()
}

function noticeHtml(n: NoticeItem) {
  const html = n.commentContent || n.description || n.content || ''
  return html.replace(/href="https?:\/\/fishpi\.cn(?=[/"])/g, 'href="')
}

function onBodyClick(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return
  const a = (e.target as HTMLElement).closest('a')
  const href = a?.getAttribute('href') || ''
  if (!href.startsWith('/') || href.startsWith('//') || a?.target === '_blank') return
  e.preventDefault()
  void router.push(href)
}

function noticeTime(n: NoticeItem) { return formatDisplayTime(n.commentCreateTime || n.createTime) }

async function mark(target: ReadTarget) {
  const owner = identity()
  if (!accessToken.value || reading.value.has(target) || reading.value.has('all') ||
    (target === 'all' && marking.value)) return
  const current = () => active && owner === identity()
  reading.value.add(target)
  try {
    let key = pendingReadKeys.value.get(target)
    if (!key) {
      key = notificationReadKey()
      pendingReadKeys.value.set(target, key)
    }
    await markV3NotificationsRead(target, key)
    if (!current()) return
    pendingReadKeys.value.delete(target)
    notices.invalidate()
  } catch {
    // Keep the original key for an explicit retry of this category.
  } finally {
    if (current()) reading.value.delete(target)
  }
}
function readType() { return mark(type.value) }
function readAll() { return mark('all') }

</script>

<template>
  <section class="notifications-page fp-page fp-ui" :class="{ embedded }" :aria-labelledby="titleId">
    <header class="page-heading fp-page-heading">
      <div>
        <h1 class="fp-page-title" :id="titleId">通知</h1>
        <p class="page-summary fp-page-description" role="status">
          <template v-if="notices.loading">正在更新未读数</template>
          <template v-else-if="notices.error">未读数暂不可用</template>
          <template v-else-if="notices.total > 0">你有 <strong>{{ notices.total }}</strong> 条未读通知</template>
          <template v-else>暂时没有未读通知</template>
        </p>
      </div>
      <button type="button" class="action-button fp-control" :disabled="marking || notices.total <= 0" @click="readAll">
        <NoticeIcon name="check" />全部标为已读
      </button>
    </header>

    <div class="notification-layout">
      <aside class="category-panel">
        <p class="category-heading">消息分类</p>
        <nav class="categories" aria-label="通知分类">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="category fp-control"
            :class="{ selected: type === tab.id }"
            :aria-pressed="type === tab.id"
            :aria-controls="listId"
            @click="selectType(tab)"
          >
            <NoticeIcon :name="tab.id" />
            <span>{{ tab.label }}</span>
            <span v-if="tabUnread(tab.unreadKey) > 0" class="count" :aria-label="`${tabUnread(tab.unreadKey)} 条未读`">{{ countLabel(tabUnread(tab.unreadKey)) }}</span>
          </button>
        </nav>
      </aside>

      <div :id="listId" class="list-panel" :aria-busy="loading">
        <header class="list-heading fp-page-heading">
          <div class="list-heading-copy">
            <div class="list-title"><h2>{{ currentTab.label }}</h2><span v-if="currentUnread > 0" class="unread-label">{{ currentUnread }} 条未读</span></div>
            <p>{{ currentTab.hint }}</p>
          </div>
          <div class="list-actions">
            <button v-if="type === 'commented'" type="button" class="read-button fp-control" :disabled="marking || (!canReadType && !pendingReadKeys.has(type)) || loading" @click="readType">本类已读</button>
            <button type="button" class="refresh-button fp-control" aria-label="刷新通知" title="刷新通知" :disabled="loading || marking" @click="load"><NoticeIcon name="refresh" /></button>
          </div>
        </header>
        <p v-if="readFailed" class="read-error" role="alert">
          标记已读失败
          <button type="button" class="fp-control" :disabled="marking" @click="mark(readFailed)">重试</button>
        </p>
        <FpLoading v-if="loading && shownPage === null" :rows="5" />
        <div v-if="error" :class="shownPage === null ? 'empty-state error-state' : 'read-error'" role="alert">
          <span class="empty-icon"><NoticeIcon name="inbox" /></span>
          <h3>通知加载遇到问题</h3><p>{{ error }}</p>
          <button type="button" class="action-button fp-control" @click="load">{{ shownPage && page !== shownPage ? '重试第 ' + page + ' 页' : '重新加载' }}</button>
        </div>
        <div v-if="shownPage !== null && !items.length" class="empty-state">
          <span class="empty-icon"><NoticeIcon :name="type" /></span>
          <h3>暂无{{ currentTab.label }}通知</h3><p>有新的消息时，会显示在这里</p>
        </div>
        <ol v-else-if="items.length" class="notice-list">
          <li v-for="(n, i) in items" :key="n.oId || i" class="notice" :class="{ unread: n.hasRead === false }">
            <RouterLink v-if="noticeAuthor(n)" :to="`/member/${encodeURIComponent(noticeAuthor(n))}`" class="avatar" :data-user-card="noticeAuthor(n)" :aria-label="`查看 ${noticeAuthor(n)} 的主页`">
              <img :src="avatarThumbnail(noticeAvatar(n), 38)" alt="" loading="lazy" @error="fallbackAvatar" />
            </RouterLink>
            <span v-else class="notice-symbol"><NoticeIcon :name="type" /></span>
            <div class="notice-content">
              <div class="notice-meta">
                <RouterLink v-if="noticeAuthor(n)" :to="`/member/${encodeURIComponent(noticeAuthor(n))}`" class="author">{{ noticeAuthor(n) }}</RouterLink>
                <span v-else class="author">{{ n.notificationTitle || `${currentTab.label}消息` }}</span>
                <span v-if="isChatNotification(n.dataType)" class="source-label">聊天室</span>
                <span v-if="n.hasRead === false" class="unread-dot" aria-label="未读" />
                <time>{{ noticeTime(n) }}</time>
              </div>
              <RouterLink v-if="noticeHref(n) && noticeTitle(n)" :to="noticeHref(n)" class="notice-title">{{ noticeTitle(n) }}</RouterLink>
              <div v-if="isPlain(n)" class="notice-body plain">{{ plainText(n) }}</div>
              <div v-else class="notice-body" @click="onBodyClick" v-html="noticeHtml(n)" />
              <RouterLink v-if="n.contentAvailable !== false && isChatNotification(n.dataType)" :to="n.url || '/cr'" class="context-link">
                {{ n.chatMessageId ? '查看原消息' : '前往聊天室' }}<NoticeIcon name="chevron" />
              </RouterLink>
            </div>
          </li>
        </ol>
        <footer v-if="shownPage !== null && (items.length || shownPage > 1)" class="pager" aria-label="通知分页">
          <span v-if="loading && page !== shownPage" role="status" class="page-number">正在读取第 {{ page }} 页…</span>
          <span v-else class="page-number">第 {{ shownPage }} 页</span>
          <div class="page-buttons">
            <button class="fp-control" type="button" :disabled="shownPage <= 1 || marking || loading" @click="move(shownPage - 1)">上一页</button>
            <button class="fp-control" type="button" :disabled="shownPage >= pageCount || marking || loading" @click="move(shownPage + 1)">下一页</button>
          </div>
        </footer>
      </div>
    </div>
  </section>
</template>

<style scoped>
.notifications-page {   }
.read-error { display: flex; align-items: center; gap: 8px; margin: 8px 16px; color: var(--fp-muted); }
.page-heading { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin: 0 0 var(--fp-page-gap); }
h1 { margin: 0; color: var(--fp-title); font-size: 24px; font-weight: 600; letter-spacing: .02em; }
.page-summary { margin: 7px 0 0; color: var(--fp-muted); font-size: 13px; }
.page-summary strong { color: var(--fp-accent); font-weight: 600; font-variant-numeric: tabular-nums; }
button { cursor: pointer; color: var(--fp-text); }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible, a:focus-visible { outline: 2px solid var(--fp-primary); outline-offset: 3px; }
.action-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 9px 13px; border: 1px solid var(--fp-border); border-radius: 8px; background: var(--fp-card); font-size: 12px; white-space: nowrap; }
.action-button svg { width: 16px; height: 16px; }
.action-button:not(:disabled):hover { background: var(--fp-hover); }
.notification-layout { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: var(--fp-page-gap, 20px); align-items: start; }
.category-panel { position: sticky; top: calc(var(--fp-nav-h) + 14px); padding: 14px 8px 8px; border: 1px solid var(--fp-border); border-radius: var(--fp-panel-radius); background: var(--fp-card); box-shadow: var(--fp-card-shadow); }
.category-panel > .page-summary { display: none !important; }
.category-heading { margin: 0 12px 10px; font-size: 11px; color: var(--fp-muted); letter-spacing: .1em; }
.categories { display: flex; flex-direction: column; gap: 2px; }
.category { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 9px 12px; border: 0; border-radius: 8px; background: transparent; text-align: left; font-size: 13px; transition: background-color 160ms ease; }
.category svg { width: 18px; height: 18px; color: var(--fp-muted); flex: none; }
.category:hover { background: var(--fp-hover); }
.category.selected { color: var(--fp-accent); background: color-mix(in srgb, var(--fp-accent) 9%, var(--fp-card)); font-weight: 600; }
.category.selected svg { color: inherit; }
.count { display: grid; place-items: center; min-width: 19px; height: 19px; padding: 0 5px; margin-left: auto; border-radius: 6px; color: #fff; background: var(--fp-accent); font-size: 10px; font-weight: 500; font-variant-numeric: tabular-nums; }
.list-panel { min-width: 0; min-height: 470px; border: 1px solid var(--fp-border); border-radius: var(--fp-panel-radius); background: var(--fp-card); box-shadow: var(--fp-card-shadow); overflow: hidden; }
.list-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 22px 24px; border-bottom: 1px solid var(--fp-border); }
.list-heading-copy { min-width: 0; }
.list-title { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
h2 { margin: 0; color: var(--fp-title); font-size: 17px; font-weight: 500; }
.unread-label { color: var(--fp-accent); font-size: 11px; }
.list-heading p { margin: 6px 0 0; color: var(--fp-muted); font-size: 12px; line-height: 1.5; }
.list-actions { display: flex; gap: 8px; align-items: center; flex: none; }
.read-button, .refresh-button { padding: 6px 8px; border: 0; border-radius: 6px; background: transparent; color: var(--fp-muted); font-size: 12px; white-space: nowrap; }
.refresh-button { display: none !important; place-items: center; width: 30px; height: 30px; }
.refresh-button svg { width: 16px; height: 16px; }
.read-button:not(:disabled):hover, .refresh-button:not(:disabled):hover { background: var(--fp-hover); }
.hint, time { color: var(--fp-muted); font-size: 11px; }
.data-hint { margin: 16px 24px; }
.notice-list { list-style: none; margin: 0; padding: 0 24px; }
.notice { position: relative; display: flex; align-items: flex-start; gap: 14px; padding: 22px 0; border-bottom: 1px solid var(--fp-border); }
.notice:last-child { border-bottom: 0; }
.notice.unread { background: color-mix(in srgb, var(--fp-accent) 4%, var(--fp-card)); margin: 0 -24px; padding: 22px 24px; }
.notice.unread::before { content: ''; position: absolute; top: 22px; bottom: 22px; left: 0; width: 3px; background: var(--fp-accent); border-radius: 0 3px 3px 0; }
.avatar, .notice-symbol { display: grid; place-items: center; flex: none; width: 38px; height: 38px; border-radius: 50%; overflow: hidden; }
.avatar { border-radius: var(--fp-avatar-radius); }
.avatar img { display: block; width: 100%; height: 100%; object-fit: cover; }
.notice-symbol { color: var(--fp-muted); background: var(--fp-hover); border: 1px solid var(--fp-border); }
.notice-symbol svg { width: 19px; height: 19px; }
.notice-content { min-width: 0; flex: 1; }
.notice-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 9px; min-height: 20px; }
.author { color: var(--fp-text); font-size: 13px; font-weight: 500; overflow-wrap: anywhere; }
.source-label { color: var(--fp-muted); font-size: 10px; background: var(--fp-hover); padding: 2px 5px; border-radius: 4px; }
.unread-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--fp-accent); }
time { margin-left: auto; font-variant-numeric: tabular-nums; }
a { text-decoration: none; }
a:hover { text-decoration: underline; text-underline-offset: 3px; }
.notice-title { display: inline-block; margin-top: 7px; color: var(--fp-title); font-size: 15px; font-weight: 500; line-height: 1.6; overflow-wrap: anywhere; }
.notice-body { margin-top: 7px; color: var(--fp-text); font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; }
.notice-body.plain { white-space: pre-wrap; }
.notice-body :deep(img) { max-width: 100%; max-height: 240px; height: auto; object-fit: contain; border-radius: 6px; }
.notice-body :deep(img.emoji) { max-height: 24px; vertical-align: middle; }
.notice-body :deep(a) { color: var(--fp-link); text-decoration: none; }
.notice-body :deep(a:hover) { text-decoration: underline; text-underline-offset: 3px; }
.notice-body :deep(p) { margin: 0 0 5px; }
.notice-body :deep(p:last-child) { margin-bottom: 0; }
.notice-body :deep(blockquote) { margin: 8px 0; padding: 3px 12px; border-left: 2px solid var(--fp-border); color: var(--fp-muted); }
.context-link { display: inline-flex; align-items: center; gap: 3px; margin-top: 10px; color: var(--fp-muted); font-size: 11px; }
.context-link svg { width: 12px; height: 12px; }
.empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 360px; padding: 40px 24px; text-align: center; }
.empty-icon { display: grid; place-items: center; width: 62px; height: 62px; margin-bottom: 18px; border-radius: 20px; background: var(--fp-hover); color: var(--fp-muted); }
.empty-icon svg { width: 28px; height: 28px; }
.empty-state h3 { margin: 0; font-size: 15px; font-weight: 500; }
.empty-state p { margin: 8px 0 0; font-size: 12px; color: var(--fp-muted); line-height: 1.7; overflow-wrap: anywhere; }
.error-state .action-button { margin-top: 18px; }
.pager { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 18px 24px; border-top: 1px solid var(--fp-border); }
.page-number { font-size: 12px; color: var(--fp-muted); font-variant-numeric: tabular-nums; }
.page-buttons { display: flex; gap: 8px; }
.page-buttons button { padding: 6px 11px; border: 1px solid var(--fp-border); border-radius: 6px; background: transparent; font-size: 12px; }
.page-buttons button:not(:disabled):hover { background: var(--fp-hover); }
@media (max-width: 760px) {
  .page-heading { margin-bottom: 18px; gap: 12px; }
  h1 { font-size: 21px; }
  .action-button { padding: 8px 10px; }
  .notification-layout { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .category-panel { position: static; padding: 7px; border-radius: var(--fp-panel-radius); }
  .category-heading { display: none; }
  .categories { flex-direction: row; overflow-x: auto; scrollbar-width: thin; }
  .category { flex: none; width: auto; min-height: 40px; padding: 8px 11px; gap: 6px; white-space: nowrap; }
  .category svg { display: none; }
  .count { height: 17px; min-width: 17px; font-size: 9px; }
  .list-heading { padding: 18px; gap: 8px; }
  .list-actions { gap: 2px; }
  .notice-list { padding: 0 18px; }
  .notice { gap: 10px; padding: 18px 0; }
  .notice.unread { margin: 0 -18px; padding: 18px; }
  .notice.unread::before { top: 18px; bottom: 18px; }
  .avatar, .notice-symbol { width: 32px; height: 32px; }
  .notice-meta time { width: 100%; margin-left: 0; font-size: 10px; }
  .notice-title { font-size: 14px; }
  .pager { padding: 16px 18px; }
}
@media (pointer: coarse) {
  .category, .pager button { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .category { transition: none; }
}

.embedded { width: 100%; margin: 0; padding: 0; }
.embedded .page-heading { margin-bottom: 12px; gap: 8px; }
.embedded h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.embedded .page-summary { margin: 0; font-size: 12px; }
.embedded .notification-layout { grid-template-columns: minmax(0, 1fr); gap: 10px; }
.embedded .category-panel { position: static; padding: 5px; box-shadow: none; }
.embedded .category-heading { display: none; }
.embedded .categories { flex-direction: row; flex-wrap: wrap; }
.embedded .category { width: auto; min-height: 34px; padding: 7px 9px; gap: 5px; font-size: 12px; }
.embedded .category svg { display: none; }
.embedded .list-panel { min-height: 0; box-shadow: none; }
.embedded .list-heading { padding: 12px; gap: 8px; }
.embedded .list-heading p { display: none; }
.embedded .notice-list { padding: 0 12px; }
.embedded .notice { gap: 9px; padding: 14px 0; }
.embedded .notice.unread { margin: 0 -12px; padding: 14px 12px; }
.embedded .empty-state { min-height: 200px; padding: 24px 12px; }
.embedded .pager { padding: 12px; }
.embedded .notice-meta { flex-wrap: wrap; }
.embedded .notice-meta time { margin-left: 0; }
</style>
