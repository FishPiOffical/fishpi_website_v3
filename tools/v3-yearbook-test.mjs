import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createRenderer, h, reactive } from 'vue'
import { story, keywords, rules, scheduleTime } from '../src/components/yearbook/story.ts'

// 保留真实适配器与组合函数，只替换当前身份和网络。
const fake = (globalThis.yearbookFixture = {
  auth: reactive({ accessToken: 'fixture', account: { oId: '1' } }),
  context: 1,
  calls: [],
})
const transport =
  'data:text/javascript,' +
  encodeURIComponent(`
  export class ApiError extends Error {}
  export const getAuthContextVersion = () => globalThis.yearbookFixture.context
  export const useAuthStore = () => globalThis.yearbookFixture.auth
  export const profileOperationKey = () => crypto.randomUUID()
  export const request = (path, init) => new Promise((resolve, reject) => {
    globalThis.yearbookFixture.calls.push({path,init,resolve,reject})
  })
`)
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/components/yearbook/invitation')
      return { url: new URL('../src/components/yearbook/invitation.ts', import.meta.url).href, shortCircuit: true }
    if (context.parentURL?.endsWith('/yearbook/useYearbook.ts') && specifier === '@/api/v3-yearbook')
      return { url: new URL('../src/api/v3-yearbook.ts', import.meta.url).href, shortCircuit: true }
    if (
      ['@/stores/auth', '@/api/http', '@/api/v3-profile', './http'].includes(specifier) &&
      /\/(useYearbook|v3-yearbook)\.ts$/.test(context.parentURL ?? '')
    )
      return { url: transport, shortCircuit: true }
    return next(specifier, context)
  },
})
const { decodeYearbook } = await import('../src/api/v3-yearbook.ts')
const { useYearbook } = await import('../src/components/yearbook/useYearbook.ts')
const bookingAt = Date.parse('2026-12-13T00:00+08:00'),
  opensAt = Date.parse('2026-12-31T10:00+08:00'),
  endAt = Date.parse('2027-01-01T00:00+08:00')
function envelope(state, serverTime, extra = {}) {
  return { code: 0, data: { year: 2026, bookingAt, opensAt, endAt, serverTime, state, ...extra } }
}
const empty = {
  activeDays: 0,
  longestStreak: 0,
  checkins: 0,
  articles: 0,
  comments: 0,
  breezemoons: 0,
  reads: 0,
  reactions: 0,
  packetsSent: 0,
  petTrips: 0,
  parkingTrips: 0,
  partnerTrades: 0,
  cultivationDays: 0,
  repliesReceived: 0,
}
const full = {
  ...empty,
  activeDays: 250,
  longestStreak: 45,
  checkins: 90,
  chatDays: 120,
  messages: 1000,
  chatHour: 0,
  articles: 4,
  comments: 20,
  packetsSent: 5,
  petTrips: 4,
}
const ready = (report, serverTime = endAt, asOf = endAt) => envelope('ready', serverTime, { report, asOf })
const withHighlights = {
  ...full,
  chatPhrases: [
    { text: '下班了吗？', count: 35 },
    { text: '早上好~', count: 3 },
    { text: '周末快乐', count: 3 },
  ],
  chatEmoji: { text: '😂', count: 2345 },
  chatLateAt: Date.parse('2026-02-03T03:17:00+08:00'),
}
const decoded = decodeYearbook(ready(withHighlights))
assert.deepEqual(decoded.report, withHighlights)
assert.equal(scheduleTime(decoded.report.chatLateAt), '2月3日 03:17')
assert.equal(story(decoded).length, story(decodeYearbook(ready(full))).length)
assert.deepEqual(keywords(decoded.report, endAt), keywords(full, endAt))
assert.deepEqual(decodeYearbook(ready(full)).report, full)
for (const text of [':huaji:', '👨‍👩‍👧‍👦', '👍🏽', '🇨🇳', '1️⃣']) {
  const report = { ...full, chatEmoji: { text, count: 1 } }
  assert.deepEqual(decodeYearbook(ready(report)).report, report)
}
for (const fields of [
  { chatLateAt: Date.parse('2026-01-01T06:00+08:00') },
  { chatLateAt: endAt },
  { chatLateAt: Date.parse('2025-12-31T23:00+08:00') },
  { chatPhrases: [] },
  { chatPhrases: [{ text: '只有一条', count: 1 }] },
  {
    chatPhrases: [
      { text: '第一条', count: 2 },
      { text: '第二条', count: 3 },
    ],
  },
  {
    chatPhrases: [
      { text: '第一条', count: 2 },
      { text: '第一条', count: 2 },
    ],
  },
  {
    chatPhrases: [
      { text: '第一条', count: 999 },
      { text: '第二条', count: 2 },
    ],
  },
  { chatPhrases: [...withHighlights.chatPhrases, { text: '第四名', count: 2 }] },
  ...['字'.repeat(41), '@他人', '<b>标题</b>', '句子\n下一句', '[站点](https://example.com)', '123456'].map(
    (text) => ({ chatPhrases: [{ text, count: 3 }] }),
  ),
  { chatEmoji: { text: '😂😂', count: 2 } },
  { chatEmoji: { text: ':../../url:', count: 4 } },
  { chatEmoji: { text: '😂', count: 0 } },
])
  assert.throws(() => decodeYearbook(ready({ ...full, ...fields })))
assert.throws(() => decodeYearbook(ready({ ...empty, chatEmoji: withHighlights.chatEmoji })))
console.log('PASS 聊天口头禅、复读前三、组合表情、北京时间及旧版兼容')
assert.equal(decodeYearbook(envelope('upcoming', bookingAt - 1)).state, 'upcoming')
assert.equal(decodeYearbook(envelope('available', bookingAt)).state, 'available')
assert.equal(decodeYearbook(envelope('reserved', opensAt - 1)).state, 'reserved')
assert.equal(decodeYearbook(envelope('queued', opensAt)).state, 'queued')
assert.equal(scheduleTime(opensAt), '12月31日 10:00')
assert.equal(decodeYearbook(ready(full, opensAt, opensAt - 1)).asOf, opensAt - 1)
for (const invalid of [
  envelope('reserved', opensAt - 1, { report: full }),
  envelope('available', bookingAt - 1),
  ready(full, opensAt - 1, opensAt - 1),
  ready(full, endAt + 2, endAt + 1),
  ready({ ...full, chatHour: 24 }),
  ready({ ...empty, activeDays: 366 }),
  ready({ ...full, messages: undefined }),
  ready({ ...full, checkins: -1 }),
  ready({ ...full, reads: undefined }),
  ready({ ...full, comments: 1.5 }),
])
  assert.throws(() => decodeYearbook(invalid))
assert.equal(story(decodeYearbook(ready(full))).length, 8)
assert.deepEqual(
  story(decodeYearbook(ready(empty))).map((p) => p.scene),
  ['welcome', 'portrait'],
)
assert.equal(keywords(empty, endAt)[0].term, '留白')
assert.equal(keywords({ ...full, joinedAt: endAt - 1 }, endAt)[0].term, '初见')
for (const [key, , thresholds, terms] of rules)
  thresholds.forEach((threshold, i) => {
    const metric = key === 'age' ? { joinedAt: endAt - threshold * 86400000 } : { [key]: threshold }
    assert.equal(keywords({ ...empty, ...metric }, endAt)[0].term, terms[i])
  })
const hits = keywords(full, endAt)
assert.ok(hits.length <= 5)
assert.equal(new Set(hits.map((hit) => hit.group)).size, hits.length)
console.log('PASS 年报状态与截止时间、缺失项、章节选择和 ' + rules.length * 4 + ' 个关键词档位')

const tick = () => new Promise((resolve) => setImmediate(resolve))
globalThis.document = new EventTarget()
const renderer = createRenderer({
  createElement: () => ({}),
  insert() {},
  remove() {},
  parentNode() {},
  nextSibling() {},
})
let model
const app = renderer.createApp({
  setup() {
    model = useYearbook()
    return () => h('div')
  },
})
app.mount({})
const calls = fake.calls
assert.equal(calls.length, 1)
assert.equal(calls[0].path, '/api/v3/me/yearbook/2026')
assert.equal(calls[0].init.cache, 'no-store')
calls[0].resolve(envelope('available', bookingAt))
await tick()
const first = model.load(true)
await model.load(true)
assert.equal(calls.length, 2)
assert.equal(calls[1].path, '/api/v3/me/yearbook/2026/reservation')
assert.equal(calls[1].init.method, 'PUT')
assert.equal(calls[1].init.body, undefined)
calls[1].reject(new Error('lost response'))
await first
await model.load(true)
assert.equal(calls.length, 2)
const verify = model.load()
assert.equal(calls[2].init.method, undefined)
calls[2].resolve(envelope('available', bookingAt))
await verify
const retry = model.load(true)
assert.equal(calls[1].init.headers['Idempotency-Key'], calls[3].init.headers['Idempotency-Key'])
calls[3].resolve({ code: 0, data: { year: 2026 } })
await tick()
calls[4].resolve(envelope('reserved', bookingAt))
await retry
await model.load(true)
assert.equal(calls.length, 5)
fake.auth.accessToken = 'rotated'
assert.equal(calls.length, 5)
assert.equal(model.status.value.state, 'reserved')
const refresh = model.load()
fake.context++
fake.auth.account = { oId: '2' }
assert.equal(model.status.value, undefined)
assert.ok(calls[5].init.signal.aborted)
calls[6].resolve(ready(empty))
await tick()
calls[5].resolve(ready(full))
await refresh
assert.equal(model.status.value.report.activeDays, 0)
fake.auth.accessToken = null
assert.equal(model.status.value, undefined)
app.unmount()
assert.equal(calls.length, 7)
console.log('PASS 无自动写入、双击、回执丢失后只读核对、原键重试、凭据轮换和换号隔离')

const { mayInvite, dismissInvitation, invitationKey, nextInvitationCheck } = await import(
  '../src/components/yearbook/invitation.ts'
)
const storage = new Map()
const session = new Map()
globalThis.window = {
  sessionStorage: {
    getItem: (key) => session.get(key) ?? null,
    setItem: (key, value) => session.set(key, value),
  },
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
}
const now = Date.now
try {
  Date.now = () => bookingAt
  assert.equal(nextInvitationCheck('101'), 0)
  Date.now = () => bookingAt + 59_999
  assert.equal(nextInvitationCheck('101'), bookingAt + 60_000)
  assert.equal(nextInvitationCheck('2'), 0)
  assert.equal(storage.size, 0)
  Date.now = () => bookingAt + 60_000
  assert.equal(nextInvitationCheck('101'), 0)
  delete window.sessionStorage
  assert.equal(nextInvitationCheck('101'), 0)
  Date.now = () => bookingAt + 86400000 - 1
  dismissInvitation('101', false)
  assert.equal(storage.get(invitationKey('101')), '2026-12-13')
  assert.equal(mayInvite('101'), false)
  assert.equal(mayInvite('2'), true)
  Date.now = () => bookingAt + 86400000
  assert.equal(mayInvite('101'), true)
  dismissInvitation('101', true)
  dismissInvitation('101', false)
  Date.now = () => bookingAt + 2 * 86400000
  assert.equal(mayInvite('101'), false)
  fake.auth.accessToken = 'fixture'
  const home = renderer.createApp({
    setup() {
      model = useYearbook('manual')
      return () => h('div')
    },
  })
  home.mount({})
  assert.equal(calls.length, 7)
  const check = model.load()
  calls[7].resolve(envelope('reserved', bookingAt))
  await check
  assert.equal(mayInvite('2'), false)
  assert.equal(storage.get(invitationKey('2')), 'off')
  home.unmount()
  Object.defineProperty(window, 'localStorage', {
    get() {
      throw Error('storage disabled')
    },
  })
  assert.equal(mayInvite('3'), true)
  dismissInvitation('3', true)
  assert.equal(mayInvite('3'), false)
} finally {
  Date.now = now
  delete globalThis.window
}
console.log('PASS 首页手动核对、预约后静默、按账号与北京时间隔离提醒、禁用存储时页面内生效')
