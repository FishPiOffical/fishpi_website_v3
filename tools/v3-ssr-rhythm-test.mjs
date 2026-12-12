import assert from 'node:assert/strict'
import { createSsrRhythmFetch } from '../src/seo/ssrRhythm.ts'

assert.equal(createSsrRhythmFetch('  '), undefined)
for (const ip of ['fishpi.cn', '127.0.0.1', '10.2.3.999', '172.32.0.1', 'http://10.1.2.3']) {
  assert.throws(() => createSsrRhythmFetch(ip), /SSR_RHYTHM_IP/)
}

const send = createSsrRhythmFetch('10.1.2.3')
const saved = globalThis.fetch
const original = 'https://fishpi.cn/api/v3/articles?p=1'
const signal = AbortSignal.timeout(8000)
const headers = new Headers({ Accept: 'application/json' })
try {
  globalThis.fetch = async (url, init) => ({ url, ...init })
  const first = await send(original, { signal, headers })
  assert.equal(first.url, original)
  assert.equal(first.redirect, 'manual')
  assert.equal(first.headers, headers)
  assert.equal(first.signal, signal)
  assert.ok(first.dispatcher)
  assert.equal((await send('https://fishpi.cn/api/v3/tags', { method: 'GET' })).dispatcher, first.dispatcher)
  for (const [url, init] of [
    [original, { method: 'POST' }],
    ['https://fishpi.cn/feedback-api/v1/requests', {}],
    ['https://fishpi.cn/api/v3/../../other', {}],
    ['https://fishpi.cn:8443/api/v3/tags', {}],
    ['http://fishpi.cn/api/v3/tags', {}],
    ['https://fishpi.cn.example.org/api/v3/tags', {}],
  ]) {
    assert.deepEqual(await send(url, init), { url, ...init })
  }
} finally {
  globalThis.fetch = saved
}
console.log('PASS SSR Rhythm private transport scope and connection reuse')
