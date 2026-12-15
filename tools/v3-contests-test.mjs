import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createPinia, defineStore } from 'pinia'
import { ref } from 'vue'
import { contestAdminRedirect } from '../server/contest-admin.ts'

const redirect = contestAdminRedirect('https://fishpi.cn')
function destination(url, method = 'GET') {
  let result
  redirect({ url, method, headers: { host: 'new.fishpi.cn' } }, {
    writeHead(status, headers) {
      assert.equal(status, 302)
      assert.equal(headers['Referrer-Policy'], 'no-referrer')
      result = headers.Location
    },
    end() {},
  }, () => { result = 'next' })
  return result
}
const adminPage = 'https://fishpi.cn/admin/vote'
assert.equal(destination('/admin/vote?id=123&section=entries&redirect=//invalid.test&token=private'), adminPage + '?id=123&section=entries')
assert.equal(destination('/admin/vote?id=123&section=audit&p=2', 'HEAD'), adminPage + '?id=123&section=audit&p=2')
assert.equal(destination('/admin/vote/?new=1'), adminPage + '?new=1')
assert.equal(destination('/admin/vote?id=123&id=456&section=entries&new=1'), adminPage)
assert.equal(destination('/admin/vote/other'), 'next')
assert.equal(destination('/admin/vote', 'POST'), 'next')
console.log('PASS 管理地址跳转只保留评选参数，不转发凭据或提交')

// 使用真实 API 解码器、命令和 Pinia store，仅隔离登录身份、传输与 SSR 开关。
const fixture = globalThis.contestFixture = {
  ssr: false, context: 1, calls: [],
  auth: defineStore('contest-auth', () => ({ account: ref({ oId: '1' }), accessToken: ref('a') }))(createPinia()),
}
const mock = 'data:text/javascript,' + encodeURIComponent(`
  const state = globalThis.contestFixture
  export const getAuthContextVersion = () => state.context
  export const getAccessToken = () => state.auth.accessToken
  export const useAuthStore = () => state.auth
  export class ApiError extends Error {
    constructor(message, status, code) { super(message); this.status = status; this.code = code }
  }
  export function request(path, init) {
    state.calls.push({path,init})
    return state.dispatch()
  }
`)
registerHooks({
  resolve(specifier, context, next) {
    if (/\/(v3-contests|v3Contests|v3-content|v3-profile)\.ts$/.test(context.parentURL ?? '')) {
      if (['./http', '@/api/http', '@/stores/auth'].includes(specifier)) return { url: mock, shortCircuit: true }
      if (specifier === './v3-content' || specifier.startsWith('@/api/')) {
        const name = specifier.split('/').at(-1)
        return { url: new URL('../src/api/' + name + '.ts', import.meta.url).href, shortCircuit: true }
      }
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    const source = next(url, context)
    if (/\/(v3-contests|v3Contests)\.ts$/.test(url)) {
      return { ...source, source: String(source.source).replaceAll('import.meta.env.SSR', 'globalThis.contestFixture.ssr') }
    }
    return source
  },
})
const { ApiError } = await import(mock)
const { fetchContest, fetchContests, canonicalContestImage } = await import('../src/api/v3-contests.ts')
const { useV3ContestsStore } = await import('../src/stores/v3Contests.ts')
const store = useV3ContestsStore(createPinia())
const last = () => fixture.calls.at(-1)
const body = () => JSON.parse(last().init.body)
const ok = data => { fixture.dispatch = async () => ({ code: 0, data }) }
const fail = (status, code) => { fixture.dispatch = async () => { throw new ApiError(code, status, code) } }
const invalid = { code: 'invalid_response' }
const contest = {
  id: '123', title: '勋章评选', description: '说明', format: 'MIXED', phase: 'VOTING', groupSize: 2, maxChoices: 1,
  accountDays: 3, activeDays: 1, minReviews: 2, submitUntil: 200, voteFrom: 300, voteUntil: 400,
  extended: false, extensionDays: 0, award: '', winners: 1, createdAt: 100,
}
const pagination = { p: 2, size: 20, total: 21, pageCount: 2 }
ok({ list: [{ ...contest, author: 'private' }], pagination })
assert.deepEqual(await fetchContests(2, 'VOTING'), { list: [contest], pagination })
assert.equal(last().path, '/api/v3/contests?p=2&phase=VOTING')
assert.equal(last().init.cache, 'no-store')
await assert.rejects(fetchContests(1), invalid)
await assert.rejects(fetchContests(2, 'PUBLISHED'), invalid)
ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
assert.deepEqual((await fetchContests()).list, [])
const calls = fixture.calls.length
await assert.rejects(fetchContests(0), { status: 422 })
await assert.rejects(fetchContests(1, 'SUBMIT&p=2'), { status: 422 })
await assert.rejects(fetchContest('../me'), { status: 422 })
assert.equal(fixture.calls.length, calls)
console.log('PASS 评选分页、阶段与活动编号校验')

const imageUrl = 'https://file.fishpi.cn/f/2026/12/14/1.webp'
const vanity = imageUrl.replace('/f/', '/author-1/files/')
assert.equal(canonicalContestImage(vanity), imageUrl)
for (const s of ['http://file.fishpi.cn/f/2026/12/14/1.webp', imageUrl + '?a', imageUrl + '#a', imageUrl + '/..',
  imageUrl.replace('.webp', '.svg'), imageUrl.replace('file.', 'cdn.'), imageUrl.replace('/f/', '/../../')]) {
  assert.throws(() => canonicalContestImage(s), { status: 422 })
}
const work = { title: '一', content: '原文', imageUrl }
const second = { ...work, title: '二' }
const ballot = {
  version: 3, status: 'VOTED', reason: '', appeal: '', appealResolved: false, choices: [1],
  items: [{ ...work, imageUrl: vanity, id: 'private', authorName: 'private', supports: 10 }, second],
}
const entry = { ...work, id: '9', version: 2, status: 'REJECTED', reason: '缺少说明' }
const detail = { contest, eligible: true, myEntry: entry, ballot, results: null }
const preview = { ...detail, contest: { ...contest, phase: 'SUBMIT' }, eligible: false, ballot: null }
ok(preview)
assert.equal((await fetchContest('123')).showcase, undefined)
ok({ ...preview, showcase: [] })
assert.deepEqual((await fetchContest('123')).showcase, [])
ok({ ...preview, showcase: ballot.items })
assert.deepEqual((await fetchContest('123')).showcase, [work, second])
for (const showcase of [null, {}, [null], [{ ...work, imageUrl: 'https://invalid.example/a' }], Array(201).fill(work)]) {
  ok({ ...preview, showcase })
  await assert.rejects(fetchContest('123'), invalid)
}
ok({ ...detail, showcase: [work] })
assert.equal((await fetchContest('123')).showcase, undefined)
console.log('PASS 投稿期匿名展示、数量与图片校验、旧服务端兼容及开票隔离')
ok(detail)
assert.deepEqual(await fetchContest('123'), { ...detail, ballot: { ...ballot, items: [work, second] } })
await assert.rejects(fetchContest('124'), invalid)
const read = new AbortController()
const stale = fetchContest('123', read.signal)
read.abort()
await assert.rejects(stale, { code: 'aborted' })
for (const status of ['DRAWN', 'ABSTAIN']) {
  ok({ ...detail, ballot: { ...ballot, status, choices: [] } })
  assert.deepEqual((await fetchContest('123')).ballot.choices, [])
}
ok({ ...detail, ballot: { ...ballot, status: 'VOID', reason: '复核', appeal: '我的申诉' } })
const voided = await fetchContest('123')
assert.equal(voided.ballot.appeal, '我的申诉')
assert.ok(!('items' in voided.ballot || 'choices' in voided.ballot))
for (const changes of [{ choices: [2] }, { choices: [] }, { choices: [0, 0] }, { items: [work] },
  { items: [work, { ...second, imageUrl: vanity + '?signed' }] }]) {
  ok({ ...detail, ballot: { ...ballot, ...changes } })
  await assert.rejects(fetchContest('123'), invalid)
}
const results = { validBallots: 0, ranked: false, items: [{ ...work, authorName: '发布者', supports: 0, reviews: 0, rank: 0, winner: false }] }
ok({ ...detail, results })
await assert.rejects(fetchContest('123'), invalid)
ok({ ...detail, contest: { ...contest, phase: 'PUBLISHED' }, results })
const published = await fetchContest('123')
assert.deepEqual(published.results, results)
assert.ok(!('items' in published.ballot || 'choices' in published.ballot))
console.log('PASS 盲选顺序、图片标准路径、作废与揭榜字段隔离')

const id = contest.id
ok({ id, ballot: { status: 'VOID' } })
await store.run(id, { kind: 'draw' })
assert.deepEqual(body(), {})
assert.equal(last().path, '/api/v3/contests/123/draw')
assert.deepEqual(store.completed, { id, kind: 'draw' })
assert.equal(Object.isFrozen(store.completed), true)
const previous = store.completed
await store.run(id, { kind: 'draw' })
assert.notEqual(store.completed, previous)
await store.run(id, { kind: 'entry', input: { ...entry, imageUrl: vanity, version: 0 } })
assert.deepEqual(body(), { ...work, version: 0 })
await store.run(id, { kind: 'appeal', reason: '申请复核' })
assert.deepEqual(body(), { reason: '申请复核' })
await store.run(id, { kind: 'ballot', version: 3, choices: [] })
assert.deepEqual(body(), { version: 3, choices: [] })
assert.equal(new Set(fixture.calls.filter(c => c.init.method === 'POST').map(c => c.init.headers['Idempotency-Key'])).size, 5)
await assert.rejects(store.run(id, { kind: 'ballot', version: 3, choices: [1, 1] }), { status: 422 })
await assert.rejects(store.run(id, { kind: 'entry', input: { ...work, version: 0, content: 'a'.repeat(12001) } }), { status: 422 })
assert.equal(store.pending, null)
console.log('PASS 只提交允许字段，弃权显式传空数组，每次成功发独立的重读通知')

const vote = { kind: 'ballot', version: 3, choices: [1] }
fail(409, 'contest_version_changed')
await assert.rejects(store.run(id, vote), { code: 'contest_version_changed' })
assert.equal(store.pending, null)
fail(409, 'operation_outcome_unknown')
await assert.rejects(store.run(id, vote), { code: 'operation_outcome_unknown' })
assert.equal(store.pending.id, id)
ok({ id })
await store.retry()
ok({ id: '456' })
await assert.rejects(store.run(id, vote), invalid)
const first = last()
assert.equal(first.path, '/api/v3/contests/123/ballot')
assert.ok(first.init.headers['Idempotency-Key'])
vote.choices[0] = 0
fixture.auth.accessToken = 'rotated'
assert.deepEqual(store.pending.command.choices, [1])
assert.throws(() => store.pending.command.choices.pop())
await assert.rejects(store.run(id, vote), { status: 409 })
fail(403, 'forbidden')
await assert.rejects(store.retry(), { status: 403 })
assert.deepEqual(last(), first)
ok({ id })
await store.retry()
assert.deepEqual(last(), first)
assert.equal(store.pending, null)
assert.deepEqual(store.completed, { id, kind: 'ballot' })
console.log('PASS 版本冲突与未知回执分开处理，普通令牌轮换、恢复失败后仍用原键和原选择')

const waiting = Promise.withResolvers()
fixture.dispatch = () => waiting.promise
const old = store.run(id, { kind: 'entry', input: entry })
assert.equal(store.busy, true)
await assert.rejects(store.retry(), { status: 409 })
fixture.context++
fixture.auth.account = { oId: '2' }
assert.equal(store.pending, null)
assert.equal(store.completed, null)
const another = Promise.withResolvers()
fixture.dispatch = () => another.promise
const next = store.run('456', { kind: 'draw' })
waiting.resolve({ code: 0, data: { id } })
await assert.rejects(old, { code: 'stale_session' })
assert.equal(store.pending.id, '456')
assert.equal(store.busy, true)
another.reject(new ApiError('回执断流', 0, 'offline'))
await assert.rejects(next, { code: 'offline' })
assert.equal(store.pending.id, '456')
fixture.auth.accessToken = null
assert.equal(store.pending, null)
const before = fixture.calls.length
await assert.rejects(store.run(id, { kind: 'draw' }), { status: 401 })
await assert.rejects(fetchContest(id), { status: 401 })
fixture.auth.accessToken = 'new'
fixture.ssr = true
await assert.rejects(store.run(id, { kind: 'draw' }), { status: 401 })
await assert.rejects(fetchContests(), { status: 401 })
assert.equal(fixture.calls.length, before)
console.log('PASS 旧身份迟到回执不能覆盖新操作，未登录与 SSR 不发送评选请求')
