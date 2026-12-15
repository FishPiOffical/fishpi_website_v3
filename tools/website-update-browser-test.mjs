// 使用真实的生产 SSR、Vue 和 Service Worker，测试服务器只切换本地发布文件。
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sirv from 'sirv'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')

const read = path => readFile('dist/client/' + path, 'utf8')
const second = JSON.parse(await read('__fp/version.json'))
const html = await read('index.html')
const sw = await read('sw.js')
assert.ok(sw.includes(second.id) && html.includes('name="fp-release" content="' + second.id + '"'))
const url = '/agreement?p=2'
const originalFetch = globalThis.fetch
globalThis.fetch = async () => { throw new Error('SSR 测试不访问外部数据') }
const { render } = await import('../dist/server/entry-server.js')
const { appHtml, payload } = await render(url)
globalThis.fetch = originalFetch
const documentHtml = html.replace('<div id="app"></div>', '<div id="app">' + appHtml + '</div>')
  .replace('<script id="__INITIAL_STATE__" type="application/json">{}</script>',
    '<script id="__INITIAL_STATE__" type="application/json">' + JSON.stringify(payload).replaceAll('<', '\\u003c') + '</script>')
const first = { id: 'abcdef0123456789', version: '2026.12.14.1', changes: ['上一个版本。'] }
const third = { id: 'fedcba9876543210', version: '2026.12.16.2', changes: ['新版已补充更新说明。'] }
let release = first, fail = false, delay = 0
const headers = []
const assets = sirv('dist/client', { extensions: [] })
const server = createServer((req, res) => {
  res.setHeader('cache-control', 'no-store')
  if (req.url === '/sw.js') {
    res.setHeader('content-type', 'application/javascript')
    return res.end(sw.replace(second.id, release.id))
  }
  if (req.url === '/__fp/version.json') {
    headers.push(req.headers)
    res.setHeader('content-type', 'application/json')
    if (fail) res.statusCode = 503
    const body = JSON.stringify(release)
    return setTimeout(() => res.end(body), delay)
  }
  if (req.url === url) {
    res.setHeader('content-type', 'text/html;charset=utf-8')
    return res.end(documentHtml.replace(second.id, release.id))
  }
  assets(req, res)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ channel: 'chrome' })
const failures = []
async function context(block = false) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 },
    locale: 'zh-CN', serviceWorkers: block ? 'block' : 'allow' })
  await ctx.addCookies([{ name: 'fixture', value: 'local-only', url: origin }])
  await ctx.routeWebSocket(/.*/, ws => ws.close())
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url())
    if (u.pathname.startsWith('/api/')) {
      const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
        'access-control-allow-methods': 'POST,GET,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
      return route.fulfill({ headers, status: u.pathname.includes('/auth/') ? 401 : 404, json: { code: 'unavailable' } })
    }
    return u.origin === origin ? route.continue() : route.abort()
  })
  ctx.on('page', p => {
    p.setDefaultTimeout(9000)
    p.on('pageerror', e => failures.push(e.message))
    p.on('console', msg => { if (/hydration.*mismatch/i.test(msg.text())) failures.push(msg.text()) })
  })
  return ctx
}
const inspect = page => page.evaluate(() => window.dispatchEvent(new Event('online')))
const tag = page => page.locator('meta[name=fp-release]').getAttribute('content')
const dialog = page => page.locator('dialog.website-update')
const show = page => page.getByRole('button', { name: '有更新' }).click()
const accept = page => page.getByRole('button', { name: '立即更新' }).click()
async function open(ctx) {
  const page = await ctx.newPage()
  await Promise.all([page.waitForResponse(origin + '/__fp/version.json'), page.goto(origin + url + '#keep')])
  await page.waitForSelector('.nav-tabs')
  assert.equal(await page.locator('[data-site-navigation]').count(), 1)
  return page
}
try {
  const ctx = await context()
  const a = await open(ctx)
  await a.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  assert.equal(await dialog(a).count(), 0)
  // 另一个标签页使用旧控制器且有输入，测试激活新控制器时不会跟随刷新。
  const b = await open(ctx)
  const search = b.getByRole('textbox', { name: '搜索', exact: true })
  await search.fill('保留本页输入')
  await a.bringToFront()
  release = second
  await a.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update() })
  await dialog(a).waitFor()
  assert.ok((await dialog(a).innerText()).includes(second.version))
  assert.deepEqual(await dialog(a).locator('li').allTextContents(), second.changes)
  await a.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
  const output = process.env.UPDATE_OUTPUT
  if (output) await mkdir(output, { recursive: true })
  for (const width of [1440, 1024, 820, 768, 390, 320]) {
    await a.setViewportSize({ width, height: width > 820 ? 900 : 844 })
    if (width === 390) await a.evaluate(() => document.documentElement.dataset.theme = 'classic-dark')
    const fits = await dialog(a).evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().left >= 0
      && el.getBoundingClientRect().right <= innerWidth && el.getBoundingClientRect().bottom <= innerHeight)
    assert.ok(fits, '弹窗宽度 ' + width)
    if (output) {
      await a.screenshot({ animations: 'disabled', path: join(output, 'update-' + width + '.png') })
      await dialog(a).screenshot({ animations: 'disabled', path: join(output, 'dialog-' + width + '.png') })
    }
  }
  await a.keyboard.press('Escape')
  await dialog(a).waitFor({ state: 'hidden' })
  await Promise.all([a.waitForResponse(origin + '/__fp/version.json'), inspect(a)])
  assert.equal(await dialog(a).isVisible(), false)
  await show(a)
  await a.getByRole('button', { name: '稍后再说' }).click()
  await show(a)
  await a.evaluate(() => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value['v3-finance'] = { transferPending: {} } })
  await accept(a)
  assert.match(await dialog(a).innerText(), /核对.*转账/)
  await a.evaluate(() => { delete document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value['v3-finance'] })
  fail = true
  await accept(a)
  await dialog(a).getByText(/检查网络/).waitFor()
  assert.equal(await tag(a), first.id)
  fail = false
  delay = 300
  await accept(a)
  await a.keyboard.press('Escape')
  await a.waitForTimeout(400)
  assert.equal(await tag(a), first.id)
  delay = 0
  await show(a)
  await Promise.all([a.waitForEvent('load'), accept(a)])
  assert.equal(await tag(a), second.id)
  assert.ok(a.url().endsWith(url + '#keep'))
  assert.equal(await dialog(a).count(), 0)
  await b.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration())?.waiting)
  assert.equal(await tag(b), first.id)
  assert.equal(await search.inputValue(), '保留本页输入')
  await b.bringToFront()
  await inspect(b)
  await b.getByRole('button', { name: '有更新' }).waitFor()
  assert.equal(await dialog(b).isVisible(), false)
  assert.ok(await search.evaluate(el => document.activeElement === el))
  assert.deepEqual(await b.evaluate(() => caches.keys()), [])
  await ctx.close()

  // 受限浏览器仍按同源清单提示。坏清单、连续发布与回滚都不误刷新。
  release = first
  const fallback = await context(true)
  const c = await open(fallback)
  release = { ...second, changes: ['<img onerror=alert(1)>'] }
  await Promise.all([c.waitForResponse(origin + '/__fp/version.json'), inspect(c)])
  assert.equal(await dialog(c).count(), 0)
  release = second
  await inspect(c)
  await dialog(c).waitFor()
  release = third
  await accept(c)
  await dialog(c).getByText(/2026\.12\.16\.2/).waitFor()
  assert.equal(await tag(c), first.id)
  release = first
  await accept(c)
  await dialog(c).waitFor({ state: 'detached' })
  assert.equal(await tag(c), first.id)
  await fallback.close()
  assert.ok(headers.length > 0 && headers.every(h => !h.cookie && !h.authorization && !h.referer))
  assert.deepEqual(failures, [])
  console.log('PASS 生产 SSR、新旧 Worker 切换、6 种宽度、延后、交易保护、取消与重试、多标签、无 Worker、清单校验与回滚')
} finally {
  await browser.close()
  server.close()
}
