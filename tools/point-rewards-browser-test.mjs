// 只从本机开发服务加载静态模块，业务接口、HTML、WebSocket 均在隔离上下文内模拟。
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const server = 'http://127.0.0.1:5173'
const html = await readFile('index.html', 'utf8')
const browser = await chromium.launch({ channel: 'chrome' })
const headers = { 'access-control-allow-origin': server, 'access-control-allow-credentials': 'true',
  'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type,idempotency-key' }

async function verify(width, guest = false) {
  const phone = width < 600
  const context = await browser.newContext({ viewport: { width, height: 850 }, locale: 'zh-CN', reducedMotion: 'reduce',
    serviceWorkers: 'block', isMobile: phone, hasTouch: phone })
  const calls = [], errors = []
  let yesterday = false, points = 112, reads = 0, failStatus = false, received = false
  await context.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    const ok = data => route.fulfill({ headers, json: { code: 0, data } })
    const fail = status => route.fulfill({ headers, status, json: { code: 'temporarily_unavailable', msg: '暂时无法读取' } })
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    if (req.isNavigationRequest() && url.origin === server) return route.fulfill({ contentType: 'text/html', body: html })
    if (url.origin === server && req.method() === 'GET' && (path === '/logo.png' || /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\//.test(path))) return route.continue()
    if (!path.startsWith('/api/v3/')) return route.abort()
    if (path === '/api/v3/auth/refresh') return guest ? fail(401) : ok({ accessToken: 'points-fixture' })
    if (path === '/api/v3/auth/session') return ok({ linked: !guest, revision: null, userId: guest ? null : '111' })
    if (path === '/api/v3/me') return guest ? fail(401) : ok({ id: '111', userName: 'reader', userNickname: '小满', userPoint: points, needBindPhone: false })
    if (path === '/api/v3/me/messages/unread-count') return ok({ count: 0 })
    if (path === '/api/v3/me/points') return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
    if (path === '/api/v3/me/activity/yesterday-reward' && req.method() === 'POST') {
      assert.deepEqual(req.postDataJSON(), { expectedDate: '20261214' })
      assert.ok(req.headers()['idempotency-key'])
      yesterday = true
      points += 100
      return ok({ date: '20261214', amount: 100, claimed: true })
    }
    if (path === '/api/v3/me/point-rewards') {
      reads++
      if (failStatus) return fail(503)
      const steps = ['registration', 'profile', 'comment', 'article', 'active3', 'active7'].map((code, i) =>
        ({ code, amount: [100, 50, 50, 100, 100, 100][i], completed: i < 2, granted: i < 2 }))
      return ok({ days: [
        { date: '20261214', amount: 100, claimed: yesterday, claimable: !yesterday, ...(!yesterday && { score: 100, percent: 100 }) },
        { date: '20261213', amount: 45, claimed: received, claimable: !received, ...(!received && { score: 60, percent: 75 }) },
        { date: '20261212', amount: 0, claimed: false, claimable: false },
      ], newcomer: { eligible: true, activeDays: 2, earned: 150, total: 500, steps },
      professionMonth: { month: '2026-12', earned: 5000, limit: 5000 },
      professionWeek: { weekStart: '2026-12-14', weekEnd: '2026-12-20', days: 2, target: 3, amount: 100, granted: false } })
    }
    if (path === '/api/v3/me/point-rewards/claim') {
      calls.push([req.method(), req.headers().authorization, req.headers()['idempotency-key'], req.postDataJSON()])
      if (calls.length === 1) { received = true; points += 45; return route.abort('connectionreset') }
      failStatus = true
      return ok({ date: '20261213', amount: 45, claimed: true })
    }
    return fail(404)
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  try {
    await page.goto(server + '/points', { waitUntil: 'domcontentloaded' })
    const panel = page.locator('.points-view .rewards')
    if (guest) {
      await page.waitForURL('**/login**')
      assert.equal(reads, 0)
      assert.equal(await panel.count(), 0)
      return
    }
    await panel.getByText('60 活跃分 × 75%').waitFor()
    await panel.getByText(/2026-12 已获 5,000 积分/).waitFor()
    await panel.getByText('活跃分怎么换积分？').click()
    assert.equal(await panel.locator('.exchange li').count(), 6)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    await panel.getByText('活跃分怎么换积分？').click()
    await panel.locator('summary').filter({ hasText: '新人奖励' }).click()
    await panel.getByText('首次有效评论').waitFor()
    assert.equal(await panel.locator('.day').count(), 3)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    if (process.env.POINT_SCREENSHOTS) await panel.screenshot({ path: '/tmp/rewards-' + width + '.png' })
    await panel.getByRole('button', { name: /领取 12 月 13 日/ }).click()
    await panel.getByText(/领取结果待确认/).waitFor()
    const nav = path => page.evaluate(p => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(p), path)
    await nav('/games')
    await nav('/points')
    await panel.getByRole('button', { name: /核对 12 月 13 日/ }).click()
    await panel.getByText(/已领取 45 积分/).waitFor()
    await panel.getByRole('button', { name: '重试读取' }).waitFor()
    failStatus = false
    await panel.getByRole('button', { name: '重试读取' }).click()
    await panel.locator('.day').first().waitFor()
    await panel.getByRole('button', { name: /领取 12 月 14 日/ }).click()
    await panel.getByText(/已领取 100 积分/).waitFor()
    await panel.locator('.day').first().waitFor()
    assert.equal(await panel.locator('.day button').count(), 0)
    assert.equal(await panel.locator('.quote').count(), 0)
    await panel.getByText('45 积分', { exact: true }).waitFor()
    assert.equal(await page.locator('.balance-value strong').innerText(), '257')
    assert.equal(calls.length, 2)
    assert.deepEqual(calls[0], calls[1])
    assert.ok(calls[0][2])
    assert.deepEqual(calls[0], ['POST', 'Bearer points-fixture', calls[0][2], { date: '20261213' }])
    const shortcuts = page.getByRole('navigation', { name: '积分互助与消费' })
    for (const [label, path] of [['回答问题', '/qna'], ['悬赏提问', '/post?type=5'], ['体验 VIP1', '/vips']]) {
      assert.equal(await shortcuts.getByRole('link', { name: new RegExp(label) }).getAttribute('href'), path)
    }
    assert.ok(await shortcuts.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    await shortcuts.getByRole('button', { name: /挑头像框/ }).click()
    await page.locator('.shop-tabs button[aria-pressed=true]').filter({ hasText: '头像框' }).waitFor()
    assert.deepEqual(errors, [])
  } catch (error) {
    console.log((await page.locator('body').innerText()).slice(0, 350), errors)
    throw error
  } finally { await context.close() }
}
try {
  await verify(1280)
  await verify(390)
  await verify(390, true)
  console.log('PASS 积分页桌面与移动布局、游客隔离、跨页原键恢复、成功后只重试读取')
} finally { await browser.close() }
