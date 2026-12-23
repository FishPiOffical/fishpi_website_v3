import { ApiError, request } from './http'
import { thankPrices } from '@/utils/thankPoints'
import type { ArticleComment, ArticleDetail, ArticleFeedKind, ArticleSummary, DomainItem, TagItem } from './fishpi'

type Row = Record<string, unknown>
interface Page { list: Row[]; pagination: { p: number; size: number; total: number; pageCount: number } }
const invalid = () => new ApiError('内容接口响应格式不正确', 502, 'invalid_response')
function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid()
  return value as Row
}
function text(value: unknown): string { if (typeof value !== 'string') throw invalid(); return value }
function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw invalid()
  return value
}
function bool(value: unknown): boolean { if (typeof value !== 'boolean') throw invalid(); return value }
function id(value: unknown): string { const result = text(value); if (!/^\d{1,32}$/.test(result)) throw invalid(); return result }
function pathId(value: string): string {
  if (!/^\d{1,32}$/.test(value)) throw new ApiError('内容 ID 格式不正确', 422, 'invalid_request')
  return encodeURIComponent(value)
}
function params(p: number, size: number) {
  if (!Number.isSafeInteger(p) || p < 1 || !Number.isSafeInteger(size) || size < 1 || size > 50) {
    throw new ApiError('分页参数不合法（每页最多50条）', 422, 'invalid_request')
  }
  return `p=${p}&size=${size}`
}
async function get(path: string, credentials?: RequestCredentials, signal?: AbortSignal, speculative = false): Promise<unknown> {
  const envelope = row(await request(path, {
    cache: 'no-store', ...(credentials ? { credentials } : {}), ...(signal ? { signal } : {}),
    ...(speculative ? { __backgroundReport: true, priority: 'low' as const } : {}),
  }))
  if (envelope.code !== 0) throw new ApiError(typeof envelope.msg === 'string' ? envelope.msg : '内容加载失败', 400, String(envelope.code))
  return envelope.data
}
export function decodeV3ContentPage(value: unknown): Page {
  const data = row(value), pagination = row(data.pagination)
  if (!Array.isArray(data.list)) throw invalid()
  const result = { p: number(pagination.p), size: number(pagination.size), total: number(pagination.total), pageCount: number(pagination.pageCount) }
  if (result.p < 1 || result.size < 1 || result.size > 50 || data.list.length > result.size || result.pageCount !== Math.ceil(result.total / result.size)) throw invalid()
  return { list: data.list.map(row), pagination: result }
}
function date(value: unknown): string {
  const millis = number(value), converted = new Date(millis)
  if (!Number.isFinite(converted.getTime())) throw invalid()
  return converted.toISOString()
}
function stick(value: unknown): NonNullable<ArticleSummary['stick']> {
  const data = row(value), active = bool(data.active), permanent = bool(data.permanent)
  const expiresAt = data.expiresAt === null ? null : number(data.expiresAt)
  if (permanent ? !active || expiresAt !== null : expiresAt === null) throw invalid()
  return { active, permanent, expiresAt }
}
export function adaptV3Article(value: unknown): ArticleSummary {
  const data = row(value), author = row(data.author), anonymous = bool(data.anonymous)
  return {
    articleAnonymous: anonymous ? 1 : 0,
    ...(data.perfect === undefined ? {} : { articlePerfect: bool(data.perfect) ? 1 : 0 }),
    stick: data.stick === undefined ? undefined : stick(data.stick),
    oId: id(data.id), articleTitle: text(data.title), articleType: number(data.type),
    articleTags: text(data.tags), articlePreviewContent: text(data.preview),
    articleViewCount: number(data.viewCount), articleCommentCount: number(data.commentCount),
    articleCreateTimeStr: date(data.createdAt),
    // Anonymous identity is never recovered from any optional legacy aliases.
    articleAuthorId: anonymous ? '' : text(author.id),
    articleAuthorName: anonymous ? '匿名用户' : text(author.userName),
    articleAuthorNickname: anonymous ? '匿名用户' : text(author.userNickname),
    articleAuthorThumbnailURL48: anonymous ? '' : text(author.userAvatarURL),
    articleAuthorThumbnailURL20: anonymous ? '' : text(author.userAvatarURL),
  }
}
export function adaptV3Comment(value: unknown, interactionReadStarted?: number): ArticleComment {
  const data = row(value), author = row(data.author), visible = bool(data.contentVisible), anonymous = bool(data.anonymous)
  const commentId = id(data.id)
  const snapshot = data.interactions == null ? null : row(data.interactions)
  let interactions: ArticleComment['interactions']
  let totals: Pick<ArticleComment, 'commentGoodCnt' | 'commentThankCnt'> = {}
  if (snapshot && visible) {
    const vote = row(snapshot.vote), thanks = row(snapshot.thanks), reactions = row(snapshot.reactions)
    const upCount = number(vote.upCount), downCount = number(vote.downCount), thankCount = number(thanks.thankCount)
    if (vote.id !== commentId || thanks.id !== commentId || reactions.targetId !== commentId ||
        reactions.targetType !== 'comment' || reactions.groupType !== 'emoji' ||
        (vote.vote !== undefined && vote.vote !== null && vote.vote !== 'up' && vote.vote !== 'down') ||
        !Array.isArray(reactions.summary) || reactions.summary.length > 256) throw invalid()
    const selected = text(reactions.currentUserReaction)
    const seen = new Set<string>()
    const summary = reactions.summary.map(entry => {
      const item = row(entry)
      const value = text(item.value), emoji = text(item.emoji), count = number(item.count)
      if (!value || value.length > 32 || !emoji || emoji.length > 128 || !count || seen.has(value) ||
          item.selected !== (value === selected)) throw invalid()
      seen.add(value)
      return { value, emoji, count, selected: value === selected, users: [] }
    })
    if (selected && !seen.has(selected)) throw invalid()
    interactions = {
      vote: vote.vote === undefined ? null : { kind: 'vote', id: commentId, vote: vote.vote, upCount, downCount },
      thanks: thanks.thanked === undefined ? null : {
        kind: 'thanks', id: commentId, thanked: bool(thanks.thanked), canThank: bool(thanks.canThank),
        thankCount, ...thankPrices('comments', thanks, invalid),
      },
      reactions: { targetId: commentId, targetType: 'comment', currentUserReaction: selected, summary },
    }
    totals = { commentGoodCnt: upCount, commentThankCnt: thankCount }
  } else if (data.interactions !== undefined) {
    interactions = null
  }
  return {
    ...totals,
    ...(interactions !== undefined ? { interactions, interactionReadStarted } : {}),
    commentContentVisible: visible,
    oId: id(data.id), commentOriginalCommentId: text(data.parentId),
    commentContent: visible ? text(data.contentHtml) : '', commentCreateTimeStr: date(data.createdAt),
    commentAuthorId: anonymous ? '' : text(author.id),
    commentAuthorName: anonymous ? '匿名用户' : text(author.userName),
    commentAuthorNickname: anonymous ? '匿名用户' : text(author.userNickname),
    commentAuthorThumbnailURL: anonymous ? '' : text(author.userAvatarURL),
  }
}
export function adaptV3Domain(value: unknown): DomainItem {
  const data = row(value)
  return { uri: id(data.id), domainURI: text(data.uri), domainTitle: text(data.title), domainDescription: text(data.description), domainIconPath: text(data.iconURL) }
}
export function adaptV3Tag(value: unknown): TagItem {
  const data = row(value)
  return { tagURI: id(data.id), tagTitle: text(data.title), tagIconPath: text(data.iconURL), tagDescription: text(data.description), tagReferenceCount: number(data.articleCount) }
}
async function articleList(path: string) { return decodeV3ContentPage(await get(path)).list.map(adaptV3Article) }
export async function v3RecentArticles(page = 1, size = 40): Promise<ArticleSummary[]> {
  return articleList(`/api/v3/articles?${params(page, size)}&sort=latest&type=recent`)
}
export async function v3Search(query: string, page = 1, size = 40): Promise<ArticleSummary[]> {
  const q = query.trim()
  if (!q) return []
  return articleList(`/api/v3/search?${params(page, size)}&q=${encodeURIComponent(q)}&sort=latest&type=all`)
}
async function directory(kind: 'tags' | 'domains', credentials?: RequestCredentials): Promise<Row[]> {
  const list: Row[] = []
  for (let p = 1; ; p++) {
    // Fail explicitly rather than return a misleading truncated directory.
    if (p > 1000) throw new ApiError('目录过大，请稍后再试', 503, 'directory_unavailable')
    const page = decodeV3ContentPage(await get(`/api/v3/${kind}?${params(p, 50)}`, credentials))
    list.push(...page.list)
    if (p >= page.pagination.pageCount) return list
  }
}
// Published system-announcement tag ID. Keep old permalinks working without a directory read.
const ANNOUNCEMENT_TAG_ID = '1630398858319'
const ALIAS_TTL = 300_000
const ALIAS_BATCH_PAGES = { tags: 8, domains: 4 }
const aliasCache = new Map<string, { id: string; expires: number }>()
const aliasFlights = new Map<string, Promise<string>>()
// 标签目录按引用次数排序。一次只查一批，浏览器重试时接着查，避免每个旧链接都扫完整个目录。
const tagSearches = new Map<string, { next: number; titles: Set<string>; expires: number }>()

function saveAlias(key: string, target: string) {
  aliasCache.delete(key)
  if (aliasCache.size >= 256) aliasCache.delete(aliasCache.keys().next().value!)
  aliasCache.set(key, { id: target, expires: Date.now() + ALIAS_TTL })
}

// 链接参数已经由路由解码。只有标签名称和服务端路径相互印证时才复用这条映射。
function canonicalTagIds(rows: Row[]) {
  const names = new Map<string, Set<string>>()
  for (const { title, uri, id: tagId } of rows) {
    if (typeof title !== 'string' || !title || typeof uri !== 'string' || !uri) continue
    if (uri !== title) {
      try { if (uri !== encodeURIComponent(title).toLowerCase()) continue }
      catch { continue } // 无法编码的标签不应影响同页其他链接。
    }
    const targets = names.get(title) ?? new Set<string>()
    targets.add(id(tagId))
    names.set(title, targets)
  }
  for (const item of rows) {
    if (typeof item.uri === 'string') names.get(item.uri)?.add(id(item.id))
  }
  for (const [name, targets] of names) {
    if (targets.size === 1) saveAlias(JSON.stringify(['tags', name]), [...targets][0]!)
  }
  return names
}

async function findDirectoryId(kind: 'tags' | 'domains', value: string) {
  const previous = kind === 'tags' ? tagSearches.get(value) : undefined
  const resume = previous && previous.expires > Date.now() ? previous : undefined
  const titleMatches = new Set(resume?.titles)
  const start = resume?.next ?? 1
  const end = start + ALIAS_BATCH_PAGES[kind]
  for (let p = start; p < end; p++) {
    const page = decodeV3ContentPage(await get(`/api/v3/${kind}?${params(p, 50)}`, 'omit'))
    if (page.pagination.p !== p || page.pagination.size !== 50) throw invalid()
    const verified = kind === 'tags' ? canonicalTagIds(page.list).get(value) : undefined
    const uriMatches = page.list.filter(item => item.uri === value)
    if (uriMatches.length === 1) return pathId(id(uriMatches[0]!.id))
    if (uriMatches.length > 1) throw new ApiError('目录别名不唯一，请从目录重新进入', 409)
    if (verified?.size === 1) return [...verified][0]!
    if (verified) throw new ApiError('目录名称不唯一，请从目录重新进入', 409)
    for (const item of page.list) if (item.title === value) titleMatches.add(pathId(id(item.id)))
    if (p >= page.pagination.pageCount) {
      if (kind === 'tags') tagSearches.delete(value)
      if (titleMatches.size === 1) return [...titleMatches][0]!
      if (titleMatches.size > 1) throw new ApiError('目录名称不唯一，请从目录重新进入', 409)
      throw new ApiError('目录不存在', 404, 'not_found')
    }
  }
  if (kind === 'tags' && typeof window !== 'undefined') {
    tagSearches.delete(value)
    if (tagSearches.size >= 32) tagSearches.delete(tagSearches.keys().next().value!)
    tagSearches.set(value, { next: end, titles: titleMatches, expires: Date.now() + ALIAS_TTL })
    throw new ApiError('还未找到这个标签，请重试以继续查找。', 422, 'directory_alias_unresolved')
  }
  throw new ApiError('无法快速解析旧目录链接，请从标签或领域目录重新进入', 422, 'directory_alias_unresolved')
}

async function resolveDirectoryId(kind: 'tags' | 'domains', value: string) {
  if (/^\d{1,32}$/.test(value)) return pathId(value)
  if (kind === 'tags' && value === 'announcement') return ANNOUNCEMENT_TAG_ID
  const key = JSON.stringify([kind, value])
  const cached = aliasCache.get(key)
  if (cached && cached.expires > Date.now()) return cached.id
  let flight = aliasFlights.get(key)
  if (!flight) {
    flight = findDirectoryId(kind, value).then(id => {
      if (kind === 'tags') tagSearches.delete(value)
      saveAlias(key, id)
      return id
    }).finally(() => aliasFlights.delete(key))
    aliasFlights.set(key, flight)
  }
  return flight
}
export async function resolveV3TagId(value: string): Promise<string> { return resolveDirectoryId('tags', value) }
function articleFeedPath(kind: ArticleFeedKind, page: number, size: number, extra: string): string | null | Promise<string> {
  const paging = params(page, size)
  if (kind === 'search') {
    const q = extra.trim()
    if (q.length > 100 || /[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(q)) throw new ApiError('搜索关键词不合法（最多100个字符）', 422)
    return q ? `/api/v3/search?${paging}&q=${encodeURIComponent(q)}&sort=latest&type=all` : null
  }
  if (kind === 'domain' || kind === 'tag') {
    const plural = kind === 'domain' ? 'domains' : 'tags'
    return resolveDirectoryId(plural, extra).then(resolved => `/api/v3/${plural}/${resolved}/articles?${paging}&sort=latest&type=all`)
  }
  const sort = kind === 'hot' ? 'month-comments' : kind === 'good' ? 'hot' : kind === 'reply' ? 'active' : 'latest'
  const type = kind === 'long' || kind === 'qna' || kind === 'perfect' ? kind : 'recent'
  if (!['recent', 'hot', 'long', 'good', 'reply', 'qna', 'perfect'].includes(kind)) {
    throw new ApiError('文章分类不合法', 422, 'invalid_request')
  }
  return `/api/v3/articles?${paging}&sort=${sort}&type=${type}`
}
export async function v3ArticleFeed(kind: ArticleFeedKind, page = 1, size = 40, extra = ''): Promise<ArticleSummary[]> {
  const target = articleFeedPath(kind, page, size, extra)
  const path = typeof target === 'string' ? target : await target
  return path ? articleList(path) : []
}
export type V3ArticleFeedPage = { list: ArticleSummary[]; p: number; size: number; total: number; pageCount: number }
export async function v3ArticleFeedPage(kind: ArticleFeedKind, page = 1, size = 20, extra = '', credentials?: RequestCredentials, prefetch?: AbortSignal): Promise<V3ArticleFeedPage> {
  if (page > 42949672) throw new ApiError('页码不合法', 422)
  const target = articleFeedPath(kind, page, size, extra)
  const path = typeof target === 'string' ? target : await target
  if (!path) throw new ApiError('请输入搜索关键词', 422)
  const data = decodeV3ContentPage(await get(path, credentials, prefetch, !!prefetch))
  if (data.pagination.p !== page || data.pagination.size !== size) throw invalid()
  const list = data.list.map(adaptV3Article)
  if (new Set(list.map(item => item.oId)).size !== list.length) throw invalid()
  return { ...data.pagination, list }
}
export async function v3Domains(): Promise<DomainItem[]> { return (await directory('domains')).map(adaptV3Domain) }
export async function v3Tags(page = 1, size = 50, credentials?: RequestCredentials): Promise<{ tags: TagItem[]; total: number }> {
  const data = decodeV3ContentPage(await get(`/api/v3/tags?${params(page, size)}`, credentials))
  const tags = data.list.map(adaptV3Tag)
  if (credentials === 'omit' && page === 1) canonicalTagIds(data.list)
  return { tags, total: data.pagination.total }
}
async function articleInteractions(detail: Row, articleId: string): Promise<ArticleDetail['interactions']> {
  if (detail.interactions === undefined) return
  const snapshot = row(detail.interactions)
  const result: NonNullable<ArticleDetail['interactions']> = {
    reward: { kind: 'reward', id: articleId, rewarded: bool(detail.rewarded), rewardPoint: number(detail.rewardPoint) },
  }
  if (snapshot.vote !== undefined) {
    const vote = row(snapshot.vote)
    if (vote.id !== articleId || (vote.vote !== null && vote.vote !== 'up' && vote.vote !== 'down')) throw invalid()
    result.vote = { kind: 'vote', id: articleId, vote: vote.vote, upCount: number(vote.upCount), downCount: number(vote.downCount) }
  }
  if (snapshot.thanks !== undefined) {
    const thanks = row(snapshot.thanks)
    if (thanks.id !== articleId) throw invalid()
    result.thanks = { kind: 'thanks', id: articleId, thanked: bool(thanks.thanked),
      thankCount: number(thanks.thankCount), ...thankPrices('articles', thanks, invalid) }
  }
  if (snapshot.reactions !== undefined) result.reactions = (await import('./v3-reactions')).decodeReactionSnapshot(snapshot.reactions, 'article', articleId)
  for (const kind of ['collection', 'subscription'] as const) {
    if (snapshot[kind] === undefined) continue
    const relation = row(snapshot[kind])
    if (relation.targetId !== articleId) throw invalid()
    result[kind] = bool(relation.following)
  }
  return result
}

function decodeCommentList(rows: Row[], articleId: string, started: number, seen = new Set<string>()) {
  return rows.map(item => {
    if (item.articleId !== articleId) throw invalid()
    const result = adaptV3Comment(item, started)
    if (seen.has(result.oId)) throw invalid()
    seen.add(result.oId)
    return result
  })
}

export async function readV3CommentReplies(articleId: string, rootId: string, page: number, signal?: AbortSignal) {
  const started = performance.now()
  const data = row(await get(`/api/v3/articles/${pathId(articleId)}/comments?${params(page, 20)}&view=replies&rootId=${pathId(rootId)}`, undefined, signal))
  const { list, pagination } = decodeV3ContentPage(data)
  if (data.rootId !== rootId || pagination.p !== page || pagination.size !== 20) throw invalid()
  return { replies: decodeCommentList(list, articleId, started, new Set([rootId])), pagination }
}

function articleCommentsPath(articleId: string, page: number, threaded: boolean) {
  const path = pathId(articleId), paging = params(page, 20)
  if (page > 42949672) throw new ApiError('页码不合法', 422)
  return `/api/v3/articles/${path}/comments?${paging}&sort=oldest${threaded ? '&view=threads' : ''}`
}

export async function v3ArticleComments(articleId: string, page = 1, threaded = true, signal?: AbortSignal) {
  const interactionReadStarted = performance.now()
  const comments = decodeV3ContentPage(await get(articleCommentsPath(articleId, page, threaded), undefined, signal))
  if (comments.pagination.p !== page || comments.pagination.size !== 20) throw invalid()
  const seen = new Set<string>()
  const commentList = decodeCommentList(comments.list, articleId, interactionReadStarted, seen)
  if (threaded) {
    for (const [index, item] of comments.list.entries()) {
      const replyCount = number(item.replyCount)
      if (!Array.isArray(item.replies) || item.replies.length !== Math.min(replyCount, 3)) throw invalid()
      const comment = commentList[index]!
      comment.commentThreadReplyCount = replyCount
      comment.commentThreadReplies = decodeCommentList(item.replies.map(row), articleId, interactionReadStarted, seen)
    }
  }
  return {
    articleComments: commentList,
    pagination: { paginationCurrentPageNum: comments.pagination.p, paginationPageCount: comments.pagination.pageCount },
  }
}

async function readArticleBody(articleId: string, includeInteractions: boolean, publicOnly: boolean, signal?: AbortSignal): Promise<ArticleDetail> {
  const interactionReadStarted = performance.now()
  const detail = row(await get(`/api/v3/articles/${pathId(articleId)}${includeInteractions ? '?includeInteractions=true' : ''}`, publicOnly ? 'omit' : undefined, signal))
  if (detail.id !== articleId) throw invalid()
  const format = text(detail.contentFormat)
  if (format !== 'markdown' && format !== 'thought') throw invalid()
  const rewarded = bool(detail.rewarded)
  const commentable = detail.commentable == null ? null : bool(detail.commentable)
  const statement = detail.statement == null ? null : number(detail.statement)
  if (statement !== null && statement > 3) throw invalid()
  const type = number(detail.type)
  let question: Pick<ArticleDetail, 'articleQnAOfferPoint' | 'offered'> = {}
  // An older server may omit the additive field; never invent a zero offer or unresolved state.
  if (detail.qna !== undefined) {
    if (type === 5) {
      const qna = row(detail.qna)
      question = { articleQnAOfferPoint: number(qna.offerPoint), offered: bool(qna.accepted) }
    } else if (detail.qna !== null) throw invalid()
  }
  // An anonymous projection must never carry an unlocked reward or viewer state.
  if (publicOnly && rewarded) throw invalid()
  return {
    ...adaptV3Article(detail), articleAnonymous: bool(detail.anonymous) ? 1 : 0,
    articleContent: text(detail.contentHtml), articleOriginalContent: text(detail.content),
    ...(type === 6 ? { articleParagraphsPending: true } : {}),
    articleCommentable: commentable, articleStatement: statement,
    articleRewardPoint: number(detail.rewardPoint), rewarded,
    articleRewardContent: rewarded ? text(detail.rewardContentHtml) : '',
    ...question,
    ...(includeInteractions ? { interactions: await articleInteractions(detail, articleId), interactionReadStarted } : {}),
  }
}

// Only this single anonymous GET belongs on the SSR critical path.
export function v3PublicArticleBody(articleId: string) {
  return readArticleBody(articleId, false, true)
}

export function v3ArticleBody(articleId: string, includeInteractions = false, signal?: AbortSignal) {
  return readArticleBody(articleId, includeInteractions, false, signal)
}

export async function v3ArticleAnchors(articleId: string, signal?: AbortSignal) {
  return (await import('./v3-comments')).v3ParagraphContent(articleId, signal)
}

// The combined API remains available for callers that require a complete page.
export async function v3Article(articleId: string, page = 1, includeInteractions = false, threaded = false): Promise<ArticleDetail> {
  articleCommentsPath(articleId, page, threaded) // Validate both arguments before dispatching either GET.
  const [body, comments] = await Promise.all([
    v3ArticleBody(articleId, includeInteractions),
    v3ArticleComments(articleId, page, threaded),
  ])
  if (body.articleParagraphsPending) {
    body.articleContent = (await v3ArticleAnchors(articleId)).html
    delete body.articleParagraphsPending
  }
  return { ...body, ...comments }
}
