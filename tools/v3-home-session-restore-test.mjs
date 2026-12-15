import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import { mock } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import ts from 'typescript'
import { createPinia } from 'pinia'

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const compile = source => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const pauseKey = 'fp.home-read-pause-until'
const originalWindow = globalThis.window
const originalFetch = globalThis.fetch
const httpSource = await fs.readFile('src/api/http.ts', 'utf8')
const authSource = await fs.readFile('src/stores/auth.ts', 'utf8')
let requests = []
let refreshStatus = 200
let accountStatus = 200
let requireRotatedToken = false
let refreshBarrier
let suggestionCode = 'too_many_requests'
let retryAfter = '120'
let challenge = false
let verified = false
let captchaCalls = 0
let fixtureNumber = 0

globalThis.__homeSessionCaptcha = async () => {
  captchaCalls++
  verified = true
}

const server = http.createServer(async (request, response) => {
  requests.push(request.url)
  const reply = (status, body, headers = {}) => {
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers })
    response.end(JSON.stringify(body))
  }
  if (request.url === '/api/v3/auth/refresh') {
    if (refreshBarrier) await refreshBarrier()
    if (challenge && !verified) return reply(403, { code: 'captcha_required' })
    if (refreshStatus === 0) return request.socket.destroy()
    if (refreshStatus !== 200) return reply(refreshStatus, { code: refreshStatus === 401 ? 'unauthorized' : 'rate_limited' })
    return reply(200, { code: 0, data: { accessToken: 'fixture-session-token' } })
  }
  if (requireRotatedToken && ['/api/v3/me', '/api/v3/fixture/private'].includes(request.url) &&
    request.headers.authorization !== 'Bearer fixture-session-token') return reply(401, { code: 'unauthorized' })
  if (request.url === '/api/v3/me') {
    if (accountStatus !== 200) return reply(accountStatus, { code: accountStatus === 401 ? 'unauthorized' : 'rate_limited' })
    return reply(200, { code: 0, data: { id: 'fixture-user' } })
  }
  if (request.url === '/api/v3/me/membership') return reply(200, { code: 0, data: { active: true } })
  if (request.url === '/api/v3/fixture/rate') {
    return reply(429, { code: 'rate_limited' }, retryAfter === undefined ? {} : { 'Retry-After': retryAfter })
  }
  if (request.url?.startsWith('/api/v3/suggestions/') || request.url?.split('?')[0] === '/api/v3/chat/mutes') {
    return reply(429, { code: suggestionCode }, { 'Retry-After': '60' })
  }
  if (request.url === '/api/v3/fixture/offline') return request.socket.destroy()
  return reply(200, { code: 0, data: {} })
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`
globalThis.fetch = (path, init) => originalFetch(new URL(path, base), init)

async function fixture(persisted = true) {
  requests = []
  refreshStatus = 200
  accountStatus = 200
  requireRotatedToken = false
  refreshBarrier = undefined
  suggestionCode = 'too_many_requests'
  retryAfter = '120'
  challenge = false
  verified = false
  captchaCalls = 0
  const storage = new Map(persisted ? [[pauseKey, String(Date.now() + 120_000)]] : [])
  const browser = new EventTarget()
  browser.sessionStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  globalThis.window = browser
  const captchaUrl = moduleUrl('export const ensureRiskCaptcha=globalThis.__homeSessionCaptcha')
  const transportSource = compile(httpSource)
    .replaceAll('import.meta.env.SSR', 'false')
    .replaceAll('import.meta.env.VITE_API_TARGET', "''")
    .replaceAll('import.meta.env.VITE_BROWSER_API_ORIGIN', "''")
    .replace("from '@/utils/riskCaptcha'", `from '${captchaUrl}'`)
  const transportUrl = moduleUrl(`${transportSource}\nvoid ${++fixtureNumber}`)
  const api = await import(transportUrl)
  let storeSource = compile(authSource).replaceAll('import.meta.env.SSR', 'false')
  for (const [name, target] of [
    ['vue', import.meta.resolve('vue')],
    ['pinia', import.meta.resolve('pinia')],
    ['@/api/http', transportUrl],
    ['@/utils/swr', moduleUrl('export const clearCache=()=>{}')],
    ['@/api/fishpi', moduleUrl('export async function login(){throw new Error("Unexpected password login")}')],
  ]) storeSource = storeSource.replaceAll(`from '${name}'`, `from '${target}'`)
  const { useAuthStore } = await import(moduleUrl(storeSource))
  const auth = useAuthStore(createPinia())
  api.setHomeReadsActive(true)
  return { api, auth, storage, browser }
}

const paused = error => error.code === 'home_reads_paused'
let current
try {
  current = await fixture(false)
  const localFetch = globalThis.fetch
  try {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
    const slow = Promise.withResolvers()
    const starts = []
    globalThis.fetch = async () => {
      starts.push(Date.now())
      if (starts.length <= 3) await slow.promise
      return Response.json({ code: 0, data: {} })
    }
    const reads = Promise.all([1, 2, 3, 4].map(i => current.api.request('/api/v3/fixture/' + i)))
    await flush()
    mock.timers.tick(74)
    await flush()
    assert.equal(starts.length, 1)
    mock.timers.tick(1)
    await flush()
    assert.equal(starts[1] - starts[0], 75)
    mock.timers.tick(75)
    await flush()
    assert.equal(starts[2] - starts[1], 75)
    mock.timers.tick(300)
    await flush()
    assert.equal(starts.length, 3)
    slow.resolve()
    await reads
    assert.equal(starts[3] - starts[2], 300)
    console.log('PASS homepage starts independent reads 75 ms apart, with at most three in flight')

    const limits = [Promise.withResolvers(), Promise.withResolvers()]
    let dispatched = 0
    globalThis.fetch = () => limits[dispatched++].promise
    const queued = [1, 2, 3].map(i => assert.rejects(current.api.request('/api/v3/fixture/throttle/' + i), paused))
    await flush()
    for (let i = 0; i < 2; i++) { mock.timers.tick(75); await flush() }
    assert.equal(dispatched, 2)
    const blockedUntil = Date.now() + 60_000
    limits[1].resolve(Response.json({ code: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '60' } }))
    await flush()
    limits[0].resolve(Response.json({ code: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '2' } }))
    await Promise.all(queued)
    assert.equal(dispatched, 2)
    assert.equal(current.api.getHomeReadPause().until, blockedUntil)
    console.log('PASS overlapping rate limits keep the longest cooldown and stop all queued reads')
  } finally {
    mock.timers.reset()
    globalThis.fetch = localFetch
    current.auth.$dispose()
  }
  const styles = '/api/v3/membership/nickname-styles'
  const conditional = styles + '?version=' + 'a'.repeat(64)
  current = await fixture(false)
  const restore = current.auth.restore()
  const background = current.api.request('/api/v3/fixture/public')
  let nickname
  const stop = current.api.onAccessTokenChange(token => {
    if (token) nickname = current.api.request(styles)
  })
  await restore
  stop()
  // restore() also queues a background membership check. Drain it before resetting the fixture.
  await Promise.all([nickname, background, current.api.request('/api/v3/fixture/end')])
  assert.deepEqual(requests, ['/api/v3/auth/refresh', '/api/v3/me', styles, '/api/v3/fixture/public',
    '/api/v3/me/membership', '/api/v3/fixture/end'])
  current.auth.$dispose()

  current = await fixture(false)
  current.api.setAccessToken('fixture-user')
  const normal = current.api.request('/api/v3/fixture/public')
  await Promise.all([normal, current.api.request(conditional)])
  assert.deepEqual(requests, [conditional, '/api/v3/fixture/public'])
  const sharedRead = current.api.request(styles)
  current.api.setHomeReadsActive(false)
  await sharedRead
  assert.equal(requests.at(-1), styles)
  current.api.setHomeReadsActive(true)
  const stale = current.api.request(styles)
  current.api.setAccessToken(null)
  await assert.rejects(stale, error => error.code === 'aborted')
  assert.equal(requests.length, 3)
  current.auth.$dispose()

  current = await fixture()
  current.api.setAccessToken('fixture-user')
  await assert.rejects(current.api.request(styles), paused)
  assert.deepEqual(requests, [])
  current.auth.$dispose()
  console.log('PASS visible nickname styles follow session restore before background reads, survive navigation and respect account changes and pauses')

  current = await fixture(false)
  current.api.setAccessToken('fixture-user')
  const settings = '/api/v3/me/settings/functions'
  const notificationTicket = '/api/v3/realtime/tickets'
  const inboxTicket = '/api/v3/me/messages/realtime-ticket'
  const unread = '/api/v3/me/notifications/unread-count'
  const inbox = '/api/v3/me/messages/unread-count'
  const chatTicket = '/api/v3/chat/realtime-ticket'
  const ticket = path => current.api.request(path, { method: 'POST' })
  await Promise.all([
    ticket(chatTicket), current.api.request('/api/v3/fixture/public'), ticket(notificationTicket),
    ticket(inboxTicket), current.api.request(unread), current.api.request(inbox), current.api.request(settings),
    current.api.request(conditional), current.api.request('/api/v3/me'),
  ])
  assert.deepEqual(requests, ['/api/v3/me', conditional, settings, notificationTicket, inboxTicket, unread, inbox, chatTicket, '/api/v3/fixture/public'])
  const leftHome = [current.api.request(settings), ticket(notificationTicket)].map(task => assert.rejects(task, error => error.code === 'aborted'))
  current.api.setHomeReadsActive(false)
  await Promise.all(leftHome)
  current.api.setHomeReadsActive(true)
  const changedOwner = current.api.request(inbox)
  current.api.setAccessToken(null)
  await assert.rejects(changedOwner, error => error.code === 'aborted')
  assert.equal(requests.length, 9)
  current.auth.$dispose()
  current = await fixture()
  current.api.setAccessToken('fixture-user')
  await assert.rejects(current.api.request(settings), paused)
  await assert.rejects(current.api.request(unread), paused)
  await assert.rejects(ticket(inboxTicket), paused)
  assert.deepEqual(requests, [])
  current.auth.$dispose()
  console.log('PASS redirect and unread reads follow session and nickname, retain channel order and obey navigation, identity and pauses')

  for (const path of ['/api/v3/fixture/private', '/api/v3/me']) {
    current = await fixture(false)
    requireRotatedToken = true
    current.api.setAccessToken('fixture-expired')
    const version = current.api.getAuthContextVersion()
    assert.equal((await current.api.request(path)).code, 0)
    assert.deepEqual(requests, [path, '/api/v3/auth/refresh', path])
    assert.equal(current.api.getAccessToken(), 'fixture-session-token')
    assert.equal(current.api.getAuthContextVersion(), version)
    assert.equal(current.api.getHomeReadPause(), null)
    assert.equal(captchaCalls, 0)
    current.auth.$dispose()
  }
  current = await fixture(false)
  current.api.setAccessToken('fixture-expired')
  accountStatus = 401
  await assert.rejects(current.api.request('/api/v3/me'), error => error.status === 401)
  assert.deepEqual(requests, ['/api/v3/me', '/api/v3/auth/refresh', '/api/v3/me'])
  assert.equal(current.api.getAccessToken(), null)
  assert.equal(current.api.getHomeReadPause(), null)
  current.auth.$dispose()
  console.log('PASS homepage authenticated reads recover one token rotation, including /me; final 401 stays scoped')

  current = await fixture(false)
  current.api.setAccessToken('fixture-expired')
  requireRotatedToken = true
  refreshStatus = 429
  await assert.rejects(current.api.request('/api/v3/fixture/private'), error => error.status === 429)
  assert.equal(current.api.getAccessToken(), 'fixture-expired')
  assert.equal(current.api.wasRefreshRejected(), false)
  assert.equal(current.api.getHomeReadPause(), null)
  assert.deepEqual(requests, ['/api/v3/fixture/private', '/api/v3/auth/refresh'])
  refreshStatus = 200
  assert.equal((await current.api.request('/api/v3/fixture/private')).code, 0)
  assert.deepEqual(requests.slice(2), ['/api/v3/fixture/private', '/api/v3/auth/refresh', '/api/v3/fixture/private'])
  assert.equal(current.api.getAccessToken(), 'fixture-session-token')
  current.auth.$dispose()
  current = await fixture()
  requireRotatedToken = true
  current.api.setAccessToken('fixture-expired')
  refreshStatus = 429
  await current.auth.restore()
  assert.equal(current.auth.initialized, false)
  assert.equal(current.api.getAccessToken(), 'fixture-expired')
  assert.deepEqual(requests, ['/api/v3/me', '/api/v3/auth/refresh'])
  refreshStatus = 200
  await current.auth.restore()
  assert.equal(current.auth.isLoggedIn, true)
  assert.deepEqual(requests.slice(2), ['/api/v3/me', '/api/v3/auth/refresh', '/api/v3/me'])
  current.auth.$dispose()
  console.log('PASS a temporary refresh limit keeps the current identity and can recover on a later explicit read')

  for (const interruption of ['change-account', 'leave-home', 'abort']) {
    current = await fixture(false)
    requireRotatedToken = true
    current.api.setAccessToken('fixture-expired')
    const controller = new AbortController()
    const started = Promise.withResolvers(), release = Promise.withResolvers()
    refreshBarrier = () => { started.resolve(); return release.promise }
    const read = assert.rejects(current.api.request('/api/v3/fixture/private', { signal: controller.signal }), error =>
      error.status === 401 || error.code === 'aborted')
    await started.promise
    if (interruption === 'change-account') current.api.setAccessToken('fixture-next-user')
    else if (interruption === 'leave-home') current.api.setHomeReadsActive(false)
    else controller.abort()
    release.resolve()
    await read
    assert.deepEqual(requests, ['/api/v3/fixture/private', '/api/v3/auth/refresh'])
    if (interruption === 'change-account') assert.equal(current.api.getAccessToken(), 'fixture-next-user')
    current.auth.$dispose()
  }
  console.log('PASS account switch, navigation and cancellation during refresh cannot replay the prior homepage read')

  current = await fixture(false)
  current.api.setAccessToken('fixture-user')
  const limitedPaths = ['/api/v3/suggestions/users', '/api/v3/suggestions/tags', '/api/v3/chat/mutes']
  for (const path of limitedPaths) {
    const first = path.endsWith('/mutes') ? '?p=1' : '?prefix=test'
    const next = path.endsWith('/mutes') ? '?p=2' : '?prefix=second'
    const before = requests.length
    await assert.rejects(current.api.request(path + first), error =>
      error.status === 429 && error.retryAfter === '60')
    await assert.rejects(current.api.request(path + next), error => error.status === 429)
    assert.deepEqual(requests.slice(before), [path + first], '同类联想或名单不因切换搜索词、页码而重新发送')
    assert.equal(current.api.getHomeReadPause(), null)
    assert.equal((await current.api.request('/api/v3/fixture/public')).code, 0)
  }
  const startedAt = Date.now
  try {
    Date.now = () => startedAt() + 60_001
    suggestionCode = 'rate_limited'
    await assert.rejects(current.api.request('/api/v3/suggestions/users?prefix=test'), paused)
    await assert.rejects(current.api.request('/api/v3/fixture/public'), paused)
    assert.equal(requests.length, 7)
  } finally { Date.now = startedAt }
  assert.equal(captchaCalls, 0)
  current.auth.$dispose()
  console.log('PASS suggestion and mute-list cooldowns suppress same-resource reads; unrelated home modules still load and unknown 429 pauses home')

  const clock = Date.now
  try {
    const t0 = Date.parse('2026-12-02T04:00:00Z')
    for (const [header, wait] of [['2', 2000], [new Date(t0 + 3000).toUTCString(), 3000],
      [undefined, 60_000], ['invalid-date', 60_000], ['9'.repeat(400), 60_000]]) {
      Date.now = () => t0
      current = await fixture(false)
      retryAfter = header
      await assert.rejects(current.api.request('/api/v3/fixture/rate'), paused)
      assert.equal(current.api.getHomeReadPause()?.until, t0 + wait)
      Date.now = () => t0 + wait - 1
      assert.equal(current.api.resumeHomeReads(), false)
      Date.now = () => t0 + wait
      assert.equal(current.api.resumeHomeReads(), true)
      assert.deepEqual(requests, ['/api/v3/fixture/rate'])
      current.auth.$dispose()
    }
  } finally { Date.now = clock }
  console.log('PASS gateway cooldown uses valid delta/date and falls back for missing, malformed or overflowing Retry-After')

  current = await fixture(false)
  current.browser.navigator = { onLine: false }
  await assert.rejects(current.api.request('/api/v3/fixture/offline'), paused)
  await assert.rejects(current.api.request('/api/v3/fixture/public'), paused)
  assert.deepEqual(requests, ['/api/v3/fixture/offline'])
  assert.equal(captchaCalls, 0)
  assert.equal(current.storage.has(pauseKey), false)
  current.browser.navigator.onLine = true
  assert.equal(current.api.resumeHomeReads(true), true)
  current.auth.$dispose()
  console.log('PASS explicit offline pauses the queue, does not persist across reloads and releases on reconnect')

  current = await fixture(false)
  const disconnected = error => error.code === 'offline'
  const outage = () => current.api.request('/api/v3/fixture/offline')
  await assert.rejects(outage(), disconnected)
  assert.equal(current.api.getHomeReadPause(), null)
  await current.api.request(settings)
  await assert.rejects(outage(), disconnected)
  await assert.rejects(outage(), paused)
  await assert.rejects(current.api.request(settings), paused)
  assert.equal(current.storage.has(pauseKey), false)
  assert.equal(current.api.getHomeReadPause().rateLimited, false)
  assert.equal(requests.filter(x => x === settings).length, 1)
  current.auth.$dispose()
  console.log('PASS a transient failure stays local, a successful read resets the streak and repeated outages pause only in memory')

  current = await fixture(false)
  let offlineEvents = 0
  current.browser.addEventListener('fp:api-offline', () => { offlineEvents++ })
  try {
    const abort = async () => { throw new DOMException('aborted', 'AbortError') }
    for (const transport of [abort, async () => Object.assign(Response.json({ code: 0 }), { text: abort })]) {
      globalThis.fetch = transport
      await assert.rejects(current.api.request(settings), error => error.code === 'aborted')
    }
    const began = Promise.withResolvers(), failed = Promise.withResolvers()
    globalThis.fetch = () => { began.resolve(); return failed.promise }
    const late = assert.rejects(current.api.request(settings), disconnected)
    await began.promise
    current.api.setHomeReadsActive(false)
    failed.reject(new TypeError('Failed to fetch'))
    await late
    assert.equal(offlineEvents, 0)
    assert.equal(current.storage.has(pauseKey), false)
    assert.equal(current.api.getHomeReadPause(), null)
  } finally {
    globalThis.fetch = localFetch
    current.auth.$dispose()
  }
  console.log('PASS browser cancellation before headers or while reading, and late failures after navigation do not mark the new page offline')

  current = await fixture(false)
  await assert.rejects(current.api.request('/api/v3/fixture/rate'), paused)
  const deadline = current.api.getHomeReadPause().until
  const saved = current.storage.get(pauseKey)
  assert.equal(saved, deadline + ':429')
  current.auth.$dispose()
  current = await fixture(false)
  current.api.setHomeReadsActive(false)
  current.storage.set(pauseKey, saved)
  current.api.setHomeReadsActive(true)
  assert.match(current.api.getHomeReadPause().message, /请求过于频繁/)
  assert.equal(current.api.resumeHomeReads(true), false, '网络恢复不能提前解除服务端限流')
  await assert.rejects(current.api.request(settings), paused)
  assert.deepEqual(requests, [])
  current.api.setHomeReadsActive(false)
  try {
    Date.now = () => deadline
    current.api.setHomeReadsActive(true)
    assert.equal(current.api.getHomeReadPause(), null)
    assert.equal(current.storage.has(pauseKey), false)
    await current.api.request(settings)
    assert.deepEqual(requests, [settings])
  } finally { Date.now = clock; current.auth.$dispose() }
  console.log('PASS reload keeps the original 429 reason and deadline, returning after the deadline starts with a usable queue')

  current = await fixture()
  const initialPause = current.api.getHomeReadPause()
  const initialStorage = current.storage.get(pauseKey)
  const publicRead = assert.rejects(current.api.request('/api/v3/fixture/public'), paused)
  await Promise.all([publicRead, current.auth.restore(), current.auth.restore()])
  assert.equal(current.auth.isLoggedIn, true)
  assert.equal(current.auth.initialized, true)
  assert.equal(current.auth.account.oId, 'fixture-user')
  assert.deepEqual(requests, ['/api/v3/auth/refresh', '/api/v3/me'])
  assert.equal(current.api.getHomeReadPause(), initialPause)
  assert.equal(current.storage.get(pauseKey), initialStorage)
  assert.equal(current.api.resumeHomeReads(), false)
  await assert.rejects(current.api.request('/api/v3/me/membership'), paused)
  current.api.setHomeReadsActive(false)
  current.api.setHomeReadsActive(true)
  assert.equal(current.api.getHomeReadPause(), initialPause)
  const originalNow = Date.now
  try {
    const advance = initialPause.until + 1 - originalNow()
    Date.now = () => originalNow() + advance
    assert.equal(current.api.resumeHomeReads(), true)
    assert.equal(current.storage.has(pauseKey), false)
    assert.equal((await current.api.request('/api/v3/fixture/public')).code, 0)
    assert.equal(current.auth.membershipChecked, true)
    assert.equal(current.auth.isVip, true)
    assert.equal(requests.filter(path => path === '/api/v3/me/membership').length, 1)
  } finally { Date.now = originalNow }
  current.auth.$dispose()
  console.log('PASS persisted homepage pause permits one shared auth restore, keeps public/membership reads paused and preserves explicit resume')

  current = await fixture(false)
  current.api.setHomeReadsActive(false)
  current.api.setAccessToken('fixture-user')
  current.auth.account = { oId: '1' }
  try {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
    const day = 86_400_000
    let reads = 0
    globalThis.fetch = async () => {
      const active = ++reads !== 2
      return Response.json({ code: 0, data: { active, expiresAt: active ? Date.now() + day : 0 } })
    }
    await current.auth.refreshMembership()
    mock.timers.tick(day - 1)
    assert.equal(reads, 1)
    assert.equal(current.auth.isVip, true)
    mock.timers.tick(1)
    assert.equal(current.auth.isVip, false)
    await flush()
    assert.equal(current.auth.membershipChecked, true)
    mock.timers.tick(day * 2)
    assert.equal(reads, 2)
    await current.auth.refreshMembership()
    current.api.setAccessToken(null)
    mock.timers.tick(day)
    assert.equal(reads, 3)
    console.log('PASS 会员到期只核对一次，退出后不再发起到期读取')
  } finally {
    current.auth.$dispose()
    globalThis.fetch = localFetch
    mock.timers.reset()
  }

  current = await fixture(false)
  await assert.rejects(current.api.request('/api/v3/fixture/rate'), paused)
  const runtimePause = current.api.getHomeReadPause()
  await current.auth.restore()
  assert.equal(current.auth.isLoggedIn, true)
  assert.equal(current.api.getHomeReadPause(), runtimePause)
  await assert.rejects(current.api.request('/api/v3/fixture/public'), paused)
  assert.deepEqual(requests, ['/api/v3/fixture/rate', '/api/v3/auth/refresh', '/api/v3/me'])
  current.auth.$dispose()
  console.log('PASS runtime rate-limit pause still allows session recovery without releasing the public queue')

  for (const stage of ['refresh', 'account']) {
    for (const status of [401, 429]) {
      current = await fixture()
      const existingPause = current.api.getHomeReadPause()
      if (stage === 'refresh') refreshStatus = status
      else accountStatus = status
      await current.auth.restore()
      assert.equal(current.auth.isLoggedIn, false)
      assert.equal(current.auth.initialized, status === 401)
      assert.equal(current.api.getHomeReadPause(), existingPause)
      assert.equal(current.api.wasRefreshRejected(), stage === 'refresh' && status === 401)
      assert.deepEqual(requests, stage === 'refresh'
        ? ['/api/v3/auth/refresh'] : ['/api/v3/auth/refresh', '/api/v3/me'])
      if (status === 429) {
        refreshStatus = 200
        accountStatus = 200
        await current.auth.restore()
        assert.equal(current.auth.isLoggedIn, true)
      }
      current.auth.$dispose()
    }
  }
  console.log('PASS auth 401 remains definitive, auth 429 remains retryable and neither overwrites the existing public pause')

  current = await fixture()
  refreshStatus = 0
  await current.auth.restore()
  assert.equal(current.auth.initialized, false)
  assert.equal(current.api.wasRefreshRejected(), false)
  refreshStatus = 200
  await current.auth.restore()
  assert.equal(current.auth.isLoggedIn, true)
  current.auth.$dispose()
  console.log('PASS network failure during refresh remains retryable while homepage reads are paused')

  current = await fixture()
  challenge = true
  await current.auth.restore()
  assert.equal(current.auth.isLoggedIn, true)
  assert.equal(captchaCalls, 1)
  assert.deepEqual(requests, ['/api/v3/auth/refresh', '/api/v3/auth/refresh', '/api/v3/me'])
  assert.ok(current.api.getHomeReadPause())
  const beforeCancelled = requests.length
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(current.api.request('/api/v3/me', { signal: controller.signal }), error => error.code === 'aborted')
  assert.equal(requests.length, beforeCancelled)
  const staleRead = current.api.request('/api/v3/me')
  current.api.setAccessToken(null)
  await assert.rejects(staleRead, error => error.code === 'aborted')
  assert.equal(requests.length, beforeCancelled)
  assert.equal(current.auth.isLoggedIn, false)
  current.auth.$dispose()
  console.log('PASS captcha recovery, cancellation and identity-boundary checks remain active for priority session reads')
} finally {
  current?.auth.$dispose()
  globalThis.fetch = originalFetch
  globalThis.window = originalWindow
  delete globalThis.__homeSessionCaptcha
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
