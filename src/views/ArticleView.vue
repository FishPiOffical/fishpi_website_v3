<script setup lang="ts">
import { vCommunityLinks } from '@/router/communityLinks'
import ArticlePinBadge from '@/components/articles/ArticlePinBadge.vue'
import { vArticleCode } from '@/utils/articleCode'
import { formatDisplayTime } from '@/utils/time'

import type { ParagraphPage } from '@/api/v3-comments'
import { articleTitle } from '@/utils/text'
import { ANONYMOUS_AVATAR, avatarStyle, imagePreviewSource, withImageThumbnailSrcset } from '@/utils/avatar'
import { computed, defineAsyncComponent, inject, nextTick, onMounted, onUnmounted, ref, watch, watchPostEffect } from 'vue'
import type { TakeArticleRead } from '@/router/articleNavigation'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import type { ArticleComment, ArticleDetail } from '@/api/fishpi'
import { v3ArticleBody, v3ArticleComments, v3ArticleAnchors } from '@/api/v3-content'
import ContentRelationButton from '@/components/articles/ContentRelationButton.vue'
import ArticleInteraction from '@/components/articles/ArticleInteraction.vue'
import VipNickname from '@/components/user/VipNickname.vue'
import {articleHeat} from '@/api/v3-article-heat'
import {subscribeArticleChanges} from '@/api/v3-realtime'
import ArticleOwnerActions from '@/components/articles/ArticleOwnerActions.vue'
import RevisionHistory from '@/components/articles/RevisionHistory.vue'
import { ApiError,getAuthContextVersion } from '@/api/http'
import QuickReplyPanel from '@/components/articles/QuickReplyPanel.vue'
import CommentComposer from '@/components/articles/CommentComposer.vue'
import ArticleCommentLocation from '@/components/articles/ArticleCommentLocation.vue'
import ArticleThreadReplies from '@/components/articles/ArticleThreadReplies.vue'
import type {CommentLocation} from '@/api/v3-comment-location'
import { useV3CommentsStore } from '@/stores/v3Comments'
import MedalList from '@/components/medal/MedalList.vue'
import V3ReactionBar from '@/components/V3ReactionBar.vue'
import { useV3ReactionsStore } from '@/stores/v3Reactions'
import ReportDialog from '@/components/ReportDialog.vue'
import { usePageSeo } from '@/composables/usePageSeo'
import { consumeArticlePayload } from '@/seo/payload'
import { absoluteUrl, SITE_DEFAULT_DESC, stripHtml } from '@/seo/site'
import { useAuthStore } from '@/stores/auth'
import ArticleSkeleton from '@/components/ArticleSkeleton.vue'
import CommentItem from '@/components/CommentItem.vue'
import ImageLightbox from '@/components/ImageLightbox.vue'
import LongArticleReader from '@/components/articles/LongArticleReader.vue'
import { useLayoutStore } from '@/stores/layout'
import { createReusableTemplate } from '@/utils/reusableTemplate'
import { preloadMarkdownEditor } from '@/utils/markdownEditorAssets'
import { useArticleViewActivity } from '@/composables/useArticleViewActivity'

const reactionEvents=useV3ReactionsStore()
const route = useRoute(), router = useRouter()
const routeMounted=ref(false)
const ArticleAdminActions = defineAsyncComponent(() => import('@/components/articles/ArticleAdminActions.vue'))
const RandomArticles = defineAsyncComponent(() => import('@/components/discovery/RandomArticles.vue'))
const adminNeedsRefresh = ref(false)
const loginRedirect=computed(()=>routeMounted.value?route.fullPath:route.fullPath.split('#')[0])
function retryPublicArticle(){if(!accessToken.value&&article.value?.oId===id.value)void load(true,'public')}
onMounted(()=>{routeMounted.value=true;if(typeof window!=='undefined')window.addEventListener('fp:retry-public',retryPublicArticle)})
onUnmounted(()=>{if(typeof window!=='undefined')window.removeEventListener('fp:retry-public',retryPublicArticle)})
const auth = useAuthStore()
const commentWrites=useV3CommentsStore(),commandOrigin=Symbol('article-comment-delete'),commentRefreshError=ref('')
const { accessToken, isLoggedIn, account } = storeToRefs(auth)

const article = ref<ArticleDetail | null>(null)
// 仅本次直达时下发的匿名正文可跨过首次会话恢复，不复用任何已登录详情。
const publicPreview = ref(false)
const startupContext = getAuthContextVersion()
const firstParagraphPage = ref<ParagraphPage>()
const displayArticleHtml = computed(() => withImageThumbnailSrcset(article.value?.articleContent || '', 720, 520))
const loading = ref(true), articleReading = ref(false)
const commentReadError = ref(''), paragraphReadError = ref('')
const error = ref('')
const actionMsg = ref('')
const ownerRefreshError=ref(''),ownerDeletedId=ref('')
const zoomed = ref('')
const replyId = ref('')
const replyComment = ref<ArticleComment | null>(null)
const paragraphIdForReply = ref('')
const commentPage = ref(1)
const locatedComment=ref<CommentLocation|null>(null)
function positionComment(value:CommentLocation){locatedComment.value=value;if(value.type===0){commentPage.value=value.page;readerRef.value?.openComments()}}
const heat = ref<number|null>(null),heatError=ref(''),realtimeReadError=ref('')
const editingId = ref('')
const bodyEl = ref<HTMLElement | null>(null)
const toc = ref<{ id: string; text: string; level: number }[]>([])
const viewerIdentity=computed(()=>`${getAuthContextVersion()}:${!!accessToken.value}:${account.value?.oId||''}`)
let stopArticle:(()=>void)|null=null,subscriptionKey='',heatRequest:AbortController|null=null,heatSequence=0
let readVersion = 0, disposed = false
const takeArticleRead = inject<TakeArticleRead | null>('takeArticleRead', null)
const articleReads = new Map<string, Promise<ArticleDetail>>()
let navigationRead: AbortController | undefined
const commentReads = new Map<string, ReturnType<typeof v3ArticleComments>>()

// Only concurrent requests for this mounted reader may share a response.
function readOnce<T>(requests: Map<string, Promise<T>>, key: string, fresh: boolean, read: () => Promise<T>) {
  const pending = requests.get(key)
  if (pending && !fresh) return pending
  const operation = read().finally(() => {
    if (requests.get(key) === operation) requests.delete(key)
  })
  requests.set(key, operation)
  return operation
}

function clearArticleReads(keepPreview = false) {
  ++readVersion
  navigationRead?.abort()
  navigationRead = undefined
  ++anchorSequence
  anchorRequest?.abort()
  firstParagraphPage.value = undefined
  publicPreview.value = keepPreview
  adminNeedsRefresh.value = false
  articleReads.clear()
  commentReads.clear()
  commentReadError.value = paragraphReadError.value = commentRefreshError.value = ''
  articleReading.value = false
  editingId.value = replyId.value = paragraphIdForReply.value = zoomed.value = ''
  replyComment.value = null
  if (!keepPreview) toc.value = []
}

const id = computed(() => String(route.params.id || ''))
const tocReady = ref(false)
const hasToc = computed(() =>
  tocReady.value ? toc.value.length > 0 : /<h[1-3][\s>]/i.test(article.value?.articleContent || ''),
)

async function buildToc() {
  await nextTick()
  const root = bodyEl.value
  if (!root) {
    toc.value = []
    return
  }
  const nodes = [...root.querySelectorAll('h1, h2, h3')]
  toc.value = nodes.map((el, i) => {
    if (!el.id) el.id = `toc-${i}`
    return {
      id: el.id,
      text: (el.textContent || '').trim(),
      level: Number(el.tagName.slice(1)) || 2,
    }
  }).filter((item) => item.text)
  tocReady.value = true
}

function jumpToc(anchor: string) {
  document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const commentsReady = computed(() => article.value?.pagination?.paginationCurrentPageNum === commentPage.value && Array.isArray(article.value.articleComments))
const randomPanel = ref<HTMLElement | null>(null)
const showRandom = ref(false)
watch(randomPanel, (panel, _, onCleanup) => {
  showRandom.value = false
  if (!panel) return
  if (typeof IntersectionObserver === 'undefined') { showRandom.value = true; return }
  const observer = new IntersectionObserver(entries => {
    if (panel !== randomPanel.value || !entries.some(entry => entry.isIntersecting)) return
    showRandom.value = true
    observer.disconnect()
  }, { rootMargin: '320px' })
  observer.observe(panel)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
const comments = computed<ArticleComment[]>(() => commentsReady.value ? article.value!.articleComments! : [])
const replyAuthor = computed(() => replyComment.value?.commentAuthorName || comments.value.find((c) => c.oId === replyId.value)?.commentAuthorName || replyId.value)
const nice = computed(() => article.value?.articleNiceComments || [])
const commentPages = computed(() => Number(article.value?.pagination?.paginationPageCount ?? 0))
const tagList = computed(() =>
  String(article.value?.articleTags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean),
)
const metals = computed(() => article.value?.sysMetal || article.value?.articleAuthor?.sysMetal || [])
const canEdit = computed(
  () => !!isLoggedIn.value && !!account.value?.oId && !!article.value?.articleAuthorId && article.value.articleAuthorId === account.value.oId,
)
const isQnA = computed(() => Number(article.value?.articleType) === 5)
const isLong = computed(() => Number(article.value?.articleType) === 6)
const column = computed(() => article.value?.longArticleColumnView || null)
const commentTotal = computed(() => Number(article.value?.articleCommentCount ?? comments.value.length))

const TYPE_BADGES: Record<number, string> = { 1: '🔒 机要', 2: '📢 同城广播', 3: '💭 思绪', 5: '❓ 问答', 6: '📖 长文章' }
const STATEMENT_LABELS: Record<number, string> = {
  1: '包含 AI 辅助创作',
  2: '包含剧透',
  3: '虚构演绎，仅供娱乐',
}
const typeBadge = computed(() => TYPE_BADGES[Number(article.value?.articleType)] || '')
const commentingEnabled = computed(() => !publicPreview.value && article.value?.articleCommentable === true)
const statementLabel = computed(() => article.value?.articleStatement == null ? '状态暂不可用' : STATEMENT_LABELS[article.value.articleStatement] || '')

watchPostEffect(onCleanup => {
  if (typeof requestAnimationFrame !== 'function' || !routeMounted.value || !isLoggedIn.value ||
      !commentingEnabled.value || !article.value?.articleContent ||
      (!bodyEl.value && !readerRef.value)) return
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData) return
  let frame = 0, cancelIdle: (() => void) | undefined
  const schedule = () => {
    // 首屏先绘制，编辑器脚本只预取，不在阅读时执行。
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (typeof window.requestIdleCallback === 'function') {
          const job = window.requestIdleCallback(preloadMarkdownEditor)
          cancelIdle = () => window.cancelIdleCallback(job)
        } else {
          preloadMarkdownEditor()
        }
      })
    })
  }
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, { once: true })
  onCleanup(() => {
    window.removeEventListener('load', schedule)
    cancelAnimationFrame(frame)
    cancelIdle?.()
  })
})

const quickReplyOpen = ref(false)
const quickReplyStarted = ref(false)
const quickReplyHasDraft = ref(false)
const quickReplyEntry = ref<HTMLElement | null>(null)
const replyEntryPassed = ref(false)
watch(quickReplyEntry, (entry, _, onCleanup) => {
  replyEntryPassed.value = false
  if (!entry || typeof IntersectionObserver === 'undefined') return
  const observer = new IntersectionObserver(([position]) => {
    replyEntryPassed.value = !position.isIntersecting && position.boundingClientRect.bottom <= (position.rootBounds?.top ?? 0)
  })
  observer.observe(entry)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
function openQuickReply() {
  if (!commentingEnabled.value) return
  if (!isLoggedIn.value) { void router.push({ path: '/login', query: { redirect: loginRedirect.value } }); return }
  quickReplyStarted.value = true
  quickReplyOpen.value = true
}
function openArticleReply() {
  if (!quickReplyHasDraft.value) clearReplyTarget()
  openQuickReply()
}
watch([id, viewerIdentity], () => {
  quickReplyOpen.value = false
  quickReplyStarted.value = false
  quickReplyHasDraft.value = false
})
const composerRef = ref<InstanceType<typeof CommentComposer> | null>(null)
const readerRef = ref<InstanceType<typeof LongArticleReader> | null>(null)
useArticleViewActivity(() => id.value, () => viewerIdentity.value, () => {
  if (!routeMounted.value || !isLoggedIn.value || publicPreview.value || loading.value ||
    article.value?.oId !== id.value || !article.value.articleContent) return null
  return isLong.value ? readerRef.value?.contentEl ?? null : bodyEl.value
})
const [DefineOwnerActions, ReuseOwnerActions] = createReusableTemplate()
const [DefineAdminActions, ReuseAdminActions] = createReusableTemplate()
const [DefineReward, ReuseReward] = createReusableTemplate()
const [DefineComments, ReuseComments] = createReusableTemplate()
const [DefineComposer, ReuseComposer] = createReusableTemplate()
const shareCopied = ref(false)
const shareUrl = computed(() => {
  const base = absoluteUrl(`/article/${id.value}`)
  return account.value?.userName ? `${base}?r=${encodeURIComponent(account.value.userName)}` : base
})
const weiboShareUrl = computed(
  () =>
    `https://service.weibo.com/share/share.php?title=${encodeURIComponent(article.value?.articleTitle || '')}&url=${encodeURIComponent(shareUrl.value)}`,
)
const twitterShareUrl = computed(
  () =>
    `https://twitter.com/intent/tweet?text=${encodeURIComponent(article.value?.articleTitle || '')}&url=${encodeURIComponent(shareUrl.value)}`,
)

async function copyShare() {
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    shareCopied.value = true
    setTimeout(() => (shareCopied.value = false), 2000)
  } catch {
    actionMsg.value = '复制失败，请手动复制地址栏链接'
  }
}

function gotoCommentPage(page: number) {
  commentPage.value = page
  if (isLong.value) readerRef.value?.scrollCommentsTop()
  else document.getElementById('articleCommentsPanel')?.scrollIntoView({ block: 'start' })
}

const articleDesc = computed(() => {
  const raw = article.value?.articleContent || article.value?.articleOriginalContent || ''
  return stripHtml(raw) || SITE_DEFAULT_DESC
})

usePageSeo(() => {
  const a = article.value
  if (!a) {
    return { title: '帖子', path: route.fullPath, robots: 'index,follow' }
  }
  const author = a.articleAnonymous === 1 ? '' : a.articleAuthorName || a.articleAuthor?.userName || ''
  return {
    title: articleTitle(a),
    description: articleDesc.value,
    path: `/article/${a.oId}`,
    image: a.articleAuthorThumbnailURL48,
    type: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: articleTitle(a),
      description: articleDesc.value,
      author: author
        ? { '@type': 'Person', name: a.articleAuthorNickname || author, url: absoluteUrl(`/member/${author}`) }
        : undefined,
      datePublished: a.articleCreateTimeStr || undefined,
      mainEntityOfPage: absoluteUrl(`/article/${a.oId}`),
      image: a.articleAuthorThumbnailURL48 || absoluteUrl('/favicon.svg'),
    },
  }
})

function isOwnComment(c: ArticleComment) {
  return Boolean(account.value && c.commentAuthorId && c.commentAuthorId === account.value.oId)
}

let realtimeTimer: ReturnType<typeof setTimeout> | undefined
let realtimeDirty = false
let realtimeRunning = false

function queueArticleRefresh(key: string, refresh: () => Promise<void>) {
  if (subscriptionKey !== key) return
  realtimeDirty = true
  if (realtimeTimer !== undefined || realtimeRunning) return
  realtimeTimer = setTimeout(async () => {
    realtimeTimer = undefined
    if (subscriptionKey !== key || !realtimeDirty) return
    realtimeDirty = false
    realtimeRunning = true
    try { await refresh() }
    finally {
      if (subscriptionKey === key) {
        realtimeRunning = false
        if (realtimeDirty) queueArticleRefresh(key, refresh)
      }
    }
  }, 300)
}

function clearArticleRefresh() {
  clearTimeout(realtimeTimer)
  realtimeTimer = undefined
  realtimeDirty = false
  realtimeRunning = false
}

function disconnectHeat() {
 clearArticleRefresh()
 stopArticle?.();stopArticle=null;subscriptionKey='';heatSequence++;heatRequest?.abort();heatRequest=null;heat.value=null;heatError.value=''
}
function articleUnavailable(target:string,reader:string) {
 if(disposed||target!==id.value||reader!==viewerIdentity.value)return
 clearArticleReads();article.value=null;loading.value=false
 error.value='文章不存在或当前已无权阅读';disconnectHeat()
}
function connectHeat() {
 if(import.meta.env.SSR||publicPreview.value||!accessToken.value||!article.value||article.value.oId!==id.value)return
 const target=id.value,reader=viewerIdentity.value,key=JSON.stringify([target,reader,accessToken.value])
 if(subscriptionKey===key)return
 stopArticle?.();clearArticleRefresh();subscriptionKey=key
 stopArticle=subscribeArticleChanges(target,()=>{
  if(subscriptionKey!==key||reader!==viewerIdentity.value||target!==id.value)return
  queueArticleRefresh(key, async () => {
   if (!article.value?.interactions?.reactions) reactionEvents.invalidate('article',target)
   const comments = (article.value?.articleComments || []).flatMap(comment => [comment, ...(comment.commentThreadReplies ?? [])])
   // An invalidation arriving before the first comments page settles also
   // invalidates that pending response, even on servers without snapshots.
   if (articleReading.value || !commentsReady.value || article.value?.interactions || comments.some(comment => comment.interactions !== undefined)) {
     await Promise.all([load(true, 'realtime'), readerRef.value?.refreshParagraphComments()])
     return
   }
   for (const comment of comments) reactionEvents.invalidate('comment', comment.oId)
   if (!heatRequest) await refreshHeat()
  })
 },()=>articleUnavailable(target,reader))
}
async function ownerChanged(target:string){if(target===id.value)await load(true,'owner')}
function adminChanged(target: string) {
  if (target !== id.value || article.value?.oId !== target || !isLoggedIn.value) return
  void load(true, 'admin')
}
async function ownerDeleted(target:string){
 if(target!==id.value)return
 clearArticleReads();disconnectHeat();article.value=null;loading.value=false;ownerDeletedId.value=target;error.value='文章已删除'
 try{await router.replace('/')}catch{if(id.value===target)error.value='文章已删除，返回首页失败，请点击返回首页。'}
}
async function refreshHeat() {
 heatRequest?.abort();const run=++heatSequence,reader=viewerIdentity.value,target=id.value
 heat.value=null;heatError.value=''
 if(import.meta.env.SSR||!accessToken.value||!article.value||article.value.oId!==target)return
 const abort=new AbortController();heatRequest=abort
 const valid=()=>run===heatSequence&&reader===viewerIdentity.value&&target===id.value&&!abort.signal.aborted
 try{const value=await articleHeat(target,abort.signal);if(valid())heat.value=value}
 catch{if(valid())heatError.value='热度暂不可用'}
 finally{if(valid())heatRequest=null}
}

function denied(e: unknown) {
  return e instanceof ApiError && [401, 403, 404, 410].includes(e.status)
}

async function load(force=false,reason:'comments'|'owner'|'admin'|'realtime'|'public'='comments') {
  if (!id.value) return
  const version = ++readVersion, viewer = viewerIdentity.value, reqId = id.value, requestedPage = commentPage.value
  const current = () => !disposed && reqId === id.value && requestedPage === commentPage.value && version === readVersion && viewer === viewerIdentity.value
  const preload = !force && requestedPage === 1 ? consumeArticlePayload(reqId) : null
  if (preload && (!accessToken.value || import.meta.env.SSR)) {
    publicPreview.value = true
    article.value = preload; loading.value = false; error.value = ''; heat.value = null
    void buildToc()
  }
  // SSR and hydration share the exact same body and pending-comments placeholder.
  if (import.meta.env.SSR || !routeMounted.value) return
  if (!accessToken.value) publicPreview.value = false
  const hasBody = article.value?.oId === reqId
  if (!hasBody) { article.value = null; loading.value = true }
  articleReading.value = true
  error.value = commentReadError.value = ''
  if(force) {
    if (reason === 'admin') adminNeedsRefresh.value = true
    else if (reason === 'owner') ownerRefreshError.value = ''
    else if (reason === 'realtime' || reason === 'public') realtimeReadError.value = ''
    else commentRefreshError.value = ''
  }

  // Start both GETs immediately on site navigation. Paging and independent retries
  // reuse the authorized body, but confirmed writes must re-check current detail.
  // A deep link may change the page during a forced permission check.
  // Inherit that in-flight read rather than dropping its eventual denial.
  const bodyKey = JSON.stringify([viewer, reqId])
  const opening = !hasBody && !force && requestedPage === 1 ? takeArticleRead?.(reqId, viewer) : undefined
  if (opening) navigationRead = opening.controller
  const body = !hasBody || publicPreview.value || force || adminNeedsRefresh.value || articleReads.has(bodyKey)
    ? readOnce(articleReads, bodyKey, force, () => opening?.body ?? v3ArticleBody(reqId, !!accessToken.value))
    : null
  const page = readOnce(commentReads, JSON.stringify([viewer, reqId, requestedPage]), force,
    () => opening?.comments ?? v3ArticleComments(reqId, requestedPage))
    .catch(e => {
      if (!current()) return
      if (denied(e)) { articleUnavailable(reqId, viewer); return }
      commentReadError.value = '评论读取失败：' + (e instanceof Error ? e.message : '请重试')
    })
  try {
    let heatRead: Promise<void> | undefined
    if (body) {
      try {
        const data = await body
        if (!current()) return
        // Preserve mounted comment editors while a same-reader revalidation runs.
        const previous = article.value
        publicPreview.value = false
        article.value = previous?.pagination?.paginationCurrentPageNum === requestedPage
          ? { ...data, articleComments: previous.articleComments, pagination: previous.pagination }
          : data
        adminNeedsRefresh.value = false
        loading.value = false
        void buildToc()
        heatRead = refreshHeat()
        connectHeat()
      } catch (e) {
        if (!current()) return
        if (denied(e)) { articleUnavailable(reqId, viewer); return }
        if (publicPreview.value) {
          realtimeReadError.value = '暂时无法更新登录后的文章，正在显示公开正文。'
          return
        }
        if (!hasBody) {
          error.value = e instanceof Error ? e.message : '帖子加载失败'
          disconnectHeat()
          return
        }
        if (reason === 'owner') ownerRefreshError.value = '置顶已确认，文章状态重新读取失败，请重试读取。'
        else if (reason === 'public') realtimeReadError.value = '网络暂不可用，正在显示已加载的公开内容。'
        else if (reason === 'realtime') realtimeReadError.value = '登录状态更新后，文章读取失败，请刷新重试。'
        else if (reason === 'comments') commentRefreshError.value = '操作已确认，评论重新读取失败：' + (e instanceof Error ? e.message : '请重试')
      }
    }
    const result = await page
    if (result && current() && article.value) article.value = { ...article.value, ...result }
    if (reason === 'realtime') await heatRead
  } finally {
    if (current()) { loading.value = false; articleReading.value = false }
  }
}

// The long reader can display the public HTML while the anchored version loads.
let anchorSequence = 0
let anchorRequest: AbortController | undefined
async function loadAnchors() {
  const run = ++anchorSequence, target = id.value, viewer = viewerIdentity.value
  anchorRequest?.abort()
  paragraphReadError.value = ''
  if (publicPreview.value || !routeMounted.value || !article.value?.articleParagraphsPending || article.value.oId !== target) return
  firstParagraphPage.value = undefined
  anchorRequest = new AbortController()
  const current = () => !disposed && run === anchorSequence && target === id.value && viewer === viewerIdentity.value
    && article.value?.oId === target && article.value.articleParagraphsPending
  try {
    const { html, firstPage } = await v3ArticleAnchors(target, anchorRequest.signal)
    if (current() && article.value) {
      firstParagraphPage.value = firstPage
      article.value = { ...article.value, articleContent: html, articleParagraphsPending: false }
    }
  } catch (e) {
    if (!current()) return
    if (denied(e)) { articleUnavailable(target, viewer); return }
    paragraphReadError.value = '段评位置加载失败'
  }
}
watch([routeMounted, id, viewerIdentity, publicPreview, () => article.value?.articleParagraphsPending,
  () => article.value?.articleContent, () => article.value?.interactionReadStarted], () => void loadAnchors())

const layout = useLayoutStore()
if (!import.meta.env.SSR) {
  watch(isLong, (v) => (layout.immersive = v), { immediate: true })
}
onUnmounted(() => {
  disposed = true; clearArticleReads()
  commentWrites.cancelConfirmation(commandOrigin)
  disconnectHeat()
  layout.immersive = false
})

watch(
  () => id.value,
  () => {
    clearArticleReads()
    disconnectHeat()
    article.value = null
    loading.value = true
    commentPage.value = 1
    locatedComment.value=null
    ownerRefreshError.value='';ownerDeletedId.value='';realtimeReadError.value=''
    commentWrites.cancelConfirmation(commandOrigin)
  },
  { immediate: true },
)

watch(accessToken, (token, previousToken) => {
  if (import.meta.env.SSR) return
  stopArticle?.()
  clearArticleRefresh()
  stopArticle = null
  subscriptionKey = ''
  if (token && previousToken && article.value?.oId === id.value) {
    void load(true, 'realtime')
  } else {
    connectHeat()
  }
}, { flush: 'post' })

watch([viewerIdentity, () => account.value?.oId], (_, [, previousOwner]) => {
  const keepPreview = publicPreview.value && article.value?.oId === id.value && !!accessToken.value
    && !previousOwner && getAuthContextVersion() === startupContext
  ownerRefreshError.value='';ownerDeletedId.value='';realtimeReadError.value=''
  clearArticleReads(keepPreview)
  if (!keepPreview) {
    article.value = null; loading.value = true
  }
  commentPage.value = 1
  disconnectHeat()
}, { flush: 'sync' })

watch(
  [id, viewerIdentity, commentPage, routeMounted],
  async ([target, viewer, page, mounted]) => {
    if (!mounted) { void load(); return }
    if (!auth.initialized && !account.value) {
      await auth.restore()
      if (disposed || target !== id.value || page !== commentPage.value || viewer !== viewerIdentity.value) return
    }
    void load()
  },
  { immediate: true },
)

function onParagraphReply(paragraphId: string, commentId: string, comment?: ArticleComment) {
  paragraphIdForReply.value = paragraphId
  replyId.value = commentId
  replyComment.value = comment || (commentId ? comments.value.find((c) => c.oId === commentId) || null : null)
}

function cancelReply(){replyId.value='';replyComment.value=null}
function clearReplyTarget() {
  replyId.value = ''
  replyComment.value = null
  paragraphIdForReply.value = ''
}

watch(()=>commentWrites.revision,()=>{
  const command=commentWrites.completed
  if(!command||command.articleId!==id.value||!accessToken.value)return
  editingId.value=''
  if(command.operation==='create'&&(command.input.parentId||'')===replyId.value&&(command.input.paragraphId||'')===paragraphIdForReply.value)cancelReply()
  void load(true)
  const receipt = commentWrites.receipt
  if (command.operation === 'create' && command.input.parentId && !command.input.paragraphId && receipt?.id) {
    const target = id.value, viewer = viewerIdentity.value
    const hash = `#comment${receipt.id}`
    const showLocationError = () => {
      if (id.value === target && viewerIdentity.value === viewer && route.hash !== hash) {
        commentRefreshError.value = '回复已发送，暂时无法跳转到该回复。'
      }
    }
    void router.replace({ query: { ...route.query, comment: receipt.id }, hash }).then(failure => {
      if (failure) showLocationError()
    }, showLocationError)
  }
  readerRef.value?.refreshParagraphComments()
},{flush:'sync'})

async function onRemoveComment(c: ArticleComment) {
  if(!isOwnComment(c)||!accessToken.value)return
  await commentWrites.remove(id.value,c.oId,commandOrigin)
}
function startEdit(c:ArticleComment){if(commentingEnabled.value&&isOwnComment(c)&&accessToken.value&&!commentWrites.pending&&!commentWrites.busy&&!commentWrites.confirming)editingId.value=c.oId}
function who(c: ArticleComment) {
  return c.commentAuthorNickname || c.commentAuthorName || '匿名'
}

function parentAuthor(reply: ArticleComment, root: ArticleComment, replies: ArticleComment[]) {
  const parent = root.oId === reply.commentOriginalCommentId
    ? root : replies.find(comment => comment.oId === reply.commentOriginalCommentId)
  return parent ? who(parent) : ''
}

function replyTarget(rootId: string) {
  const target = locatedComment.value
  return target?.thread?.rootId === rootId && target.page === article.value?.pagination?.paginationCurrentPageNum
    ? target : null
}

function startReply(c: ArticleComment) {
  if (!commentingEnabled.value) return
  paragraphIdForReply.value = ''
  replyId.value = c.oId
  replyComment.value = c
  if (isLong.value) {
    readerRef.value?.openComposer()
    void nextTick(() => composerRef.value?.reveal())
    return
  }
  openQuickReply()
}

function onContentClick(e: MouseEvent) {
  const img = (e.target as HTMLElement | null)?.closest('img')
  if (!img || img.classList.contains('emoji') || img.closest('a')) return
  zoomed.value = imagePreviewSource(img, 720, 520)
}

function itemProps(c: ArticleComment) {
  const own = isLoggedIn.value && isOwnComment(c)
  return {
    comment: c,
    loggedIn: isLoggedIn.value,
    commentingEnabled: commentingEnabled.value,
    canAcceptAnswer: isQnA.value,
    own,
    editing: editingId.value === c.oId,
    hideMedals: isLong.value,
  }
}

function itemHandlers(c: ArticleComment) {
  return {
    reply: () => startReply(c),
    edit: () => startEdit(c),
    remove: () => onRemoveComment(c),
    accepted: () => { if (isQnA.value && accessToken.value) void load(true) },
  }
}

</script>

<template>
  <ArticleCommentLocation v-if="!publicPreview" :article-id="id" :article="article" :comment-page="commentPage" @located="positionComment" @reset="locatedComment=null" />
  <ArticleSkeleton v-if="loading" />
  <article v-else-if="error" class="card load-error">
    <p class="err">{{ error }}</p>
    <p class="retry"><RouterLink v-if="ownerDeletedId" to="/">返回首页</RouterLink><button v-else type="button" class="btn" @click="load()">重新加载</button></p>
    <p v-if="!isLoggedIn" class="hint">
      <RouterLink :to="{ path: '/login', query: { redirect: loginRedirect } }">登录</RouterLink>
      后可查看需要权限的帖子。
    </p>
  </article>
  <template v-else-if="article">
    <span v-if="!accessToken" data-public-content="ready" hidden />
    <p v-if="realtimeReadError" role="alert">{{ realtimeReadError }} <button type="button" @click="load(true, accessToken ? 'realtime' : 'public')">重读文章</button></p>
    <p v-if="paragraphReadError" role="alert">{{ paragraphReadError }} <button type="button" @click="loadAnchors()">重读段评位置</button></p>
    <button v-if="routeMounted && !isLong && commentingEnabled && replyEntryPassed" :class="{ 'quick-reply-during-dialog': quickReplyOpen }" class="quick-reply-floating" type="button" :title="quickReplyHasDraft ? '继续编辑回复' : '写回复'" :aria-label="quickReplyHasDraft ? '继续编辑回复' : '写回复'" aria-haspopup="dialog" @click="openArticleReply"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 4h16v12H9l-5 4V4Z"/><path d="M8 8h8M8 12h5"/></svg></button>
    <DefineAdminActions>
      <ArticleAdminActions
        v-if="!publicPreview && routeMounted && isLoggedIn && account?.capabilities?.canAccessAdmin === true"
        :key="article.oId"
        :article="article"
        :refreshing="adminNeedsRefresh && articleReading"
        :refresh-failed="adminNeedsRefresh && !articleReading"
        @changed="adminChanged"
      />
    </DefineAdminActions>
    <DefineOwnerActions>
      <ArticleOwnerActions :article-id="article.oId" :author-id="article.articleAuthorId||''" :anonymous="Number(article.articleAnonymous)===1" :permanent="article.stick?.permanent||false" @changed="ownerChanged" @deleted="ownerDeleted" />
      <RevisionHistory kind="article" :target-id="article.oId" />
      <p v-if="ownerRefreshError" role="alert">{{ ownerRefreshError }} <button type="button" @click="load(true,'owner')">重读文章状态</button></p>
    </DefineOwnerActions>
    <DefineReward>
      <ArticleInteraction v-if="!publicPreview" kind="reward" :article-id="article.oId" :initial-price="Number(article.articleRewardPoint || 0)" :initial-state="article.interactions?.reward" :initial-html="article.articleRewardContent" :initial-read-started="article.interactionReadStarted" @content-click="onContentClick" />
    </DefineReward>
    <DefineComments>
      <p v-if="commentRefreshError" role="alert">{{ commentRefreshError }}<button class="fp-retry-icon" type="button" @click="load(true)" title="重读评论">重读评论</button></p>
      <p v-if="commentReadError && !commentRefreshError" role="alert">{{ commentReadError }} <button class="fp-retry-icon" type="button" @click="load()">重读评论</button></p>
      <p v-if="commentWrites.error" role="alert">{{ commentWrites.error }}</p>
      <p v-if="commentWrites.receipt?.articleId === article.oId && commentWrites.message" role="status">{{ commentWrites.message }}</p>
      <div class="comments-list" :aria-busy="articleReading">
        <CommentItem
          v-for="comment in comments"
          :key="comment.oId"
          v-bind="itemProps(comment)"
          class="cmt-root"
          v-on="itemHandlers(comment)"
        >
          <template #editor>
            <CommentComposer :writable="commentingEnabled" :article-id="article.oId" :edit-id="editingId" @cancel="editingId=''" @saved="editingId=''" />
          </template>
          <template v-if="comment.commentThreadReplyCount || replyTarget(comment.oId)?.thread?.replyPage" #default>
            <ArticleThreadReplies :key="viewerIdentity" :article-id="article.oId" :root="comment" :target="replyTarget(comment.oId)" v-slot="{ replies }">
              <CommentItem
                v-for="reply in replies"
                :key="reply.oId"
                v-bind="itemProps(reply)"
                reply
                :reply-to="parentAuthor(reply, comment, replies)"
                v-on="itemHandlers(reply)"
              >
                <template #editor>
                  <CommentComposer :writable="commentingEnabled" :article-id="article.oId" :edit-id="editingId" @cancel="editingId=''" @saved="editingId=''" />
                </template>
              </CommentItem>
            </ArticleThreadReplies>
          </template>
        </CommentItem>
      </div>

      <p v-if="!commentsReady && !commentReadError" role="status" class="empty-hint">正在加载回帖…</p>
      <p v-else-if="commentsReady && !comments.length && !commentReadError" class="empty-hint">暂无回帖，快来抢沙发吧～</p>
      <footer v-if="commentsReady && (commentPages > 1 || commentPage > 1)" class="pager">
        <button type="button" class="btn small" :disabled="articleReading || commentPage <= 1" @click="gotoCommentPage(commentPage - 1)">上一页</button>
        <span class="pager-info">{{ commentPage }} / {{ commentPages }}</span>
        <button v-if="commentPage > commentPages" type="button" class="btn small" :disabled="articleReading" @click="gotoCommentPage(1)">返回第一页</button>
        <button type="button" class="btn small" :disabled="articleReading || commentPage >= commentPages" @click="gotoCommentPage(commentPage + 1)">下一页</button>
      </footer>
    </DefineComments>
    <DefineComposer>
      <QuickReplyPanel :open="quickReplyOpen" :modal-only="!isLong" @close="quickReplyOpen=false">
      <div class="composer-inner" :class="{ 'composer-inner--modal': !isLong }">
        <p v-if="article.articleCommentable === false" class="hint-login">作者已关闭回帖。</p>
        <p v-else-if="!commentingEnabled" class="hint-login">评论状态暂不可用。</p>
        <template v-if="isLoggedIn">
          <blockquote v-if="replyComment" class="quick-reply-quote"><strong>回复 {{ who(replyComment) }}</strong><p>{{ replyComment.commentContentVisible === false ? '评论正文当前不可见' : stripHtml(replyComment.commentContent || '') }}</p></blockquote>
          <CommentComposer @saved="quickReplyOpen=false" :writable="commentingEnabled" ref="composerRef" :article-id="article.oId" :parent-id="replyId" :paragraph-id="paragraphIdForReply" :reply-label="replyAuthor" :instant-input="!isLong" @clear-reply="cancelReply" @draft-state="quickReplyHasDraft=$event" />
        </template>
        <p v-else-if="commentingEnabled" class="hint-login">
          <RouterLink :to="{ path: '/login', query: { redirect: loginRedirect } }" class="login-link">登录</RouterLink>
          后即可参与讨论。
        </p>
      </div>
      </QuickReplyPanel>
    </DefineComposer>
    <LongArticleReader
      v-if="isLong"
      ref="readerRef"
      :article="article"
      :preview="publicPreview"
      :first-paragraph-page="firstParagraphPage"
      :target-location="locatedComment"
      :column="column"
      :comment-total="commentTotal"
      :logged-in="!publicPreview && isLoggedIn"
      :can-edit="!publicPreview && canEdit"
      :statement="statementLabel"
      :action-msg="actionMsg"
      @content-click="onContentClick"
      @reply="clearReplyTarget"
      @paragraph-reply="onParagraphReply"
    >
      <template #admin-actions><ReuseAdminActions /></template>
      <template #owner-actions><ReuseOwnerActions /></template>
      <template #reward><ReuseReward /></template>
      <template #comments><ReuseComments /></template>
      <template #composer><ReuseComposer /></template>
    </LongArticleReader>
    <div v-else class="wrap" :class="{ 'has-toc': hasToc }">
      <aside v-if="toc.length" class="toc">
        <b>目录</b>
        <a
          v-for="item in toc"
          :key="item.id"
          :class="'lv' + item.level"
          href="#"
          @click.prevent="jumpToc(item.id)"
        >{{ item.text }}</a>
      </aside>
      <article class="card post">
        <div class="article-title-row">
          <span v-if="article.articlePerfect" class="icon-perfect" title="优选">🌟</span>
          <h1>{{ articleTitle(article) }}</h1>
        </div>

        <div v-if="typeBadge || article.stick?.active || column" class="badges">
          <span v-if="typeBadge" class="badge">{{ typeBadge }}</span>
          <span v-if="isQnA" class="badge offer">
            {{ article.offered === true ? '已采纳' : typeof article.articleQnAOfferPoint === 'number' && typeof article.offered === 'boolean' ? `悬赏 ${article.articleQnAOfferPoint} 积分` : '问答状态暂不可用' }}
          </span>
          <ArticlePinBadge :article="article" />
          <RouterLink v-if="column" :to="`/column/${column.column.oId}`" class="badge column-link">
            《{{ column.column.columnTitle }}》第 {{ column.chapterNo }} 章 / 共 {{ column.chapters.length }} 章
          </RouterLink>
        </div>

        <div class="meta">
          <RouterLink
            v-if="article.articleAnonymous !== 1 && article.articleAuthorId && article.articleAuthorName"
            :to="`/member/${article.articleAuthorName}`"
            class="meta-author"
          >
            <span
              class="avatar-small"
              :style="article.articleAuthorThumbnailURL48 ? avatarStyle(article.articleAuthorThumbnailURL48, 22) : undefined"
            />
            <b><VipNickname :user-id="article.articleAuthorId" :user-name="article.articleAuthorName" :text="article.articleAuthorNickname || article.articleAuthorName" /></b>
          </RouterLink>
          <span v-else class="meta-author">
            <span v-if="article.articleAnonymous === 1" class="avatar-small" aria-hidden="true" :style="avatarStyle(ANONYMOUS_AVATAR, 22)" />
            匿名用户
          </span>
          <span>•</span>
          <time>{{ formatDisplayTime(article.articleCreateTimeStr || article.timeAgo) }}</time>
          <span>•</span>
          <span>{{ article.articleViewCntDisplayFormat || article.articleViewCount }} 浏览</span>
          <span>•</span>
          <span>{{ commentTotal }} 评论</span>
          <span v-if="heat!==null">（本节点约 {{ heat }} 个连接）</span>
          <span v-if="heatError">{{ heatError }} <button type="button" @click="refreshHeat">重读热度</button></span>
          <ReuseAdminActions />
        </div>

        <div v-if="tagList.length" class="tags">
          <RouterLink v-for="t in tagList" :key="t" :to="`/tag/${encodeURIComponent(t)}`" class="tag-pill">
            # {{ t }}
          </RouterLink>
        </div>

        <div v-if="metals.length" class="article-metals">
          <span class="article-metals-label">作者勋章</span>
          <MedalList :items="metals" />
        </div>

        <p v-if="statementLabel" class="statement">创作声明：{{ statementLabel }}</p>

        <audio v-if="article.articleAudioURL" class="article-audio" :src="article.articleAudioURL" controls preload="none" />

        <div ref="bodyEl" class="body fp-article-prose" v-article-code="[displayArticleHtml, article.articleOriginalContent]" @click="onContentClick" v-community-links v-html="displayArticleHtml" />

        <ReuseReward />

        <nav v-if="column && (column.previous || column.next)" class="chapter-nav">
          <RouterLink v-if="column.previous" :to="column.previous.articlePermalink" class="chapter-link">
            ← 第 {{ column.previous.chapterNo }} 章 {{ articleTitle(column.previous) }}
          </RouterLink>
          <span v-else />
          <RouterLink v-if="column.next" :to="column.next.articlePermalink" class="chapter-link next">
            第 {{ column.next.chapterNo }} 章 {{ articleTitle(column.next) }} →
          </RouterLink>
        </nav>

        <!-- 文章底部互动操作栏 -->
        <div class="article-tail-bar">
          <div class="tail-main-row">
            <div v-if="!publicPreview" class="actions">
              <template v-if="isLoggedIn">
                <ArticleInteraction kind="vote" :article-id="article.oId" :initial-state="article.interactions?.vote" :initial-read-started="article.interactionReadStarted" />
                <ArticleInteraction kind="thanks" :article-id="article.oId" :initial-state="article.interactions?.thanks" :initial-read-started="article.interactionReadStarted" />
              </template>
              <ContentRelationButton kind="collection" :target="article.oId" :initial-following="article.interactions?.collection" :initial-read-started="article.interactionReadStarted" />
              <ContentRelationButton kind="subscription" :target="article.oId" :initial-following="article.interactions?.subscription" :initial-read-started="article.interactionReadStarted" />
              <template v-if="isLoggedIn">
                <ReuseOwnerActions />
                <RouterLink v-if="canEdit" class="btn small edit-btn" :to="`/post/${article.oId}`">编辑</RouterLink>
                <ReportDialog :data-id="article.oId" :data-type="0" />
              </template>
            </div>
            <span v-else class="pending-actions" aria-hidden="true"></span>
            <div class="share-row">
              <span class="share-label">分享</span>
              <button type="button" class="btn-text" @click="copyShare">{{ shareCopied ? '✅ 已复制' : '🔗 复制链接' }}</button>
              <a class="btn-text" :href="weiboShareUrl" target="_blank" rel="noopener noreferrer">微博</a>
              <a class="btn-text" :href="twitterShareUrl" target="_blank" rel="noopener noreferrer">Twitter</a>
            </div>
          </div>
          <p v-if="actionMsg" class="action-alert">{{ actionMsg }}</p>
        </div>

        <!-- 表情回应栏 -->
        <div class="reaction-wrap">
          <V3ReactionBar v-if="!publicPreview" kind="article" :target-id="article.oId" :initial-state="article.interactions?.reactions" :initial-read-started="article.interactionReadStarted" />
        </div>

        <!-- 作者信息卡片 (对齐现网 Rhythm .article__meta) -->
        <div v-if="article.articleAnonymous !== 1 && article.articleAuthorId && article.articleAuthorName" class="author-summary-card">
          <RouterLink :to="`/member/${article.articleAuthorName}`" class="summary-avatar-link">
            <span
              class="summary-avatar"
              :style="article.articleAuthorThumbnailURL48 ? avatarStyle(article.articleAuthorThumbnailURL48, 44) : undefined"
            />
          </RouterLink>
          <div class="summary-meta">
            <div class="summary-name-row">
              <RouterLink :to="`/member/${article.articleAuthorName}`" class="summary-name">
                <VipNickname :user-id="article.articleAuthorId" :user-name="article.articleAuthorName" :text="article.articleAuthorNickname || article.articleAuthorName" />
              </RouterLink>
              <span v-if="article.articleCity" class="summary-city">
                📍 {{ article.articleCity }}
              </span>
            </div>
            <div class="summary-counts">
              <span v-if="typeof article.articleGoodCnt === 'number'">获赞 {{ article.articleGoodCnt }}</span>
              <span v-if="typeof article.articleGoodCnt === 'number'">•</span>
              <span v-if="typeof article.articleCollectCnt === 'number'">被收藏 {{ article.articleCollectCnt }}</span>
              <span v-if="typeof article.articleCollectCnt === 'number'">•</span>
              <span>回帖 {{ commentTotal }}</span>
            </div>
          </div>
        </div>
      </article>

      <section id="articleCommentsPanel" class="card comments-card">
        <div class="module-header comments-header">
          <span><b>💬 全部回帖 ({{ commentTotal }})</b></span>
        </div>
        <div v-if="commentingEnabled" ref="quickReplyEntry" class="quick-reply-entry">
          <button type="button" class="quick-reply-field" aria-haspopup="dialog" @click="openArticleReply">
            {{ quickReplyHasDraft ? '回复草稿已保留' : isLoggedIn ? '写下你的回复…' : '登录后参与讨论' }}
          </button>
          <button type="button" class="quick-reply-action" aria-haspopup="dialog" @click="openArticleReply">
            {{ quickReplyHasDraft ? '继续编辑' : '写回复' }}
          </button>
        </div>
        <div v-else-if="publicPreview && article.articleCommentable" class="quick-reply-entry" aria-hidden="true">
          <span class="pending-reply"></span>
        </div>
        <p v-else class="quick-reply-unavailable">{{ article.articleCommentable === false ? '作者已关闭回帖。' : '评论状态暂不可用。' }}</p>
        <div v-if="nice.length" class="nice-comments-card">
          <div class="module-header"><b>✨ 优质回帖</b></div>
          <div class="comments-list">
            <CommentItem v-for="c in nice" :key="'n' + c.oId" class="cmt-root" :comment="c" readonly />
          </div>
        </div>
        <ReuseComments />
        <ReuseComposer v-if="quickReplyStarted" />
      </section>

      <section v-if="!publicPreview && (article.articleComments || commentReadError)" :key="id" ref="randomPanel" class="card">
        <template v-if="showRandom">
          <RandomArticles :size="10" :exclude-id="id" />
        </template>
      </section>
    </div>
    <ImageLightbox v-model="zoomed" compact />
  </template>
</template>

<style scoped lang="scss">
.wrap {
  display: flex;
  flex-direction: column;
  /* 短帖等回复时，页脚保持在首屏下方。 */
  min-height: calc(100svh - var(--fp-nav-h));
  align-content: start;
  gap: 16px;
  max-width: var(--fp-page-wide, 1200px);
  margin: 0 auto;
}
.toc {
  position: sticky;
  top: calc(var(--fp-nav-h) + 14px);
  z-index: 5;
  align-self: flex-start;
  max-height: calc(100vh - var(--fp-nav-h) - 40px);
  overflow-y: auto;
  background: var(--fp-card);
  box-shadow: var(--fp-card-shadow);
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-panel-radius, 10px);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.toc b {
  font-size: 13px;
  color: var(--fp-title);
  margin-bottom: 6px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--fp-border);
}
.toc a {
  color: var(--fp-muted);
  text-decoration: none;
  font-size: 13px;
  line-height: 1.5;
  padding: 5px 8px;
  border-radius: 6px;
  transition: color 0.15s ease, background-color 0.15s ease;
}
.toc a:hover {
  color: var(--fp-title);
  background: var(--fp-hover);
  text-decoration: none;
}
.toc a.lv2 {
  padding-left: 16px;
}
.toc a.lv3 {
  padding-left: 24px;
  font-size: 12px;
}

.card {
  background: var(--fp-card);
  box-shadow: var(--fp-card-shadow);
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-panel-radius, 10px);
  overflow: hidden;
}
.card.post {
  padding: clamp(16px, 2.4vw, 28px);
}

@media (max-width: 1099px) {
  .toc {
    position: static;
    align-self: stretch;
  }
}
@media (max-width: 768px) {
  .toc {
    display: none;
  }
  .card.post {
    padding: 16px;
  }
}

@media (min-width: 1100px) {
  .wrap:not(.has-toc) {
    max-width: 1060px;
  }
  .wrap.has-toc {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 20px;
    align-items: start;
  }
  .toc {
    grid-row: 1 / span 20;
  }
  .card.post {
    grid-column: 2;
  }
  .wrap > .card:not(.post),
  .wrap > form {
    grid-column: 2;
  }
}

.article-title-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 12px;
}
.icon-perfect {
  font-size: 24px;
  line-height: 1.3;
}
h1 {
  margin: 0;
  font-size: clamp(21px, 2vw, 27px);
  line-height: 1.35;
  color: var(--fp-title);
  font-weight: 600;
  letter-spacing: 0.01em;
  overflow-wrap: anywhere;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--fp-muted);
  font-size: 13px;
  margin-bottom: 12px;
}
.meta-author {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--fp-title);
  text-decoration: none;
  font-weight: 500;
}
a.meta-author:hover {
  text-decoration: underline;
}
.avatar-small {
  width: 22px;
  height: 22px;
  border-radius: var(--fp-avatar-radius);
  background-size: cover;
  background-position: center;
  background-color: var(--fp-border);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.tag-pill {
  display: inline-block;
  padding: 2px 10px;
  background: var(--fp-bg);
  border: 1px solid var(--fp-border);
  border-radius: 12px;
  font-size: 12px;
  color: var(--fp-muted);
  text-decoration: none;
  transition: all 0.15s ease;
}
.tag-pill:hover {
  background: rgba(229, 146, 48, 0.1);
  border-color: var(--fp-accent);
  color: var(--fp-accent);
}

.article-metals {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}
.article-metals-label {
  color: var(--fp-muted);
  font-size: 12px;
}

.body {
  margin-top: 20px;
  margin-bottom: 24px;
  line-height: 1.85;
  font-size: 15px;
  color: var(--fp-text);
  word-break: break-word;
}
.body :deep(h1),
.body :deep(h2),
.body :deep(h3) {
  margin: 1.5em 0 0.8em;
  color: var(--fp-title);
  scroll-margin-top: calc(var(--fp-nav-h) + 16px);
  font-weight: 600;
}
.body :deep(h1) { font-size: 20px; border-bottom: 1px solid var(--fp-border); padding-bottom: 6px; }
.body :deep(h2) { font-size: 18px; }
.body :deep(h3) { font-size: 16px; }
.body :deep(p) {
  margin: 0 0 1.2em;
}
.body :deep(blockquote) {
  margin: 1.2em 0;
  padding: 10px 16px;
  border-left: 4px solid var(--fp-accent);
  background: var(--fp-bg);
  color: var(--fp-muted);
  border-radius: 0 4px 4px 0;
}
.body :deep(img) {
  max-width: min(100%, 720px);
  max-height: min(60dvh, 520px);
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 4px;
  cursor: zoom-in;
}
.body :deep(img.emoji) {
  width: 20px;
  height: 20px;
  margin: 0 1px;
  vertical-align: -4px;
  cursor: default;
}
.body :deep(a img) {
  cursor: pointer;
}
.reward-body :deep(img) {
  max-width: min(480px, 100%);
  max-height: 320px;
  width: auto;
  height: auto;
  object-fit: contain;
  vertical-align: middle;
}
.reward-body :deep(img[alt='图片表情']) {
  max-height: 120px;
  border-radius: 0;
}
.body :deep(pre) {
  overflow-x: auto;
  background: var(--fp-bg);
  padding: 14px;
  border-radius: 6px;
  border: 1px solid var(--fp-border);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13.5px;
  line-height: 1.6;
}
.body :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 1.2em 0;
  font-size: 14px;
}
.body :deep(th),
.body :deep(td) {
  border: 1px solid var(--fp-border);
  padding: 8px 12px;
  text-align: left;
}
.body :deep(th) {
  background: var(--fp-bg);
  font-weight: 500;
}
.body :deep(a) {
  color: var(--fp-link);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.body :deep(a:hover) {
  text-decoration: underline;
}

.article-tail-bar {
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid var(--fp-border);
}
.tail-main-row {
  display: flex;
  min-height: 28px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}
.pending-actions, .pending-reply {
  border-radius: 8px;
  background: var(--fp-bg);
}
.pending-actions { width: min(320px, 100%); height: 28px; }
.pending-reply { flex: 1; height: 44px; }
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.actions .btn.small {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  border: 1px solid var(--fp-border);
  background: var(--fp-card);
  color: var(--fp-muted);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}
.actions .btn.small:hover {
  background: var(--fp-hover);
  color: var(--fp-title);
}
.actions a.edit-btn {
  text-decoration: none;
  &::before {
    content: '✏️';
    font-size: 11px;
  }
}
.actions .history-btn::before {
  content: '🕘';
  font-size: 11px;
  opacity: 0.8;
}
.actions :deep(.report-trigger) {
  height: 28px;
  padding: 0 10px;
}
.action-alert {
  font-size: 13px;
  color: var(--fp-accent);
  margin-top: 8px;
}

.reaction-wrap {
  margin-top: 12px;
  min-height: 28px;
}

.author-summary-card {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 24px;
  padding: 14px 18px;
  background: var(--fp-bg);
  border: 1px solid var(--fp-border);
  border-radius: 8px;
}
.summary-avatar-link {
  flex-shrink: 0;
}
.summary-avatar {
  display: block;
  width: 44px;
  height: 44px;
  border-radius: var(--fp-avatar-radius);
  background-size: cover;
  background-position: center;
  background-color: var(--fp-border);
}
.summary-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.summary-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.summary-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--fp-title);
  text-decoration: none;
}
.summary-name:hover {
  text-decoration: underline;
}
.summary-city {
  font-size: 12px;
  color: var(--fp-muted);
}
.summary-counts {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--fp-muted);
}

.module-header {
  padding: 12px 18px;
  border-bottom: 1px solid var(--fp-border);
  font-size: 14px;
  color: var(--fp-head);
  background: var(--fp-card);
}

.comments-list {
  padding: 0 18px;
}
.cmt-root {
  padding: 12px 0;
  border-bottom: 1px solid var(--fp-border);
}
.cmt-root:last-child {
  border-bottom: none;
}
.btn-text {
  background: none;
  border: none;
  padding: 0;
  font-size: 12px;
  color: var(--fp-muted);
  cursor: pointer;
  transition: color 0.15s ease;
}
.btn-text:hover {
  color: var(--fp-accent);
}
.btn-text.danger:hover {
  color: #cf222e;
}
.btn-text.accept {
  color: var(--fp-green);
  font-weight: 500;
}

.edit-box textarea {
  width: 100%;
  box-sizing: border-box;
  background: var(--fp-bg);
  border: 1px solid var(--fp-border);
  color: var(--fp-text);
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 13px;
  font-family: inherit;
  margin: 6px 0;
}
.edit-box-btns {
  display: flex;
  gap: 8px;
}

.empty-hint {
  padding: 32px 18px;
  text-align: center;
  color: var(--fp-muted);
  font-size: 14px;
}

.pager {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  border-top: 1px solid var(--fp-border);
}
.pager-info {
  font-size: 13px;
  color: var(--fp-muted);
}

.composer-inner {
  padding: 18px;
}
.composer-inner--modal {
  padding: 0;
}
.reply-quote-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  padding: 7px 10px;
  border-left: 3px solid var(--fp-accent);
  border-radius: 4px;
  background: var(--fp-hover);
  font-size: 12px;
}
.reply-quote-info {
  flex: 1;
  min-width: 0;
}
.reply-quote-label {
  color: var(--fp-accent);
  font-weight: 600;
}
.reply-quote-text {
  max-height: 40px;
  overflow: hidden;
  margin-top: 2px;
  color: var(--fp-muted);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.reply-quote-cancel {
  flex: none;
  border: 0;
  padding: 3px 5px;
  color: var(--fp-muted);
  background: transparent;
  cursor: pointer;
}
.reply-quote-cancel:hover {
  color: #e74c3c;
}
.card.load-error {
  max-width: 1060px;
  margin: 0 auto;
  padding: 40px 20px;
  text-align: center;
  color: var(--fp-muted);
}
.load-error .err {
  color: var(--fp-danger);
  font-size: 15px;
}
.load-error .retry {
  margin: 16px 0 10px;
}
.err-tip {
  color: #cf222e;
  font-size: 13px;
}
.hint-login {
  color: var(--fp-muted);
  font-size: 14px;
}
.login-link {
  color: var(--fp-accent);
  font-weight: 500;
  text-decoration: underline;
}
.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 4px 0 10px;
}
.badge {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--fp-bg);
  border: 1px solid var(--fp-border);
  color: var(--fp-muted);
}
.badge.offer {
  color: #d4380d;
  border-color: #ffbb96;
}
.column-link {
  color: var(--fp-accent);
}
.statement {
  margin: 12px auto;
  width: fit-content;
  padding: 4px 14px;
  font-size: 13px;
  color: var(--fp-muted);
  background: var(--fp-bg);
  border-radius: 4px;
}
.article-audio {
  display: block;
  width: 100%;
  margin: 12px 0;
}
.reward-box {
  margin: 0 0 24px;
  border: 1px dashed color-mix(in srgb, var(--fp-accent) 45%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--fp-accent) 5%, transparent);
  overflow: hidden;
}
.reward-box.unlocked {
  border-style: solid;
  border-color: color-mix(in srgb, var(--fp-primary) 40%, transparent);
  background: color-mix(in srgb, var(--fp-primary) 4%, transparent);
}
.reward-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px dashed var(--fp-border);
}
.reward-title {
  font-weight: 600;
  color: var(--fp-title);
}
.reward-meta {
  font-size: 12px;
  color: var(--fp-muted);
}
.reward-body {
  margin: 0;
  padding: 12px 16px;
}
.reward-locked {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 22px 16px;
  font-size: 14px;
  color: var(--fp-muted);
  text-align: center;
}
.reward-locked p {
  margin: 0;
}
.reward-locked b {
  color: var(--fp-accent);
}
.chapter-nav {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 24px 0 8px;
  padding-top: 12px;
  border-top: 1px dashed var(--fp-border);
}
.chapter-link {
  color: var(--fp-accent);
  font-size: 14px;
}
.chapter-link.next {
  text-align: right;
}
.share-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 10px;
  font-size: 13px;
}
.share-label {
  color: var(--fp-muted);
}
#articleCommentsPanel {
  scroll-margin-top: calc(var(--fp-nav-h) + 12px);
}
</style>

<style scoped>
.quick-reply-entry { display: flex; align-items: stretch; gap: 8px; margin: 0 18px; padding: 14px 0; border-bottom: 1px solid var(--fp-border); }
.quick-reply-field, .quick-reply-action { min-height: 44px; padding: 0 14px; border-radius: 8px; font: inherit; font-size: 14px; cursor: pointer; }
.quick-reply-field { flex: 1; min-width: 0; border: 1px solid var(--fp-border); background: var(--fp-bg); color: var(--fp-muted); text-align: start; }
.quick-reply-field:hover { border-color: var(--fp-accent); color: var(--fp-text); }
.quick-reply-action { flex: none; border: 1px solid color-mix(in srgb, var(--fp-primary) 30%, var(--fp-border)); background: color-mix(in srgb, var(--fp-primary) 14%, var(--fp-card)); color: var(--fp-text); font-weight: 600; }
.quick-reply-action:hover { border-color: var(--fp-primary); background: color-mix(in srgb, var(--fp-primary) 22%, var(--fp-card)); }
.quick-reply-unavailable { margin: 12px 18px; color: var(--fp-muted); font-size: 13px; }
.quick-reply-floating { position: fixed; right: 24px; bottom: 88px; z-index: 100; display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid var(--fp-border); border-radius: 12px; background: var(--fp-card); color: var(--fp-text); box-shadow: 0 3px 12px rgb(0 0 0 / 8%); cursor: pointer; }
.quick-reply-during-dialog { opacity: 0; pointer-events: none; }
.quick-reply-quote { margin: 0 0 12px; padding: 10px 12px; border-left: 3px solid var(--fp-border); background: color-mix(in srgb, var(--fp-muted) 6%, transparent); font-size: 13px; color: var(--fp-muted); }
.quick-reply-quote p { margin: 5px 0 0; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
</style>
