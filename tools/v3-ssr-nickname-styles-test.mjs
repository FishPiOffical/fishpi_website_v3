import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { createServer } from 'vite'

const server = await createServer({
  mode: 'test',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const origin = 'https://example.test'
const requests = []
let version = 'a'.repeat(64)
let color = 'rainbow'
let remaining = 300_000
let fail = false
let hold
mock.method(globalThis, 'fetch', async (url, init) => {
  const { pathname, searchParams } = new URL(url)
  assert.equal(pathname, '/api/v3/membership/nickname-styles')
  assert.equal(init.credentials, 'omit')
  assert.ok(!init.headers.has('authorization') && !init.headers.has('cookie'))
  const previous = searchParams.get('version')
  requests.push(previous)
  const unchanged = version === previous
  const data = { version, maxAgeMs: remaining, unchanged }
  if (!unchanged) data.list = [{ userId: '1', configJson: JSON.stringify({ color }) }]
  if (hold) await hold.promise
  return Response.json(fail ? { code: 0, data: { ...data, version: 'invalid' } } : { code: 0, data })
})
try {
  const { createPublicNicknameCache, createNicknamePage } = await server.ssrLoadModule('/src/seo/publicNicknameStyles.ts')
  mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  const read = createPublicNicknameCache()
  const callers = () => Promise.all(Array.from({ length: 30 }, () => read(origin)))
  const first = (await callers())[0]
  assert.deepEqual(requests, [null])
  const one = createNicknamePage(first), two = createNicknamePage(first)
  assert.equal(one.lookup('1').effect, 'rainbow')
  assert.equal(two.lookup('2'), undefined)
  assert.equal(two.lookup('invalid'), undefined)
  assert.deepEqual(one.page.styles, { '1': { color } })
  assert.deepEqual(two.page.styles, { '2': null })
  mock.timers.tick(299_999)
  await callers()
  assert.equal(requests.length, 1)
  mock.timers.tick(1)
  const second = (await callers())[0]
  assert.deepEqual(requests, [null, version])
  assert.equal(second.styles, first.styles)
  assert.equal(second.expiresAt, Date.now() + remaining)
  console.log('PASS SSR 昵称按页隔离，五分钟内复用，过期的并发校验只发一次，未变时沿用原数据')

  mock.timers.tick(300_000)
  color = '#ABCDEF'
  version = 'b'.repeat(64)
  remaining = 2000
  const changed = await read(origin)
  assert.equal(createNicknamePage(changed).lookup('1').color, color)
  assert.equal(changed.expiresAt, Date.now() + 2000)
  mock.timers.tick(2000)
  fail = true
  assert.equal(await read(origin), undefined)
  await callers()
  assert.equal(requests.length, 4)
  mock.timers.tick(30_000)
  fail = false
  assert.equal((await read(origin)).styles, changed.styles)
  console.log('PASS 同人数改色与短有效期生效，错误不展示过期颜色，退避后按原版本恢复')

  hold = Promise.withResolvers()
  const old = read('https://old.example.test')
  const release = hold
  hold = undefined
  version = 'c'.repeat(64)
  const current = await read(origin)
  release.resolve()
  assert.equal(await old, undefined)
  assert.equal((await read(origin)).version, version)
  assert.equal(requests.at(-1), null)
  assert.equal(current.version, version)
  mock.timers.tick(2000)
  const count = requests.length
  remaining = 0
  assert.equal(await read(origin), undefined)
  assert.equal(requests.length, count + 2)
  console.log('PASS 上游切换隔离在途读取，连续过期响应只补读一次')
} finally {
  mock.timers.reset()
  mock.restoreAll()
  await server.close()
}
