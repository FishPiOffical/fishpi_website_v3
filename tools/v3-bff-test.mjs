import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import express from 'express'
import compression from 'compression'
import { createBff } from '../server/bff.ts'
import { businessPath, BFF_PREFIX } from '../server/bff-routes.ts'
import { readBffPage } from '../src/api/bff-stream.ts'

// Only loopback HTTP and a controlled upstream. No external API or real identities.
const app = express()
app.use(compression())
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const target = 'https://rhythm.invalid'
const auth = 'Bearer ' + randomUUID()
const calls = []
let handler, mode = 'aggregate'
const ok = data => Response.json({ code: 0, data }, { headers: { 'Set-Cookie': 'unwanted=true' } })
const account = { id: '47', userName: 'Sample_User', userPoint: 12, hidden: 'omit', capabilities: { secret: true, canAccessAdmin: false } }
const page = list => ({ list, pagination: { p: 1, size: 20, total: list.length, pageCount: list.length ? 1 : 0 } })

for (const value of ['direct', 'gateway', 'aggregate']) {
  const handle = createBff({
    mode: value, origin, target, production: false, timeoutMs: 3000,
    transport: async (url, init) => {
      assert.equal(new URL(url).origin, target)
      const call = { path: url.slice(target.length), ...init }
      calls.push(call)
      return handler(call)
    },
  })
  app.use(BFF_PREFIX, (req, res, next) => mode === value ? handle(req, res, next) : next())
}

function call(path, options = {}) {
  return fetch(origin + BFF_PREFIX + path, {
    ...options, credentials: 'omit', redirect: 'error',
    headers: {
      origin, 'X-FP-BFF': '1', 'Sec-Fetch-Site': 'same-origin', ...options.headers,
    },
  })
}
const signed = { headers: { authorization: auth } }

try {
  for (const path of ['/api/v3/auth/login', '/api/v3/auth/refresh', '/api/v3/open', '/api/v3/foo', '/api/v3/users//me',
    '/api/v3/me/%2fadmin', '/api/v3/me/..', '/api/v3/me/%252e%252e', '/api/v3/me?a=1&accessToken=x',
    '/api/v3/me/%5Cother', '/api/v3/users/xxx#host', 'https://other.invalid/api/v3/me']) assert.equal(businessPath(path), false)
  assert.equal(businessPath('/api/v3/admin/capabilities'), true)
  assert.equal(businessPath('/api/v3/admin/articles/12', 'PUT'), true)
  assert.equal(businessPath('/api/v3/admin/articles/12/stick', 'POST'), true)
  assert.equal(businessPath('/api/v3/admin/articles/12/cancel-stick', 'POST'), true)
  assert.equal(businessPath('/api/v3/admin/articles/12', 'DELETE'), false)
  assert.equal(businessPath('/api/v3/admin/articles/12', 'GET'), false)
  assert.equal(businessPath('/api/v3/admin/articles/12/export', 'POST'), false)
  assert.throws(() => createBff({ mode, origin, production: false, target: 'https://name@foreign.invalid/' }))
  assert.throws(() => createBff({ mode, origin, production: false, target: 'https://rhythm.invalid/routing/' }))
  assert.throws(() => createBff({ mode, origin, production: false, target: 'http://public.invalid' }))
  for (const path of ['/api/v3/auth/refresh', '/api/v3/realtime', '/pages/startup/other', '/pages/article/7/0',
    '/pages/startup/users?target=x', '/pages/points/42949673', '/pages/points/1?size=20', '/api/v3/me?apiKey=x']) {
    assert.equal((await call(path, signed)).status, 404, path)
  }
  for (const headers of [{ origin: 'https://other.invalid' }, { 'x-fp-bff': '' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await call('/api/v3/me', { headers })).status, 403)
  }
  assert.equal((await call('/pages/startup/tags')).status, 401)
  assert.equal((await call('/pages/points/1')).status, 401)
  assert.equal((await call('/api/v3/me', { headers: { authorization: 'Basic invalid' } })).status, 401)
  assert.equal((await call('/pages/startup/tags', { method: 'POST', ...signed })).status, 404)
  assert.equal(calls.length, 0)
  console.log('PASS BFF 1 fixed business scope and page plans reject foreign sources, unsafe inputs and missing identity before dispatch')

  handler = () => ok({ receipt: true })
  const key = randomUUID(), content = Buffer.from('{"note":"保留原字节  "}')
  const receipt = await call('/api/v3/me/point-transfers', {
    method: 'POST', headers: { authorization: auth, 'Content-Type': 'application/json', 'Idempotency-Key': key,
      Cookie: 'unused=1', 'X-FP-Client-IP': '192.0.2.4', 'X-Forwarded-For': '192.0.2.1', 'X-Test': 'do-not-pass' },
    body: content,
  })
  assert.equal(receipt.status, 200)
  assert.equal(receipt.headers.get('cache-control'), 'private, no-store')
  for (const name of ['set-cookie', 'access-control-allow-origin', 'etag', 'location']) assert.equal(receipt.headers.has(name), false)
  assert.deepEqual(await receipt.json(), { code: 0, data: { receipt: true } })
  const write = calls.at(-1)
  assert.equal(write.path, '/api/v3/me/point-transfers')
  assert.equal(write.method, 'POST')
  assert.deepEqual(Buffer.from(write.body), content)
  assert.equal(write.headers.get('Idempotency-Key'), key)
  assert.equal(write.headers.get('Authorization'), auth)
  assert.equal(write.headers.has('X-Forwarded-For'), false)
  assert.equal(write.headers.has('X-Real-IP'), false)
  assert.equal(write.credentials, 'omit')
  assert.equal(write.redirect, 'manual')
  for (const name of ['cookie', 'x-test', 'x-fp-client-ip', 'x-fp-bff']) assert.equal(write.headers.has(name), false)
  handler = () => { throw new Error('unconfirmed') }
  assert.equal((await call('/api/v3/me/point-transfers', { ...signed, method: 'POST', body: content })).status, 502)
  assert.equal(calls.length, 2)
  handler = () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.invalid/test' } })
  assert.equal((await call('/api/v3/me', signed)).status, 502)
  handler = () => new Response(null, { status: 302, headers: { location: '/test' } })
  assert.equal((await (await call('/api/v3/me', signed)).json()).code, 'captcha_required')
  assert.equal(calls.length, 4)
  console.log('PASS BFF 2 exact write bytes and key, no cookie, no redirect, no replay after lost acknowledgement')

  calls.length = 0
  let release
  const hold = new Promise(resolve => { release = resolve })
  handler = async ({ path }) => {
    if (path === '/api/v3/me') return ok(account)
    if (path === '/api/v3/me/membership') return ok({ active: true, other: 'omit' })
    await hold
    return ok(page([{ id: '53', anonymous: true, author: { id: '9', userName: 'secret' }, title: '标题', content: 'omit' }]))
  }
  const opening = call('/pages/startup/users', signed)
  const take = readBffPage(opening, ['account', 'membership', 'feed'])
  const first = await take('account')
  assert.equal((await opening).headers.get('x-accel-buffering'), 'no')
  assert.match((await opening).headers.get('server-timing'), /^fp_bff;dur=\d+\.\d$/)
  assert.deepEqual((await first.json()).data, { id: '47', userName: 'Sample_User', userPoint: 12, capabilities: { canAccessAdmin: false } })
  assert.equal(take('account'), undefined)
  assert.deepEqual((await (await take('membership')).json()).data, { active: true })
  const feed = take('feed')
  assert.equal(await Promise.race([feed.then(() => true), wait(20, false)]), false)
  release()
  assert.deepEqual((await (await feed).json()).data.list, [{ id: '53', anonymous: true, title: '标题', author: {} }])
  assert.deepEqual(calls.map(x => x.path), ['/api/v3/me', '/api/v3/me/membership', '/api/v3/users/Sample_User/watching?p=1&size=20&source=users'])
  assert.ok(calls.every(r => r.headers.get('authorization') === auth && r.method === 'GET'))
  console.log('PASS BFF 3 account and membership stream ahead of the delayed feed, projected once using the verified username')

  for (const [status, response] of [
    [401, () => new Response('expired', { status: 401 })],
    [403, () => Response.json({ code: 'captcha_required' }, { status: 403 })],
    [503, () => ok({ ...account, userName: '../other' })],
    [503, () => new Response('x'.repeat(65537))],
  ]) {
    calls.length = 0
    handler = response
    const read = readBffPage(call('/pages/startup/tags', signed), ['account', 'membership', 'feed'])
    const current = await read('account')
    assert.equal(current.status, status)
    if (status === 403) assert.equal((await current.json()).code, 'captcha_required')
    assert.equal((await read('feed')).status, 503)
    assert.equal(calls.length, 1)
  }
  handler = ({ path }) => path === '/api/v3/me' ? ok(account) :
    Response.json({ code: 'too_many_requests' }, { status: 429, headers: { 'Retry-After': '42' } })
  const read = readBffPage(call('/pages/startup/breezemoons', signed), ['account', 'membership', 'feed'])
  assert.equal((await read('account')).status, 200)
  const limited = await read('feed')
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('retry-after'), '42')
  assert.equal(calls.at(-1).path, '/api/v3/me/watching/breezemoons?p=1&size=20')
  console.log('PASS BFF 4 malformed accounts, limits, denial and challenges remain independent and never trigger a guessed feed')

  const post = { id: '88', anonymous: true, author: { userName: 'hidden' }, rewarded: false, rewardContentHtml: 'restricted', contentHtml: 'allowed' }
  const hidden = { id: '1', articleId: '88', author: {}, contentVisible: false, contentHtml: 'restricted', replies: [], replyCount: 0 }
  for (const paid of [false, true]) {
    calls.length = 0
    handler = ({ path }) => path.includes('/comments?') ? ok(page([hidden])) : ok({ ...post, rewarded: paid })
    const take = readBffPage(call('/pages/article/88/1', paid ? signed : {}), ['body', 'comments'])
    const body = (await (await take('body')).json()).data
    const { list } = (await (await take('comments')).json()).data
    assert.equal(body.contentHtml, 'allowed')
    assert.deepEqual(body.author, {})
    assert.equal(body.rewardContentHtml, paid ? 'restricted' : undefined)
    assert.equal(list[0].contentHtml, undefined)
    assert.equal(calls.length, 2)
    assert.equal(calls[0].path, '/api/v3/articles/88' + (paid ? '?includeInteractions=true' : ''))
    assert.equal(calls[1].path, '/api/v3/articles/88/comments?p=1&size=20&sort=oldest&view=threads')
    assert.ok(calls.every(x => x.headers.has('authorization') === paid))
  }
  handler = () => new Response(new ReadableStream({
    start(controller) { controller.error(new Error('disconnect')) },
  }), { status: 403, headers: { 'Content-Type': 'application/json' } })
  assert.equal((await call('/api/v3/me/points', signed)).status, 403)
  console.log('PASS BFF 5 anonymous identities, hidden comments and restricted bodies stay out of unauthorized frames, broken denials stay denied')

  const aborted = Promise.withResolvers()
  handler = ({ path, signal }) => {
    if (!path.includes('/comments?')) return ok(post)
    return new Promise((_, reject) => signal.addEventListener('abort', () => {
      aborted.resolve(true)
      reject(signal.reason)
    }, { once: true }))
  }
  const controller = new AbortController()
  const response = await call('/pages/article/88/1', { signal: controller.signal })
  const reader = response.body.getReader()
  assert.match(new TextDecoder().decode((await reader.read()).value), /"key":"body"/)
  controller.abort()
  assert.equal(await Promise.race([aborted.promise, wait(1500, false, { ref: false })]), true)
  reader.releaseLock()
  const zip = Buffer.from('binary-fixture')
  handler = () => new Response(zip, { headers: { 'Content-Type': 'application/zip' } })
  const file = await call('/api/v3/me/exports/1', signed)
  assert.equal(file.headers.get('content-type'), 'application/zip')
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), zip)
  const count = calls.length
  mode = 'gateway'
  assert.equal((await call('/pages/article/88/1', signed)).headers.get('x-fp-bff-mode'), 'gateway')
  mode = 'direct'
  assert.equal((await call('/api/v3/me', signed)).headers.get('x-fp-bff-mode'), 'direct')
  assert.equal(calls.length, count)
  console.log('PASS BFF 6 disconnect cancels remaining work, private downloads keep bytes, rollback takes effect before dispatch')
} finally {
  server.closeAllConnections()
  server.close()
}
