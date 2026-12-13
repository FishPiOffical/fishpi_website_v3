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

  const now = Date.now()
  const fresh = createHomePublic(() => true, {
    homeReads: { recent: [], columnsHot: [] }, homeReadExpires: { recent: now + 5, columnsHot: now + 500 },
    homeCheckinRanking: { list: [{ rank: 1 }] }, homeRankingExpires: { checkin: now + 5 },
    recentMembers: [], recentMembersExpires: now + 50, repeater: [], repeaterExpires: now + 50,
    article: { articleContent: '不应保留正文' },
  })
  assert.deepEqual(fresh.cached('recent').homeReads, { recent: [] })
  assert.deepEqual(await fresh.read('recent-members', true), { recentMembers: [] })
  assert.deepEqual(await fresh.read('repeater:joke', true), { repeater: [] })
  const board = await fresh.read('ranking:checkin:8', true)
  board.homeCheckinRanking.list.length = 0
  assert.equal((await fresh.read('ranking:checkin:8', true)).homeCheckinRanking.list.length, 1)
  mock.timers.tick(5)
  assert.equal(fresh.cached('ranking:checkin:8'), undefined)
  assert.equal(fresh.cached('recent'), undefined)
  assert.deepEqual(fresh.cached('columnsHot').homeReads, { columnsHot: [] })
  assert.equal(calls.length, 4)
  console.log('PASS route returns restore individual anonymous previews without extending expiry or sharing mutable state')

  let controller
  const encoder = new TextEncoder()
  reply = () => new Response(new ReadableStream({ start(c) { controller = c } }), { headers: { 'content-type': 'application/x-ndjson' } })
  const early = fresh.read('recent')
  const late = fresh.read('tags')
  let lateReady = false
  const rejected = assert.rejects(late.finally(() => { lateReady = true }), /暂不可用/)
  const bytes = encoder.encode(JSON.stringify({ key: 'recent', part: {
    homeReads: { recent: ['摸鱼派'] }, homeReadExpires: { recent: now + 200 },
  } }) + '\n')
  const split = bytes.indexOf(0xe6) + 1
  controller.enqueue(bytes.slice(0, split))
  controller.enqueue(bytes.slice(split))
  assert.deepEqual((await early).homeReads.recent, ['摸鱼派'])
  assert.equal(lateReady, false)
  assert.equal(calls.length, 5)
  controller.enqueue(encoder.encode('{"key":"tags","part":'))
  controller.close()
  await rejected
  assert.deepEqual(fresh.cached('recent').homeReads.recent, ['摸鱼派'])
  reply = () => Response.json({ homeReads: { tags: [] } })
  assert.deepEqual((await fresh.read('tags')).homeReads.tags, [])
  assert.equal(calls.length, 6)
  console.log('PASS streamed UTF-8 can span chunks, complete modules render before slower ones and interrupted rows retry')
  const latest = createHomePublic(() => true)
  const expires = Date.now() + 60_000
  reply = () => Response.json({ homeReads: { recent: [] }, homeReadExpires: { recent: expires } })
  await Promise.all([latest.readRecent(), latest.readRecent()])
  assert.equal(calls.length, 7)
  assert.equal(calls.at(-1).path, '/__fp/home?only=recent')
  assert.equal(calls.at(-1).init.credentials, 'omit')
  assert.equal(calls.at(-1).init.headers.Accept, 'application/json')
  await latest.readRecent()
  assert.equal(calls.length, 7)
  mock.timers.tick(60_000)
  reply = () => Response.json({ homeReads: { recent: [], tags: [] } })
  await Promise.all([latest.readRecent(), latest.read('tags')])
  assert.equal(calls.length, 8)
  assert.equal(calls.at(-1).path, '/__fp/home')
  reply = () => Response.json({ homeFailures: { recent: 'gone' } })
  await assert.rejects(latest.readRecent(), { code: 'gone' })
  assert.equal(latest.cached('recent'), undefined)
  console.log('PASS latest-only reads join a simultaneous home batch, share a single anonymous request and honor expiry')
} finally {
  mock.timers.reset()
  mock.restoreAll()
}
