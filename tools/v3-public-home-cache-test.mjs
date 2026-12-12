import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
const source = await fs.readFile('src/seo/publicHomeCache.ts', 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
const { createPublicHomeCache } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
let now = 1000, calls = 0, release
Date.now = () => now
const read = createPublicHomeCache(undefined, 2)
const load = () => { calls++; return new Promise(resolve => { release = resolve }) }
const first = read('recent', load), second = read('recent', load)
await Promise.resolve(); assert.equal(calls, 1)
release([{ title: '公开标题' }])
const a = await first, b = await second
a[0].title = '消费或修改当前请求'
assert.equal(b[0].title, '公开标题')
now += 60000
assert.equal((await read('recent', load))[0].title, '公开标题')
assert.equal(calls, 1)
now += 239999
assert.equal((await read('recent', load))[0].title, '公开标题')
assert.equal(calls, 1)
now++
assert.deepEqual(await read('recent', async () => { calls++; return [] }), [])
assert.equal(calls, 2)
assert.deepEqual(await read('recent', load), [])
let attempts = 0
for (let i = 0; i < 2; i++) await assert.rejects(read('failed', async () => { attempts++; throw Error('upstream 503') }))
assert.equal(attempts, 2)
await read('other-origin:recent', async () => ['other'])
assert.deepEqual(await read('recent', load), [])
await read('third', async () => ['third'])
assert.deepEqual(await read('recent', async () => ['evicted']), ['evicted'])
console.log('PASS public home cache: concurrent dedupe, request clone isolation, TTL, valid empty, uncached failures, origin separation and bounded eviction')

const readStale = createPublicHomeCache(1000)
let originalExpiry
await readStale('ranking', async () => ['first'], true, expires => { originalExpiry = expires })
assert.equal(originalExpiry, now + 1000)
now += 1000
let refreshes = 0, finishRefresh
const refresh = () => { refreshes++; return new Promise(resolve => { finishRefresh = resolve }) }
let staleExpiry
assert.deepEqual(await readStale('ranking', refresh, true, expires => { staleExpiry = expires }), ['first'])
assert.equal(staleExpiry, originalExpiry)
assert.deepEqual(await readStale('ranking', refresh, true), ['first'])
assert.equal(refreshes, 1)
finishRefresh(['second'])
await new Promise(resolve => setImmediate(resolve))
let refreshedExpiry
assert.deepEqual(await readStale('ranking', refresh, true, expires => { refreshedExpiry = expires }), ['second'])
assert.equal(refreshedExpiry, now + 1000)
now += 86_400_000
assert.deepEqual(await readStale('ranking', async () => { throw Error('temporary failure') }, true), ['second'])
console.log('PASS stale public home data: old data remains eligible and one refresh is shared')

const readOnFailure = createPublicHomeCache(1000)
await readOnFailure('public', async () => ['last success'], true)
now += 1000
const unavailable = async () => { throw Object.assign(Error('temporary'), { status: 503 }) }
assert.deepEqual(await readOnFailure('public', unavailable, true), ['last success'])
await new Promise(resolve => setImmediate(resolve))
assert.deepEqual(await readOnFailure('public', async () => { throw Object.assign(Error('gone'), { status: 410 }) }, true), ['last success'])
await new Promise(resolve => setImmediate(resolve))
await assert.rejects(readOnFailure('public', unavailable, true), /temporary/)
console.log('PASS temporary refresh failure retains old public data, confirmed removal invalidates it')

const readAhead = createPublicHomeCache(300_000, 16, 30_000)
const expiry = now + 300_000
await readAhead('recent', async () => ['first'])
now = expiry - 30_001
let earlyCalls = 0, releaseEarly
const earlyLoad = () => { earlyCalls++; return new Promise(resolve => { releaseEarly = resolve }) }
assert.deepEqual(await readAhead('recent', earlyLoad), ['first'])
assert.equal(earlyCalls, 0)
now++
const expiries = []
const snapshots = await Promise.all([false, true].map(stale =>
  readAhead('recent', earlyLoad, stale, expires => expiries.push(expires))))
assert.deepEqual(snapshots, [['first'], ['first']])
assert.notEqual(snapshots[0], snapshots[1])
assert.deepEqual(expiries, [expiry, expiry])
assert.equal(earlyCalls, 1)
now = expiry
const afterExpiry = readAhead('recent', earlyLoad, false, expires => expiries.push(expires))
releaseEarly(['second'])
assert.deepEqual(await afterExpiry, ['second'])
assert.equal(earlyCalls, 1)
assert.equal(expiries.at(-1), now + 300_000)
console.log('PASS early refresh: opt-in, non-blocking, one shared request across expiry, original expiry preserved')

now += 270_000
let earlyFailures = 0
const failEarly = () => { earlyFailures++; return unavailable() }
assert.deepEqual(await readAhead('recent', failEarly), ['second'])
await new Promise(resolve => setImmediate(resolve))
now += 29_999
assert.deepEqual(await readAhead('recent', failEarly, true, expires => expiries.push(expires)), ['second'])
assert.equal(expiries.at(-1), now + 1)
assert.equal(earlyFailures, 1)
now++
await assert.rejects(readAhead('recent', failEarly), /temporary/)
assert.equal(earlyFailures, 2)
await readAhead('public', async () => ['public'])
now += 270_000
const forbidden = async () => { throw Object.assign(Error('forbidden'), { status: 403 }) }
assert.deepEqual(await readAhead('public', forbidden, true), ['public'])
await new Promise(resolve => setImmediate(resolve))
await assert.rejects(readAhead('public', unavailable, true), /temporary/)
console.log('PASS early refresh failure: no repeated attempts before expiry, no TTL extension, permission loss invalidates immediately')
