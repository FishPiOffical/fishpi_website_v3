import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { createHomePublic } from '../src/seo/homePublic.ts'

const home = createHomePublic(() => true)
const calls = []
const names = { version: 'a'.repeat(64), maxAgeMs: 30_000, styles: { 1: { color: 'rainbow' } } }
let reply = () => Response.json({
  homeReads: { recent: [], tags: null },
  homeFailures: { tags: 'unavailable', 'recent-members': 'gone' },
  nicknamePage: names,
})
mock.method(globalThis, 'fetch', async (path, init) => {
  calls.push({ path, init })
  return reply()
})
try {
  mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  const [recent, tags, members, styles] = await Promise.allSettled([
    home.read('recent'), home.read('tags'), home.read('recent-members'), home.names(),
  ])
  assert.equal(calls.length, 1)
  const [{ path, init }] = calls
  assert.equal(path, '/__fp/home')
  assert.equal(init.credentials, 'omit')
  assert.equal(init.redirect, 'error')
  assert.equal(init.cache, 'no-store')
  assert.ok(!new Headers(init.headers).has('authorization'))
  assert.deepEqual(recent.value.homeReads.recent, [])
  assert.equal(tags.reason.code, 'unavailable')
  assert.equal(members.reason.code, 'gone')
  assert.deepEqual(styles.value, names)
  mock.timers.tick(29_999)
  assert.equal((await home.names()).maxAgeMs, 1)
  assert.equal(calls.length, 1)
  mock.timers.tick(1)
  reply = () => Response.json({ homeReads: { tags: [] } })
  assert.equal(await home.names(), undefined)
  assert.equal(calls.length, 2)
  console.log('PASS public fragments share an anonymous SSR read, isolate failures and respect the nickname expiry')

  reply = () => new Response('{"homeReads":', { headers: { 'content-type': 'application/json' } })
  await assert.rejects(home.read('recent'), /暂不可用/)
  reply = () => Response.json({ homeReads: { recent: [] } })
  assert.deepEqual((await home.read('recent')).homeReads.recent, [])
  assert.equal(calls.length, 4)
  console.log('PASS truncated public responses can be retried without reusing a failed request')
} finally {
  mock.timers.reset()
  mock.restoreAll()
}
