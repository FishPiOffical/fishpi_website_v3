import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'

const source = await fs.readFile('src/views/ArticleView.vue', 'utf8')
function section(first, last) {
  const start = source.indexOf(first), end = source.indexOf(last, start)
  assert.ok(start >= 0 && end > start, first)
  return source.slice(start, end)
}
const body = section('const articleReads =', 'const id = computed')
  + section('function articleUnavailable(', 'function connectHeat()')
  + section('function denied(', 'watch([routeMounted, id, viewerIdentity')
const code = ts.transpileModule(body.replaceAll('import.meta.env.SSR', 'env.ssr'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status }
}
const cell = value => ({ value })
const article = (id = '7') => ({ oId: id, articleContent: 'CURRENT_BODY' })
const comments = p => ({ articleComments: [], pagination: { paginationCurrentPageNum: p, paginationPageCount: 2 } })
const tick = () => new Promise(resolve => setImmediate(resolve))
function deferred() {
  let resolve, reject
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail })
  return { promise, resolve, reject }
}
function harness() {
  const refs = Object.fromEntries(['error', 'heat', 'ownerRefreshError', 'realtimeReadError', 'commentRefreshError',
    'commentReadError', 'paragraphReadError', 'toc', 'zoomed', 'editingId', 'replyId', 'replyComment',
    'paragraphIdForReply', 'publicPreview', 'firstParagraphPage'].map(k => [k, cell('')]))
  Object.assign(refs, {
    article: cell(null), loading: cell(true), commentPage: cell(1), viewerIdentity: cell('1:true:9'),
    id: cell('7'), accessToken: cell('A'), articleReading: cell(false), routeMounted: cell(true), adminNeedsRefresh: cell(false),
  })
  const env = {
    ssr: false, refs, bodies: [], pages: [], preload: null, disconnects: 0, tocs: 0, heats: 0, connects: 0,
    body: async () => article(), comments: async (_, p) => comments(p), anchors: async () => ({ html: 'ANCHORED' }),
  }
  const run = new Function('env', 'ApiError', `
    const {${Object.keys(refs).join(',')}}=env.refs
    let readVersion=0,disposed=false
    const takeArticleRead=(...args)=>env.take?.(...args)
    const consumeArticlePayload=()=>{const v=env.preload;env.preload=null;return v}
    const buildToc=async()=>env.tocs++,refreshHeat=async()=>env.heats++,connectHeat=()=>env.connects++,disconnectHeat=()=>env.disconnects++
    const v3ArticleBody=async(...args)=>{env.bodies.push(args);return env.body(...args)}
    const v3ArticleComments=async(...args)=>{env.pages.push(args);return env.comments(...args)}
    const v3ArticleAnchors=async(...args)=>env.anchors(...args)
    ${code}
    return {load, loadAnchors, articleUnavailable, dispose(){disposed=true;clearArticleReads()}}
  `)(env, ApiError)
  return Object.assign(env, run)
}

let h = harness()
const slow = deferred()
h.comments = () => slow.promise
const opening = h.load()
assert.deepEqual(h.bodies, [['7', true]])
assert.deepEqual(h.pages, [['7', 1]])
await tick()
assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
assert.equal(h.refs.article.value.articleComments, undefined)
assert.equal(h.refs.loading.value, false)
assert.equal(h.refs.articleReading.value, true)
assert.equal(h.connects, 1)
slow.resolve(comments(1))
await opening
assert.deepEqual(h.refs.article.value.articleComments, [])
assert.equal(h.refs.articleReading.value, false)
console.log('PASS article reads 1 body paints before pending comments, actual empty response is distinct')

h.refs.commentPage.value = 2
const page = deferred()
h.comments = () => page.promise
let pending = h.load()
assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
assert.equal(h.refs.articleReading.value, true)
page.resolve(comments(2))
await pending
assert.deepEqual(h.pages.at(-1), ['7', 2])
assert.equal(h.bodies.length, 1)
assert.equal(h.heats, 1)
assert.equal(h.refs.article.value.pagination.paginationCurrentPageNum, 2)
console.log('PASS article reads 2 paging reads only comments and keeps article and heat mounted')

for (const reason of ['comments', 'owner', 'admin', 'realtime']) for (const status of [401, 403, 404, 410]) for (const endpoint of ['body', 'comments']) {
  h = harness()
  h.refs.article.value = article()
  h.refs.zoomed.value = 'PRIVATE_IMAGE'
  h.refs.replyComment.value = { commentContent: 'PRIVATE_COMMENT' }
  h[endpoint] = async () => { throw new ApiError('denied', status) }
  await h.load(true, reason)
  assert.equal(h.refs.article.value, null)
  assert.equal(h.refs.zoomed.value, '')
  assert.equal(h.refs.replyComment.value, null)
  assert.match(h.refs.error.value, /无权阅读/)
  assert.equal(h.refs.loading.value, false)
  assert.equal(h.refs.articleReading.value, false)
}
console.log('PASS article reads 3 either resource can clear article, private reply and image on definitive denial')
for (const reason of ['comments', 'owner', 'realtime']) {
  h = harness()
  h.refs.article.value = article()
  h.body = async () => { throw new ApiError('unavailable', 503) }
  await h.load(true, reason)
  assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
  assert.ok(h.refs[reason === 'owner' ? 'ownerRefreshError' : reason === 'realtime' ? 'realtimeReadError' : 'commentRefreshError'].value)
  assert.equal(h.refs.error.value, '')
}
console.log('PASS article reads 4 transient refresh failures preserve mounted content with origin-specific GET retry state')

h = harness()
h.refs.article.value = { ...article(), articlePerfect: 0 }
h.body = async () => { throw new ApiError('unavailable', 503) }
await h.load(true, 'admin')
assert.equal(h.refs.adminNeedsRefresh.value, true)
assert.equal(h.refs.article.value.articlePerfect, 0)
assert.equal(h.refs.commentRefreshError.value, '')
assert.equal(h.refs.ownerRefreshError.value, '')
h.body = async () => ({ ...article(), articlePerfect: 1 })
await h.load(true, 'admin')
assert.equal(h.refs.adminNeedsRefresh.value, false)
assert.equal(h.refs.article.value.articlePerfect, 1)
assert.equal(h.bodies.length, 2)
console.log('PASS 管理回执后读取失败保留原文，单独重读当前状态再更新优选标记')

h = harness()
h.refs.commentPage.value = 2
h.comments = async () => { throw new ApiError('page503', 503) }
await h.load()
assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
assert.match(h.refs.commentReadError.value, /page503/)
assert.equal(h.refs.commentPage.value, 2)
h.comments = async (_, p) => comments(p)
await h.load()
assert.deepEqual(h.pages.at(-1), ['7', 2])
assert.equal(h.bodies.length, 1)
assert.equal(h.refs.commentReadError.value, '')
console.log('PASS article reads 5 failed comment page remains retryable without clearing or refetching the article')

h = harness()
h.preload = article()
h.refs.accessToken.value = null
h.refs.routeMounted.value = false
await h.load()
assert.equal(h.bodies.length + h.pages.length, 0)
assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
h.refs.routeMounted.value = true
await h.load()
assert.deepEqual(h.pages, [['7', 1]])
assert.equal(h.bodies.length, 0)
h = harness()
h.preload = article()
await h.load()
assert.deepEqual(h.bodies, [['7', true]])
console.log('PASS article reads 6 guest hydration reuses body and only loads comments, authenticated reader gets current representation')

for (const status of [200, 403, 503]) {
  h = harness()
  h.preload = { ...article(), articleContent: 'PUBLIC' }
  h.refs.accessToken.value = null
  h.refs.routeMounted.value = false
  await h.load()
  h.refs.routeMounted.value = true
  h.refs.accessToken.value = 'restored'
  const replacement = deferred()
  h.body = () => replacement.promise
  const upgrading = h.load()
  assert.deepEqual(h.bodies, [['7', true]])
  assert.equal(h.refs.loading.value, false)
  assert.equal(h.refs.article.value.articleContent, 'PUBLIC')
  assert.equal(h.refs.publicPreview.value, true)
  if (status === 200) replacement.resolve(article())
  else replacement.reject(new ApiError('read failed', status))
  await upgrading
  if (status === 403) assert.equal(h.refs.article.value, null)
  else assert.equal(h.refs.article.value.articleContent, status === 200 ? 'CURRENT_BODY' : 'PUBLIC')
  assert.equal(h.refs.publicPreview.value, status === 503)
  if (status === 503) {
    assert.ok(h.refs.realtimeReadError.value)
    assert.equal(h.refs.article.value.articleComments, undefined)
  }
}

h = harness()
h.ssr = true
await h.load()
assert.equal(h.refs.article.value, null)
assert.equal(h.refs.loading.value, true)
h.preload = article()
await h.load()
assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
assert.equal(h.bodies.length + h.pages.length, 0)
console.log('PASS article reads 7 SSR consumes supplied body or remains skeleton without another server read')

for (const change of [h => h.refs.id.value = '8', h => h.refs.viewerIdentity.value = '2:false:', h => h.refs.commentPage.value = 2, h => h.dispose()]) {
  h = harness()
  const late = deferred()
  h.body = () => late.promise
  pending = h.load()
  change(h)
  late.resolve(article())
  await pending
  assert.equal(h.refs.article.value, null)

  h = harness()
  const lateComments = deferred()
  h.comments = () => lateComments.promise
  pending = h.load()
  await tick()
  change(h)
  lateComments.resolve(comments(1))
  await pending
  assert.equal(h.refs.article.value.pagination, undefined)
}
console.log('PASS article reads 8 target, reader, page and unmount reject late body and comment completions')

h = harness()
const previous = deferred()
h.body = () => previous.promise
pending = h.load()
h.body = async () => ({ ...article(), articleContent: 'LATEST' })
await h.load(true, 'owner')
previous.resolve({ ...article(), articleContent: 'STALE' })
await pending
assert.equal(h.refs.article.value.articleContent, 'LATEST')
console.log('PASS article reads 9 superseded passive read cannot replace current owner state')

for (const name of ['readCache', 'writeCache', 'clearCache', 'cacheKey', 'if(hit)return']) assert.ok(!source.includes(name))
assert.ok(source.includes('disposed = true; clearArticleReads()'))
assert.ok(source.includes(':aria-busy="articleReading"'))
assert.ok(!source.includes('当前内容尚未更新'))
console.log('PASS article reads 10 no generic content cache and unmount discards pending reads')

h = harness()
h.refs.article.value = article()
h.refs.toc.value = ['private-heading']
h.refs.zoomed.value = 'private-image'
const ticket = deferred()
h.body = () => ticket.promise
pending = h.load(true, 'realtime')
h.articleUnavailable('7', '1:true:9')
assert.equal(h.refs.article.value, null)
assert.equal(h.refs.error.value, '文章不存在或当前已无权阅读')
assert.equal(h.refs.loading.value, false)
assert.equal(h.refs.articleReading.value, false)
assert.deepEqual(h.refs.toc.value, [])
assert.equal(h.refs.zoomed.value, '')
ticket.resolve(article())
await pending
assert.equal(h.refs.article.value, null)
assert.equal(h.disconnects, 1)
for (const [target, reader] of [['8', '1:true:9'], ['7', 'another-reader']]) {
  h = harness()
  h.refs.article.value = article()
  h.articleUnavailable(target, reader)
  assert.ok(h.refs.article.value)
  assert.equal(h.disconnects, 0)
}
h = harness()
h.refs.article.value = article()
h.dispose()
h.articleUnavailable('7', '1:true:9')
assert.ok(h.refs.article.value)
assert.equal(h.disconnects, 0)
assert.ok(source.includes('},()=>articleUnavailable(target,reader))'))
console.log('PASS article reads 11 definitive realtime loss clears body/toc/zoom and rejects late refills, stale callbacks do nothing')

h = harness()
h.refs.routeMounted.value = false
await h.load()
assert.equal(h.bodies.length + h.pages.length, 0)
h.refs.routeMounted.value = true
const firstRead = deferred()
h.body = () => firstRead.promise
const first = h.load(), samePage = h.load()
assert.equal(h.bodies.length, 1)
assert.equal(h.pages.length, 1)
firstRead.resolve(article())
await Promise.all([first, samePage])
assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
assert.equal(h.refs.articleReading.value, false)
console.log('PASS article reads 12 concurrent passive loads share in-flight requests for the exact reader and page')

h = harness()
const blocked = deferred()
h.body = () => blocked.promise
h.comments = async () => { throw new ApiError('not allowed', 403) }
pending = h.load()
await tick()
assert.equal(h.refs.article.value, null)
assert.match(h.refs.error.value, /无权阅读/)
blocked.resolve(article())
await pending
assert.equal(h.refs.article.value, null)
console.log('PASS article reads 13 permission loss before body resolves prevents late restoration')

h = harness()
h.refs.article.value = { ...article(), articleParagraphsPending: true }
h.anchors = async () => { throw new ApiError('offline', 503) }
await h.loadAnchors()
assert.equal(h.refs.article.value.articleContent, 'CURRENT_BODY')
assert.ok(h.refs.paragraphReadError.value)
h.anchors = async () => ({ html: 'ANCHORED', firstPage: { articleId: '7' } })
await h.loadAnchors()
assert.equal(h.refs.firstParagraphPage.value.articleId, '7')
assert.equal(h.refs.article.value.articleContent, 'ANCHORED')
assert.equal(h.refs.paragraphReadError.value, '')
h.refs.article.value = { ...article(), articleParagraphsPending: true }
h.anchors = async () => { throw new ApiError('gone', 404) }
await h.loadAnchors()
assert.equal(h.refs.article.value, null)
console.log('PASS article reads 14 long paragraph anchors retry separately, denial removes body')


h = harness()
h.refs.article.value = article()
const recheck = deferred()
h.body = () => recheck.promise
const afterWrite = h.load(true, 'comments')
h.refs.commentPage.value = 2
const afterLocate = h.load()
assert.equal(h.bodies.length, 1)
assert.deepEqual(h.pages, [['7', 1], ['7', 2]])
recheck.reject(new ApiError('forbidden', 403))
await Promise.all([afterWrite, afterLocate])
assert.equal(h.refs.article.value, null)
assert.match(h.refs.error.value, /无权阅读/)
console.log('PASS article reads 15 page selection during a post-write recheck cannot discard an in-flight denial')

{
  const client = harness()
  const controller = new AbortController()
  const delayed = deferred()
  let taken = 0
  client.take = (id, viewer) => {
    assert.equal(id, '7')
    assert.equal(viewer, '1:true:9')
    taken++
    return { controller, body: Promise.resolve(article()), comments: delayed.promise }
  }
  const open = client.load()
  await tick()
  assert.equal(client.refs.article.value.articleContent, 'CURRENT_BODY')
  assert.equal(client.refs.loading.value, false)
  assert.equal(client.bodies.length + client.pages.length, 0)
  delayed.resolve(comments(1))
  await open
  await client.load(true, 'owner')
  assert.equal(taken, 1)
  assert.equal(client.bodies.length, 1)
  assert.equal(client.pages.length, 1)
  client.dispose()
  assert.equal(controller.signal.aborted, true)
  console.log('PASS article reads 16 navigation handoff displays body immediately, waits locally for comments and never substitutes a confirmed-write recheck')
}
