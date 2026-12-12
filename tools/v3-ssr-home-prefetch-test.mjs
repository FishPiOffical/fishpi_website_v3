import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { createServer } from 'vite'

// Exercise the real server entry, cache, request gate and v3 decoders without listening on a port.
const requests = []
const hot = Promise.withResolvers()
async function beforeNextTick(task) {
  const result = await Promise.race([task, flush()])
  assert.ok(result, 'first screen waited for secondary reads')
  return result
}
mock.method(globalThis, 'fetch', async (url, init) => {
  const { pathname, searchParams } = new URL(url)
  const path = pathname.slice('/api/v3/'.length)
  const key = path === 'articles' ? searchParams.get('sort') : path
  requests.push(key)
  assert.equal(init.method || 'GET', 'GET')
  if (key === 'month-comments') await hot.promise
  const pagination = { p: 1, size: Number(searchParams.get('size')), total: 0, pageCount: 0 }
  const data = { list: [], pagination }
  if (path.startsWith('rankings/')) Object.assign(data, { type: path.split('/')[1], subType: '' })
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
  const { prefetch } = await server.ssrLoadModule('/src/entry-server.ts')
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  const cold = Promise.all([prefetch('/'), prefetch('/')])
  await flush()
  assert.deepEqual(requests, ['latest', 'rankings/checkin'])
  mock.timers.tick(100)
  await flush()
  assert.deepEqual(requests, ['latest', 'rankings/checkin', 'rankings/online'])
  // No wall-clock thresholds. Neither the page deadline nor any secondary GET has fired.
  const pages = await beforeNextTick(cold)
  for (const page of pages) {
    assert.deepEqual(page.homeReads.recent, [])
    assert.equal(page.homeCheckinRanking.type, 'checkin')
    assert.equal(page.homeOnlineRanking.type, 'online')
    assert.equal(page.homeReads.hot, null)
  }
  for (let i = 0; i < 7; i++) {
    mock.timers.tick(100)
    await flush()
  }
  assert.equal(requests.length, 10)
  assert.equal(new Set(requests).size, 10)
  const partial = await beforeNextTick(prefetch('/'))
  assert.equal(partial.homeReads.hot, null)
  assert.deepEqual(partial.repeater, [])
  hot.resolve()
  await flush()
  const warm = await beforeNextTick(prefetch('/'))
  assert.deepEqual(warm.homeReads.hot, [])
  assert.ok(Object.values(warm.homeReads).every(Array.isArray))
  assert.deepEqual(warm.recentMembers, [])
  assert.deepEqual(warm.homeBreezemoonPage.list, [])
  assert.equal(requests.length, 10)
  console.log('PASS SSR home prioritizes first screen, coalesces concurrent visits and warms all modules despite a slow list')

  mock.timers.tick(270_000)
  assert.equal(requests.length, 10, 'no refresh without a visit')
  const refreshing = await beforeNextTick(Promise.all([prefetch('/'), prefetch('/')]))
  for (const page of refreshing) assert.deepEqual(page.homeReadExpires, warm.homeReadExpires)
  assert.deepEqual(requests.slice(10), ['latest', 'rankings/checkin'])
  for (let i = 0; i < 8; i++) {
    mock.timers.tick(100)
    await flush()
  }
  const renewed = await beforeNextTick(prefetch('/'))
  assert.equal(requests.length, 20)
  assert.deepEqual(requests.slice(10), requests.slice(0, 10))
  assert.ok(renewed.homeReadExpires.recent > warm.homeReadExpires.recent)
  console.log('PASS early refresh starts on demand and preserves original expiry for concurrent visitors')
} finally {
  mock.timers.reset()
  mock.restoreAll()
  await server.close()
}
