// npm run build 后运行。使用真实 SSR 和独立 Chrome 上下文，所有业务请求都由本机夹具响应。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { JSDOM } from 'jsdom'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:5173'
const styles = '/api/v3/membership/nickname-styles'
const version = 'a'.repeat(64)
const actor = { id: '123', userName: 'vip_123', userNickname: '彩虹测试', userAvatarURL: '/logo.png' }
const plain = { ...actor, id: '124', userName: 'plain_124', userNickname: '普通昵称' }
const other = { ...actor, id: '875906238101425532', userName: 'vip_other', userNickname: '新上榜的用户' }
const issues = []
let ssrReads = 0

function fixture(url) {
  const path = url.pathname
  const size = Number(url.searchParams.get('size') || 20)
  const pagination = { p: 1, size, total: 0, pageCount: 0 }
  if (path === '/api/v3/repeater/items') return { items: [] }
  if (path === styles) {
    const common = { version, maxAgeMs: 300_000 }
    if (url.searchParams.get('version') === version) return { ...common, unchanged: true }
    return { ...common, unchanged: false, list: [
      { userId: actor.id, configJson: '{"color":"rainbow"}' },
      { userId: other.id, configJson: '{"color":"#532ACE","bold":true}' },
    ] }
  }
  if (path.startsWith('/api/v3/rankings/')) {
    const type = path.split('/').at(-1)
    const users = size === 8 ? [actor, plain] : [actor, plain, other]
    const list = users.map((user, i) => ({
      user, rank: i + 1, score: 3 - i, metrics: { [type === 'checkin' ? 'streak' : 'minutes']: 3 - i },
    }))
    return { type, subType: '', list, pagination: { ...pagination, total: list.length, pageCount: 1 } }
  }
  if (path === '/api/v3/auth/refresh') return { accessToken: 'fixture' }
  if (path === '/api/v3/me') return { ...actor, userPoint: 100 }
  if (path === '/api/v3/me/membership') return { active: true }
  if (path === '/api/v3/me/settings/functions') return {
    listPageSize: 20, listViewMode: 0, indexRedirectURL: '', notifications: true, subscriptionEmail: true,
    keyboardShortcuts: true, autoSubscribeOnReply: true, externalLinkConfirmation: true, chatImageBlur: false,
  }
  return { list: [], pagination }
}

const slow = process.argv.includes('--slow')
const release = Promise.withResolvers()
const upstream = createServer(async (req, res) => {
  const url = new URL(req.url, origin)
  if (url.pathname === styles) {
    ssrReads++
    if (slow) await release.promise
    if (req.headers.authorization || req.headers.cookie) issues.push('SSR 样式请求带有凭据')
  }
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify({ code: 0, data: fixture(url) }))
})

function checkHtml(html) {
  const doc = new JSDOM(html).window.document
  const names = doc.querySelectorAll('.ranking-user-info .vip-nickname--rainbow')
  assert.equal(names.length, 2, '服务端 HTML 的两个排行榜均应带有彩色昵称')
  for (const name of names) assert.equal(name.textContent.trim(), actor.userNickname)
  assert.ok(!html.includes(other.id) && !/#532ace/i.test(html), '首页不应下发其他用户的样式或 ID')
}

async function checkBrowser(browser, loggedIn, width = 1440) {
  const context = await browser.newContext({
    viewport: { width, height: 960 }, serviceWorkers: 'block', timezoneId: 'Asia/Shanghai',
  })
  let reads = 0
  await context.routeWebSocket(/.*/, socket => socket.close())
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.origin === origin && req.method() === 'GET' &&
      (path === '/' || /^\/(assets|images)\//.test(path) || /^\/[\w-]+\.(png|svg|json)$/.test(path))) {
      return route.continue()
    }
    if (!path.startsWith('/api/v3/')) return route.abort()
    const headers = {
      'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
      'access-control-allow-headers': req.headers()['access-control-request-headers'] || 'authorization,content-type',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (path === '/api/v3/auth/refresh' && !loggedIn) {
      return route.fulfill({ status: 401, headers, json: { code: 'unauthorized' } })
    }
    if (path === '/api/v3/membership/styles') issues.push('浏览器仍在读取旧版私有样式')
    if (path === styles) {
      reads++
      const sent = await req.allHeaders()
      if (sent.authorization || sent.cookie) issues.push('浏览器样式请求带有凭据')
    }
    return route.fulfill({ headers, json: { code: 0, data: fixture(url) } })
  })

  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', error => issues.push(error.message))
  page.on('console', message => { if (/hydration/i.test(message.text())) issues.push(message.text()) })
  // 跨域构建时第三方 Cookie 可能被浏览器自动拦截，同时核对 fetch 的显式凭据策略。
  await page.addInitScript(path => {
    // 捕获“恢复登录时先去色、稍后再上色”的短暂回退。
    window.lostColor = false
    new MutationObserver(changes => {
      for (const { target, oldValue } of changes) {
        if (oldValue?.includes('vip-nickname--rainbow') && target.closest('.ranking-user-info') &&
          !target.classList.contains('vip-nickname--rainbow')) window.lostColor = true
      }
    }).observe(document, { subtree: true, attributeFilter: ['class'], attributeOldValue: true })
    const original = window.fetch
    window.styleCredentials = []
    window.fetch = function (input, init) {
      const url = new URL(input instanceof Request ? input.url : input, location.href)
      if (url.pathname === path) window.styleCredentials.push(new Request(input, init).credentials)
      return original.call(this, input, init)
    }
  }, styles)
  try {
    const auth = page.waitForResponse(res => new URL(res.url()).pathname === '/api/v3/auth/refresh' &&
      res.request().method() === 'POST')
    const response = await page.goto(origin, { waitUntil: 'domcontentloaded' })
    checkHtml(await response.text())
    assert.equal((await auth).status(), loggedIn ? 200 : 401)
    if (loggedIn) await page.locator('.person-name .vip-nickname--rainbow').first().waitFor()
    const names = page.locator('.ranking-user-info .vip-nickname--rainbow')
    assert.equal(await names.count(), 2)
    assert.equal(await page.locator('.ranking-user-info .vip-nickname').count(), 2, '普通用户不应加上彩色昵称')
    assert.equal(await names.first().evaluate(el => getComputedStyle(el).animationName), 'vip-name-rainbow')
    assert.equal(await page.evaluate(() => window.lostColor), false)
    assert.equal(reads, 0, '当前页的昵称应直接复用 SSR 样式')

    // 通过真实 RouterLink 进入完整榜单，避免季节性邀请弹窗遮盖链接。
    await page.locator('a[href="/top/checkin"]').first().evaluate(link => link.click())
    await page.waitForURL('**/top/checkin')
    const newcomer = page.locator('.ranking-board:not(.compact) .ranking-user-info .vip-nickname', { hasText: other.userNickname })
    await newcomer.waitFor()
    assert.equal(await newcomer.evaluate(el => getComputedStyle(el).color), 'rgb(83, 42, 206)')
    assert.equal(reads, 1, '新用户只需一次公开读取，首页子集不能当作完整快照')
    assert.deepEqual(await page.evaluate(() => window.styleCredentials), ['omit'])
    assert.deepEqual(issues, [])
    console.log('PASS', width, loggedIn ? '登录恢复' : '游客', '首屏彩色昵称、无重复读取、站内新昵称匿名补读')
  } finally {
    await context.close()
  }
}

upstream.listen(0, '127.0.0.1')
await once(upstream, 'listening')
const server = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, NODE_ENV: 'production', PORT: '5173', VITE_API_TARGET: 'http://127.0.0.1:' + upstream.address().port },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  const [ready] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(10_000) })
  assert.ok(ready.toString().includes('FishPi SSR ' + origin), '请先构建并确认 5173 端口可用')
  if (slow) {
    // 让样式请求保持未完成，内容和服务端渲染仍须按时返回。
    const first = await fetch(origin, { signal: AbortSignal.timeout(3000) })
    const html = await first.text()
    assert.equal(first.status, 200)
    assert.ok(html.includes(actor.userNickname))
    assert.ok(!html.includes('vip-nickname--rainbow'))
    assert.equal(ssrReads, 1)
    release.resolve()
    console.log('PASS 样式接口慢时首屏先展示普通昵称，晚到的响应供后续页面复用')
  }
  await Promise.all(Array.from({ length: 3 }, async () => {
    const response = await fetch(origin, { redirect: 'error', headers: { Cookie: 'localFixture=yes' } })
    assert.equal(response.status, 200)
    checkHtml(await response.text())
  }))
  assert.equal(ssrReads, 1, '并发首屏只向上游读取一次样式')
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  await checkBrowser(browser, false)
  await checkBrowser(browser, true)
  await checkBrowser(browser, false, 390)
  await checkBrowser(browser, true, 390)
  assert.equal(ssrReads, 1, '不同页面和身份复用同一份公开 SSR 快照')
  console.log('PASS SSR 并发合并、缓存复用和页面数据隔离')
} finally {
  release.resolve()
  await browser?.close()
  server.kill()
  upstream.closeAllConnections()
  upstream.close()
}
