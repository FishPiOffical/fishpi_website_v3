import assert from 'node:assert/strict'
import { once } from 'node:events'
import http from 'node:http'
import express from 'express'
import { createBff } from '../server/bff.ts'
import { BFF_PREFIX } from '../server/bff-routes.ts'
import { createBffTraffic } from '../server/bff-traffic.ts'

// 使用可控时钟，所有请求都在回环和假上游间完成。
let now = 0
const traffic = createBffTraffic(100, () => now)
assert.equal(traffic.articleLeadMs, 6)
assert.equal(createBffTraffic(5).articleLeadMs, 0)
const a = '192.0.2.10', b = '2001:db8::2'
for (const invalid of [-1, NaN, 0, 1.2, Infinity, 1001]) assert.throws(() => createBffTraffic(invalid))
assert.equal(traffic.wouldQueueBehindOthers(a), false)
traffic.dispatched() // SSR
assert.equal(traffic.wouldQueueBehindOthers(a), true)
now = 55
assert.equal(traffic.wouldQueueBehindOthers(a), false)
now = 100
traffic.dispatched(a)
traffic.dispatched(a)
assert.equal(traffic.wouldQueueBehindOthers(a), false)
assert.equal(traffic.wouldQueueBehindOthers(b), true)
now = 240
assert.equal(traffic.wouldQueueBehindOthers(b), true)
now = 300
assert.equal(traffic.wouldQueueBehindOthers(b), false)
for (let i = 0; i < 100; i++) traffic.dispatched()
now += 2001
assert.equal(traffic.wouldQueueBehindOthers(b), false)
for (let i = 0; i < 257; i++) traffic.dispatched('192.0.' + (i >> 8) + '.' + (i & 255))
assert.equal(traffic.wouldQueueBehindOthers(b), false)
now += 2001
traffic.dispatched(a)
traffic.dispatched(b)
now += 50
traffic.dispatched(a)
now += 170
assert.equal(traffic.wouldQueueBehindOthers(a), false)
assert.equal(traffic.wouldQueueBehindOthers(b), true)
now += 2001
console.log('PASS shared ingress counts real dispatches, isolates visitors and bounds its estimate')

const app = express(), host = 'website.invalid', calls = []
const origin = 'https://' + host, target = 'https://api.invalid'
const action = '/api/v3/articles/42', pair = '/pages/article/42/1'
const adaptive = { 'x-fp-bff-can-direct': '1' }
let mode = 'aggregate', status = 200
let holdBody = true, bodyStarted = false, secondTurn = false
const commentsStarted = Promise.withResolvers()
const transport = async (url, init) => {
  assert.ok(!init.headers.has('x-fp-bff-can-direct'))
  calls.push({ method: init.method, path: new URL(url).pathname })
  if (holdBody && url === target + action) {
    bodyStarted = true
    queueMicrotask(() => { secondTurn = true })
    await commentsStarted.promise
  } else if (holdBody && url.includes('/comments?')) {
    commentsStarted.resolve({ bodyStarted, secondTurn })
  }
  const data = url.includes('/comments?') ? { list: [], pagination: {} } : { id: '42', author: {} }
  // 即使上游返回了同名头，已经回源的请求也不能再派一次。
  const headers = { 'x-fp-bff-dispatch': 'direct' }
  if (status === 204) return new Response(null, { status, headers })
  return Response.json({ code: status === 200 ? 0 : 'blocked', data }, { status, headers })
}
for (const variant of ['aggregate', 'gateway']) {
  const run = createBff({ production: true, mode: variant, traffic, transport, target, origin })
  app.use(BFF_PREFIX, (req, res, next) => mode === variant ? run(req, res, next) : next())
}
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
function get(ip, path, extra = adaptive, method = 'GET') {
  return new Promise((resolve, reject) => {
    const headers = { host, origin, 'x-fp-bff': '1', 'x-fp-client-ip': ip, ...extra }
    http.request({ hostname: '127.0.0.1', port: server.address().port, method, path: BFF_PREFIX + path, headers },
      res => { res.resume(); res.on('end', () => resolve(res)) }).on('error', reject).end()
  })
}
try {
  const pending = get(a, pair)
  const timeout = setTimeout(() => commentsStarted.resolve('timeout'), 2000)
  const order = await commentsStarted.promise
  clearTimeout(timeout)
  assert.equal((await pending).statusCode, 200)
  assert.deepEqual(order, { bodyStarted: true, secondTurn: true })
  holdBody = false
  console.log('PASS comments give the body a head start without waiting for its response')
  assert.equal(calls.length, 2)
  for (const url of [action, pair]) {
    const response = await get(b, url)
    assert.equal(response.statusCode, 204)
    assert.equal(response.headers['x-fp-bff-dispatch'], 'direct')
    assert.equal(response.headers['cache-control'], 'private, no-store')
  }
  assert.equal((await get(b, '/pages/points/1')).statusCode, 401)
  assert.equal((await get(b, '/api/v3/auth/login')).statusCode, 404)
  assert.equal((await get(b, pair, { ...adaptive, origin: target })).statusCode, 403)
  assert.equal(calls.length, 2)
  assert.equal((await get(a, action)).statusCode, 200)
  now += 400
  assert.equal((await get(b, action)).statusCode, 200)
  assert.equal(calls.length, 4)
  console.log('PASS only a different visitor can take an unstarted read, after source, auth and route checks')

  assert.equal((await get(a, action, adaptive, 'POST')).statusCode, 200)
  assert.deepEqual(calls.at(-1), { method: 'POST', path: action })
  now += 1000
  traffic.dispatched()
  assert.equal((await get(a, action, {})).statusCode, 200)
  mode = 'gateway'
  assert.equal((await get(b, action)).statusCode, 200)
  mode = 'aggregate'
  for (status of [204, 401, 403, 429, 503]) {
    const result = await get(a, action)
    assert.equal(result.statusCode, status)
    assert.equal(result.headers['x-fp-bff-dispatch'], undefined)
  }
  assert.equal(calls.length, 12)
  console.log('PASS writes, explicit gateway, legacy callers and upstream errors do not trigger redispatch')
} finally {
  server.close()
}
