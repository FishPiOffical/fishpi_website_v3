/** Run after npm run build. Use an isolated production entrypoint with no external upstream. */
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import http from 'node:http'
import { createBrotliDecompress, createGunzip } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { BFF_PREFIX } from '../server/bff-routes.ts'

const enabled = 'new.website.invalid', other = 'website.invalid'
const target = 'https://rhythm.invalid'
if (process.argv.includes('--fixture')) {
  let release
  const wait = new Promise(resolve => { release = resolve })
  process.on('message', message => { if (message === 'allow-feed') release() })
  globalThis.fetch = async (path, init) => {
    const u = new URL(path)
    const json = data => Response.json({ code: 0, data })
    if (u.origin === target && u.pathname === '/api/v3/articles' && init.credentials === 'omit' &&
        !init.headers.has('authorization') && !init.headers.has('x-forwarded-for')) {
      process.send('ssr-read')
      return json({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
    }
    if (u.origin !== target || init.method !== 'GET' || init.headers.has('Cookie') ||
        init.headers.get('X-Forwarded-For') !== '192.0.2.5' ||
        init.headers.get('X-Real-IP') !== '192.0.2.5') throw new Error('unexpected upstream')
    if (u.pathname === '/api/v3/me') return json({ id: '123', userName: 'Fixture' })
    if (u.pathname === '/api/v3/me/membership') return json({ active: false })
    if (u.pathname === '/api/v3/users/Fixture/watching') {
      await wait
      return json({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
    }
    throw new Error('unexpected read')
  }
  await import('../server.js')
} else {
  await checkProduction(false, 'gzip')
  await checkProduction(true, 'br')
}

async function checkProduction(optIn, encoding) {
  const child = fork(fileURLToPath(import.meta.url), ['--fixture'], {
    env: { ...process.env, NODE_ENV: 'production', PORT: '0', FP_BFF_MODE: 'aggregate',
      FP_BFF_OPT_IN: String(optIn), FP_BFF_SHARED_INTERVAL_MS: optIn ? '1000' : '0',
      FP_BFF_ORIGINS: 'https://' + enabled, VITE_SITE_ORIGIN: 'https://' + enabled, VITE_API_TARGET: target },
    silent: true,
  })
  const timeout = setTimeout(() => child.kill(), 20000)
  try {
    const port = await new Promise((resolve, reject) => {
      child.once('exit', () => reject(new Error('本地验证服务启动失败，请先执行 npm run build')))
      child.stdout.on('data', data => {
        const match = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(data))
        if (match) resolve(Number(match[1]))
      })
    })
    const request = (host, path, headers = {}) => new Promise((resolve, reject) => {
      http.get({ hostname: '127.0.0.1', port, path, headers: { host, ...headers } }, resolve).on('error', reject)
    })
    const html = async host => {
      const response = await request(host, '/watch')
      assert.equal(response.statusCode, 200)
      assert.equal(response.headers['cache-control'], 'no-store')
      let text = ''
      for await (const chunk of response) text += chunk
      return text
    }
    const page = await html(enabled)
    assert.match(page, optIn ? /<meta name="fp-bff" content="aggregate" data-default="direct">/
      : /<meta name="fp-bff" content="aggregate">/)
    assert.doesNotMatch(page, /Fixture/)
    assert.doesNotMatch(await html(other), /name="fp-bff"/)
    console.log('PASS production same build, host isolation, no user data, default', optIn ? 'direct' : 'aggregate')

    const path = BFF_PREFIX + '/pages/startup/tags'
    const headers = { origin: 'https://' + enabled, 'x-fp-bff': '1', authorization: 'Bearer ' + randomUUID(),
      'accept-encoding': encoding, 'sec-fetch-site': 'same-origin', cookie: 'unrelated=test' }
    const adaptive = { ...headers, 'x-fp-client-ip': '192.0.2.5', 'x-fp-bff-can-direct': '1' }
    const seen = []
    child.on('message', value => seen.push(value))
    const home = await request(enabled, '/__fp/home?only=recent')
    home.resume()
    await once(home, 'end')
    assert.equal(home.statusCode, 200)
    const afterSsr = await request(enabled, BFF_PREFIX + '/api/v3/me', adaptive)
    afterSsr.resume()
    assert.deepEqual(seen, ['ssr-read'])
    assert.equal(afterSsr.statusCode, optIn ? 204 : 200)
    assert.equal(afterSsr.headers['x-fp-bff-dispatch'], optIn ? 'direct' : undefined)
    console.log('PASS production SSR and BFF share real dispatches, interval', optIn ? 'enabled' : 'off')
    assert.equal((await request(enabled, path, headers)).statusCode, 403)
    const disabled = await request(other, path, headers)
    assert.equal(disabled.statusCode, 503)
    assert.equal(disabled.headers['x-fp-bff-mode'], 'direct')
    const external = await request(enabled, path, { ...headers, 'x-fp-client-ip': '192.0.2.5' })
    assert.equal(external.statusCode, 200)
    assert.equal(external.headers['cache-control'], 'private, no-store')
    assert.equal(external.headers['content-encoding'], encoding)
    const blocks = []
    let buffer = ''
    const decode = encoding === 'br' ? createBrotliDecompress() : createGunzip()
    for await (const chunk of external.pipe(decode).setEncoding('utf8')) {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        const data = JSON.parse(line)
        assert.equal(data.status, 200)
        blocks.push(data.key)
        if (data.key === 'account') {
          assert.equal(data.envelope.data.userName, 'Fixture')
          child.send('allow-feed')
        }
      }
    }
    assert.equal(buffer, '')
    assert.equal(blocks[0], 'account')
    assert.deepEqual(blocks.sort(), ['account', 'feed', 'membership'])
    console.log('PASS production trusted proxy boundary and compressed account frame before dependent feed', encoding)
    if (optIn) {
      const busy = await request(enabled, BFF_PREFIX + '/api/v3/me', {
        ...headers, 'x-fp-client-ip': '192.0.2.6', 'x-fp-bff-can-direct': '1',
      })
      assert.equal(busy.statusCode, 204)
      assert.equal(busy.headers['x-fp-bff-dispatch'], 'direct')
      busy.resume()
      console.log('PASS production shared ingress signals a different visitor before dispatch')
    }
  } finally {
    clearTimeout(timeout)
    if (child.exitCode === null && child.signalCode === null) {
      const ended = once(child, 'exit')
      child.kill()
      await ended
    }
  }
}
