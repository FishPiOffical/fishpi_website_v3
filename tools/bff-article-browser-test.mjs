/** 生产构建后运行。浏览器、SSR 与 BFF 都使用本机的公开帖子夹具，不访问外网。 */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import express from 'express'
import sirv from 'sirv'
import { createBff } from '../server/bff.ts'
import { BFF_PREFIX } from '../server/bff-routes.ts'
import { createBffTraffic } from '../server/bff-traffic.ts'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const article = '/api/v3/articles/10', pair = '/pages/article/10/1'
const author = { id: '9', userName: 'Tester', userNickname: 'Nickname', userAvatarURL: '' }
const item = { id: '10', title: '公开测试帖子', preview: 'Text', tags: 'tag', type: 0, anonymous: false,
  author, createdAt: 1, viewCount: 2, commentCount: 0 }
const text = '正文已经送达浏览器'
const list = rows => ({ list: rows, pagination: { p: 1, size: 20, total: rows.length, pageCount: rows.length } })
function fixture(path) {
  const ok = data => ({ code: 0, data })
  if (path === '/api/v3/articles') return ok(list([item]))
  if (path === article) return ok({ ...item, contentHtml: '<p>' + text + '</p>', content: text,
    contentFormat: 'markdown', rewardPoint: 0, rewarded: false, commentable: true })
  if (path === article + '/comments') return ok(list([]))
  if (path === '/api/v3/membership/nickname-styles') {
    return ok({ list: [], version: 'a'.repeat(64), maxAgeMs: 300_000, unchanged: false })
  }
  return { code: 'unavailable' }
}

const originalFetch = globalThis.fetch
globalThis.fetch = async url => Response.json(fixture(new URL(url).pathname))
const { render } = await import('../dist/server/entry-server.js')
const { appHtml, payload } = await render('/recent')
globalThis.fetch = originalFetch
const html = (await readFile('dist/client/index.html', 'utf8'))
  .replace('</head>', '<meta name="fp-bff" content="aggregate" data-default="direct"></head>')
  .replace('<div id="app"></div>', '<div id="app">' + appHtml + '</div>')
  .replace('<script id="__INITIAL_STATE__" type="application/json">{}</script>',
    '<script id="__INITIAL_STATE__" type="application/json">' + JSON.stringify(payload).replaceAll('<', '\\u003c') + '</script>')
assert.ok(html.includes(item.title))
const app = express()
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ channel: 'chrome' })
const failures = []
try {
  let now = 0, busy = false
  const traffic = createBffTraffic(100, () => now)
  const via = [], reads = []
  const transport = async url => {
    const path = new URL(url).pathname
    if (path.startsWith(article)) reads.push('bff ' + path)
    return Response.json(fixture(path))
  }
  const bff = createBff({ production: false, origin, mode: 'aggregate', target: 'https://rhythm.invalid', transport, traffic })
  app.use(BFF_PREFIX, (req, res, next) => {
    if (req.path === pair || req.path.startsWith(article)) {
      now += 3000
      if (busy) { traffic.dispatched(); traffic.dispatched() }
      via.push([req.path, req.get('x-fp-bff-can-direct')])
    }
    return bff(req, res, next)
  })
  app.get('/recent', (_req, res) => res.send(html))
  app.use(sirv('dist/client'))
  for (const [mode, occupied] of [['aggregate', true], ['aggregate', false], ['gateway', true], ['direct', true]]) {
    via.length = reads.length = 0
    busy = occupied
    const context = await browser.newContext({ serviceWorkers: 'block' })
    await context.routeWebSocket(/.*/, ws => ws.close())
    await context.route('**/*', route => {
      const request = route.request(), url = new URL(request.url())
      if (url.pathname.startsWith('/api/')) {
        const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
          'access-control-allow-methods': 'POST,GET,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' }
        if (request.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
        if (url.pathname.startsWith(article)) {
          reads.push('direct ' + url.pathname)
          if (request.method() !== 'GET' || url.protocol !== 'https:' ||
              Object.keys(request.headers()).some(k => k.startsWith('x-fp-bff'))) failures.push('unexpected direct request')
        }
        return route.fulfill({ headers, status: url.pathname.includes('/auth/') ? 401 : 200, json: fixture(url.pathname) })
      }
      return url.origin === origin ? route.continue() : route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(7000)
    page.on('pageerror', error => failures.push(error.message))
    page.on('console', event => { if (/hydration.*mismatch/i.test(event.text())) failures.push(event.text()) })
    await page.addInitScript(choice => sessionStorage.setItem('fp.bff.mode', choice), mode)
    await page.goto(origin + '/recent')
    await page.getByRole('link', { name: item.title, exact: true }).first().click()
    await page.getByText(text, { exact: true }).first().waitFor()
    await page.waitForURL(origin + '/article/10')
    assert.equal(await page.evaluate(() => sessionStorage.getItem('fp.bff.mode')), mode)
    const expected = mode === 'direct' || mode === 'aggregate' && busy ? 'direct ' : 'bff '
    assert.deepEqual(reads.sort(), [expected + article, expected + article + '/comments'])
    if (mode === 'aggregate') assert.deepEqual(via, [[pair, '1']])
    if (mode === 'gateway') assert.deepEqual(via.sort(), [[article, undefined], [article + '/comments', undefined]].sort())
    if (mode === 'direct') assert.deepEqual(via, [])
    await context.close()
    console.log('PASS Chrome SSR → article', mode, busy ? 'busy' : 'idle', expected.trim())
  }
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
  server.close()
}
