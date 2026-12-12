import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { mock } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import ts from 'typescript'

const source = await fs.readFile('src/seo/ssrUpstreamGate.ts', 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
const { createSsrUpstreamGate } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
let now = 1000
Date.now = () => now
const run = createSsrUpstreamGate()
const deferred = { code: 'ssr_deferred' }
const unexpected = () => assert.fail('must not start an upstream request')
let resolveFirst, rejectSecond
const first = run(() => new Promise(resolve => { resolveFirst = resolve }))
await assert.rejects(run(unexpected), deferred)
now += 500
const second = run(() => new Promise((_, reject) => { rejectSecond = reject }))
now += 500
await assert.rejects(run(unexpected), deferred)
rejectSecond({ status: 429, retryAfter: '60' })
await assert.rejects(second, { status: 429 })
resolveFirst('old success')
assert.equal(await first, 'old success')
now += 59_999
await assert.rejects(run(unexpected), deferred)
now++
let resolveProbe
const probe = run(() => new Promise(resolve => { resolveProbe = resolve }))
now += 500
await assert.rejects(run(unexpected), deferred)
resolveProbe('recovered')
assert.equal(await probe, 'recovered')
assert.equal(await run(async () => 'normal'), 'normal')

const timeout = { code: 'ssr_timeout' }
const fail = async () => { throw timeout }
now += 500
await assert.rejects(run(fail), timeout)
now += 500
await assert.rejects(run(fail), timeout)
now += 29_999
await assert.rejects(run(unexpected), deferred)
now++
await assert.rejects(run(fail), timeout)
now += 59_999
await assert.rejects(run(unexpected), deferred)
now++
assert.equal(await run(async () => true), true)
console.log('PASS SSR rate and concurrency budgets, Retry-After, late success isolation, transport backoff and single recovery probe')

const captchaRun = createSsrUpstreamGate()
await assert.rejects(captchaRun(async () => { throw { status: 403, code: 'captcha_required' } }), { code: 'captcha_required' })
now += 500
await assert.rejects(captchaRun(unexpected), { code: 'ssr_upstream_captcha' })
now += 30_000
assert.equal(await captchaRun(async () => 'upstream recovered'), 'upstream recovered')
await assert.rejects(captchaRun(unexpected), { code: 'ssr_deferred' })
console.log('PASS SSR captcha: deferred callers retain upstream-only cause, recovery clears cause without treating a visitor as verified')

mock.timers.enable({ apis: ['setTimeout'] })
const advance = async ms => {
  now += ms
  mock.timers.tick(ms)
  await flush()
}
try {
  const home = createSsrUpstreamGate()
  const starts = []
  const jobs = Array.from({ length: 5 }, () => Promise.withResolvers())
  const values = [4, 0, 3, 1, 2].map(priority => home(() => {
    starts.push(priority)
    return jobs[priority].promise
  }, priority))
  await flush()
  assert.deepEqual(starts, [0, 1])
  await advance(150)
  assert.deepEqual(starts, [0, 1], 'a third call must wait for a slot')
  jobs[0].resolve(0)
  jobs[1].resolve(1)
  await flush()
  assert.deepEqual(starts, [0, 1, 2])
  jobs[2].resolve(2)
  await flush()
  await advance(99)
  assert.equal(starts.length, 3)
  await advance(1)
  assert.deepEqual(starts, [0, 1, 2, 3])
  await advance(100)
  jobs[3].resolve(3)
  jobs[4].resolve(4)
  assert.deepEqual(await Promise.all(values), [4, 0, 3, 1, 2])
  await advance(499)
  await assert.rejects(home(unexpected), deferred)
  await advance(1)
  assert.equal(await home(async () => 'regular page'), 'regular page')
  console.log('PASS home queue prioritizes two starters, limits in-flight work and spaces later starts without relaxing other pages')

  for (const failure of [{ status: 429, retryAfter: '60' }, { code: 'captcha_required' }]) {
    const gate = createSsrUpstreamGate()
    const blocked = failure.status ? deferred : { code: 'ssr_upstream_captcha' }
    const pending = Promise.withResolvers()
    const calls = [gate(async () => { throw failure }, 0), gate(() => pending.promise, 1), gate(unexpected, 2)]
    await Promise.all([assert.rejects(calls[0], failure), assert.rejects(calls[2], blocked)])
    pending.resolve()
    await calls[1]
    await advance((failure.status ? 60_000 : 30_000) - 1)
    await assert.rejects(gate(unexpected, 0), blocked)
    await assert.rejects(gate(unexpected), blocked)
    await advance(1)
    const recovery = Promise.withResolvers()
    const single = gate(() => recovery.promise, 0)
    await flush()
    await assert.rejects(gate(unexpected, 1), blocked)
    recovery.resolve('ok')
    assert.equal(await single, 'ok')
  }
  console.log('PASS home 429 and captcha drain queued requests, preserve cooldown across pages and admit a single recovery probe')
} finally {
  mock.timers.reset()
}
