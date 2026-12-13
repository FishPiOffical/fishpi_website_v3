import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { createServer } from 'vite'

// Exercise the real server entry, cache, request gate and v3 decoders without listening on a port.
const requests = []
const hot = Promise.withResolvers()
let failMembers = true
async function beforeNextTick(task) {
  const result = await Promise.race([task, flush()])
  assert.ok(result, 'SSR exceeded its budget or waited after all reads settled')
  return result
}
const upstream = mock.method(globalThis, 'fetch', async (url, init) => {
  const { pathname, searchParams } = new URL(url)
  const path = pathname.slice('/api/v3/'.length)
  const key = path === 'articles' ? searchParams.get('sort') : path
  requests.push(key)
  if (key === 'month-comments') await hot.promise
  if (key === 'recent-members' && failMembers) return Response.json({ code: 503 }, { status: 503 })
  if (key === 'membership/nickname-styles') {
    const list = ['1', '2'].map(userId => ({ userId, configJson: '{"color":"rainbow"}' }))
    return Response.json({ code: 0, data: { list, version: 'a'.repeat(64), maxAgeMs: 300_000, unchanged: false } })
  }
  const pagination = { p: 1, size: Number(searchParams.get('size')), total: 0, pageCount: 0 }
  const data = { list: [], pagination }
  if (path.startsWith('rankings/')) Object.assign(data, { type: path.split('/')[1], subType: '' })
  if (key === 'rankings/online') {
    const user = { id: '1', userName: 'alice', userNickname: 'Alice', userAvatarURL: '', userPhone: 'PRIVATE' }
    data.list.push({ user, rank: 1, score: 20, metrics: { minutes: 20 } })
    Object.assign(pagination, { pageCount: 1, total: 1 })
  }
  if (path === 'repeater/items') data.items = []
  return Response.json({ code: 0, data })
})
const server = await createServer({
  mode: 'test',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  plugins: [{
    name: 'expose-ssr-prefetch',
    transform(code, id) {
      if (id.endsWith('/src/entry-server.ts')) return code + '\nexport { prefetch }'
    },
  }],
})
try {
  const { prefetch, readHomePayload } = await server.ssrLoadModule('/src/entry-server.ts')
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const cold = Promise.all([prefetch('/'), prefetch('/')])
  await flush()
  assert.deepEqual(requests, ['latest', 'rankings/checkin'])
  mock.timers.tick(100)
  await flush()
  assert.deepEqual(requests, ['latest', 'rankings/checkin', 'rankings/online'])
  mock.timers.tick(100)
  await flush()
  mock.timers.tick(149)
  assert.equal(await Promise.race([cold, flush()]), undefined)
  mock.timers.tick(1)
  const pages = await beforeNextTick(cold)
  for (const page of pages) {
    assert.deepEqual(page.homeReads, { recent: [], hot: null, tags: null, columnsRecent: [], columnsHot: null })
    assert.equal(page.homeCheckinRanking.type, 'checkin')
    assert.equal(page.homeOnlineRanking.type, 'online')
    assert.equal(page.recentMembers, null)
    assert.equal(page.homeFailures.hot, 'unavailable')
  }
  // HTML 已返回。首屏补读共享同一批在途请求，单独的慢项不能拖住其他模块和昵称。
  const parts = new Map()
  const completing = readHomePayload((key, part) => parts.set(key, part))
  await flush()
  assert.deepEqual(parts.get('recent').homeReads, { recent: [] })
  for (let i = 0; i < 7; i++) {
    mock.timers.tick(100)
    await flush()
  }
  assert.equal(requests.length, 11)
  assert.equal(new Set(requests).size, 11)
  assert.equal(parts.size, 10)
  assert.equal(parts.has('hot'), false)
  assert.equal(parts.get('recent-members').homeFailures['recent-members'], 'unavailable')
  assert.deepEqual(parts.get('breezemoons:8').homeBreezemoonPage.list, [])
  assert.deepEqual(parts.get('repeater:joke').repeater, [])
  assert.deepEqual(parts.get('nickname-styles').nicknamePage.styles, { 1: { color: 'rainbow' } })
  assert.equal(await Promise.race([completing, flush()]), undefined)
  mock.timers.tick(100)
  failMembers = false
  const retry = prefetch('/')
  await flush()
  assert.deepEqual(requests.slice(11), ['recent-members'])
  hot.resolve()
  const completed = await beforeNextTick(completing)
  assert.deepEqual(completed.homeReads.hot, [])
  assert.deepEqual(parts.get('hot').homeReads, { hot: [] })
  const recovered = await beforeNextTick(retry)
  const warm = await beforeNextTick(prefetch('/'))
  assert.deepEqual(recovered, warm)
  assert.deepEqual(warm.homeReads.hot, [])
  assert.ok(Object.values(warm.homeReads).every(Array.isArray))
  assert.deepEqual(warm.recentMembers, [])
  assert.deepEqual(warm.homeBreezemoonPage.list, [])
  assert.equal(requests.length, 12)
  console.log('PASS SSR home shares reads, returns core modules at 350 ms, retries only failures and reuses pending work')

  mock.timers.tick(270_000)
  assert.equal(requests.length, 12, 'no refresh without a visit')
  const refreshing = await beforeNextTick(Promise.all([prefetch('/'), prefetch('/')]))
  for (const page of refreshing) assert.deepEqual(page.homeReadExpires, warm.homeReadExpires)
  assert.deepEqual(requests.slice(12), ['latest', 'rankings/checkin'])
  for (let i = 0; i < 8; i++) {
    mock.timers.tick(100)
    await flush()
  }
  const renewed = await beforeNextTick(prefetch('/'))
  assert.deepEqual(requests.slice(12), requests.slice(0, 11).filter(key => key !== 'membership/nickname-styles'))
  assert.ok(renewed.homeReadExpires.recent > warm.homeReadExpires.recent)
  mock.timers.tick(100)
  const [first, second] = await beforeNextTick(Promise.all([readHomePayload(), readHomePayload()]))
  assert.deepEqual(requests.slice(22), [])
  assert.deepEqual(first.nicknamePage.styles, { 1: { color: 'rainbow' } })
  assert.ok(!JSON.stringify(first).includes('PRIVATE'))
  assert.deepEqual(second, first)
  first.homeOnlineRanking.list.length = 0
  assert.equal(second.homeOnlineRanking.list.length, 1)
  assert.equal((await readHomePayload()).homeOnlineRanking.list.length, 1)
  assert.equal(requests.length, 22)
  console.log('PASS SSR home completion shares public cache and only projects nicknames from the two previews')
  const expiry = renewed.homeReadExpires.recent
  assert.ok(expiry <= Date.now() + 60_000 && expiry > Date.now() + 58_000)
  mock.timers.tick(expiry - Date.now() - 1)
  const latest = () => readHomePayload(undefined, 'recent')
  const hit = await beforeNextTick(latest())
  assert.deepEqual(hit, { homeReads: { recent: [] }, homeReadExpires: { recent: expiry } })
  assert.equal(requests.length, 22)
  mock.timers.tick(1)
  const snapshots = await beforeNextTick(Promise.all([latest(), latest()]))
  assert.deepEqual(snapshots[0], snapshots[1])
  assert.equal(snapshots[0].homeReadExpires.recent, Date.now() + 60_000)
  const nextPage = await beforeNextTick(prefetch('/'))
  assert.equal(nextPage.homeReadExpires.recent, snapshots[0].homeReadExpires.recent)
  assert.equal(nextPage.homeReadExpires.hot, renewed.homeReadExpires.hot)
  assert.deepEqual(requests.slice(22), ['latest'])
  console.log('PASS the 60-second latest feed revalidates once without the other ten resources and is shared with SSR')
  for (const { arguments: [, init] } of upstream.mock.calls) {
    assert.equal(init.method || 'GET', 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.headers.has('authorization'), false)
    assert.equal(init.headers.has('cookie'), false)
  }
  console.log('PASS early refresh starts on demand and preserves original expiry for concurrent visitors')
} finally {
  mock.timers.reset()
  mock.restoreAll()
  await server.close()
}
