import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:5173'
const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const yearbook = '/yearbook/2026'
const bookingAt = Date.parse('2026-12-13T00:00+08:00')
const opensAt = Date.parse('2026-12-31T10:00+08:00')
const endAt = Date.parse('2027-01-01T00:00+08:00')
const actor = { id: '111', userName: 'demo', userNickname: '小满', userAvatarURL: '' }
const report = {
  activeDays: 206, longestStreak: 20, checkins: 132, articles: 6, comments: 12, breezemoons: 6, reads: 88,
  reactions: 22, packetsSent: 2, petTrips: 18, parkingTrips: 33, partnerTrades: 9, cultivationDays: 48,
  repliesReceived: 40, chatDays: 75, messages: 1498, chatHour: 23,
  chatPhrases: [{ text: '下班了吗？', count: 365 }, { text: '周五吃火锅', count: 240 }],
}
const browser = await chromium.launch({ channel: 'chrome', headless: true })

async function run(initial, width) {
  const home = initial === 'available', ready = initial === 'ready', retry = initial === 'reserved'
  const context = await browser.newContext({
    viewport: { width, height: 900 }, serviceWorkers: 'block', timezoneId: 'Asia/Shanghai',
    reducedMotion: ready ? 'no-preference' : 'reduce',
  })
  const now = ready ? endAt + 60000 : bookingAt + 300000
  const errors = [], sends = [], bookings = []
  let state = initial, detailReads = 0
  const message = () => ({
    id: '333', createdAt: now, type: 'text', author: actor, client: 'Web/PC网页端',
    content: sends.at(-1).body.content, contentHtml: '<p>普通消息</p>',
  })

  // 仅私有年报入口走本机 SSR。首页和聊天室使用空壳，所有业务读写和实时订阅均隔离。
  await context.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await context.route('**/*', route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.origin !== origin) return route.abort()
    if (!path.startsWith('/api/')) {
      if (req.method() !== 'GET') return route.abort()
      if (req.isNavigationRequest()) {
        if (path === yearbook) return route.continue()
        if (path === '/' || path === '/cr') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: shell })
        return route.abort()
      }
      return /^\/(src|node_modules|@vite|@id|@fs|images|assets)\//.test(path) || path === '/logo.png'
        ? route.continue() : route.abort()
    }

    const ok = data => route.fulfill({ json: { code: 0, data } })
    switch (req.method() + ' ' + path) {
      case 'POST /api/v3/auth/refresh': return ok({ accessToken: 'fixture' })
      case 'GET /api/v3/me': return ok({ ...actor, userPoint: 20, needBindPhone: false })
      case 'GET /api/v3/me/membership': return ok({ active: false })
      case 'GET /api/v3/me/settings/functions':
        return ok({ listPageSize: 20, listViewMode: 0, indexRedirectURL: '', notifications: true, subscriptionEmail: true,
          keyboardShortcuts: true, autoSubscribeOnReply: true, externalLinkConfirmation: true, chatImageBlur: false })
      case 'GET /api/v3/me/yearbook/2026':
        bookings.push(state)
        return ok({ year: 2026, state, bookingAt, opensAt, endAt, serverTime: now, ...(ready && { report, asOf: endAt }) })
      case 'PUT /api/v3/me/yearbook/2026/reservation':
        bookings.push('PUT')
        state = 'reserved'
        return ok({ year: 2026 })
      case 'POST /api/v3/chat/messages':
        sends.push({ key: req.headers()['idempotency-key'], body: req.postDataJSON() })
        if (retry && sends.length === 1) return route.fulfill({ contentType: 'application/json', body: '{"code":0' })
        return ok({ id: '333', createdAt: now })
      case 'GET /api/v3/chat/messages/333':
        detailReads++
        return ok(message())
      case 'GET /api/v3/chat/messages':
        return ok(sends.length ? { list: [message()], nextBefore: '333', nextAfter: '333', hasMore: false }
          : { list: [], nextBefore: '', nextAfter: '', hasMore: false })
      case 'GET /api/v3/chat/topic': return ok({ text: '年度船票' })
      default: return ok({ list: [], pagination: { p: 1, size: 10, total: 0, pageCount: 0 } })
    }
  })

  const page = await context.newPage()
  page.setDefaultTimeout(25000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (/hydration (?:node|children|style|text|class|completed)/i.test(msg.text())) errors.push(msg.text()) })
  const button = name => page.getByRole('button', { name, exact: true })
  const share = button('分享到聊天室')
  const dialog = page.getByRole('dialog', { name: '分享到聊天室' })
  const preview = dialog.locator('.share-card')
  try {
    // Home 的请求队列依赖递增的时间，模拟预约日期时仍需让时钟走动。
    await page.addInitScript(now => {
      const clock = Date.now, offset = now - clock()
      Date.now = () => clock() + offset
    }, now)
    await page.goto(origin + (home ? '/' : yearbook), { waitUntil: 'domcontentloaded' })
    if (home) {
      await button('预约我的年报').waitFor()
      assert.equal(await share.count(), 0)
      await button('预约我的年报').click()
    }
    if (ready) {
      await button('翻开我的年报').click()
      const nav = page.getByRole('navigation', { name: '年报章节' })
      await nav.waitFor()
      await page.keyboard.press('ArrowRight')
      assert.equal(await nav.locator('[aria-current]').getAttribute('aria-label'), '活跃足迹')
      await page.keyboard.press('ArrowLeft')
      assert.equal(await nav.locator('[aria-current]').getAttribute('aria-label'), '初次相遇')
      // 上一帧过渡尚未结束时反复跳转，最终只保留年度名片的画布。
      for (const name of ['聊天室', '年度名片', '活跃足迹', '年度名片'])
        await nav.getByRole('button', { name, exact: true }).click()
      await page.waitForFunction(() => document.querySelectorAll('.book canvas').length === 1)
      await page.locator('.book .scene[aria-label="年度名片"] canvas').waitFor()
    }

    await share.click()
    await preview.waitFor()
    if (home) {
      await button('取消').click()
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(sends.length, 0)
      await share.click()
    }
    if (ready) {
      assert.doesNotMatch(await preview.innerText(), /下班了吗|周五吃火锅|活跃 206 天/)
      await dialog.getByRole('checkbox', { name: /口头禅/ }).check()
      await dialog.getByRole('checkbox', { name: '活跃 206 天' }).check()
      assert.match(await preview.innerText(), /下班了吗/)
      assert.match(await preview.innerText(), /活跃 206 天/)
    }
    assert.equal(sends.length, 0)
    const send = button('确认发送')
    const recover = dialog.locator('button[title="恢复本次聊天室发送"]')
    if (retry) {
      await send.click()
      await recover.waitFor()
      assert.equal(sends.length, 1)
      assert.equal(detailReads, 0)
    }
    await Promise.all([
      page.waitForResponse(origin + '/api/v3/chat/messages/333'),
      (retry ? recover : send).click(),
    ])
    await dialog.getByRole('heading', { name: '已分享到聊天室' }).waitFor()
    assert.equal(sends.length, retry ? 2 : 1)
    assert.ok(sends[0].key)
    assert.deepEqual(sends[0], sends.at(-1))
    const { content } = sends[0].body
    assert.match(content, /https:\/\/new\.fishpi\.cn\/yearbook\/2026/)
    assert.doesNotMatch(content, /demo|小满|周五吃火锅|签到领奖|发帖 6 篇/)
    assert.equal(content.includes('下班了吗'), ready)
    assert.equal(content.includes('活跃 206 天'), ready)
    if (retry) {
      await page.goto(origin + '/cr', { waitUntil: 'domcontentloaded' })
      const card = page.locator('a.share-card[href="/yearbook/2026"]')
      assert.match(await card.innerText(), /我已预约 2026 摸鱼年报/)
      const cover = card.locator('.cover img')
      await cover.scrollIntoViewIfNeeded()
      await cover.evaluate(img => img.decode())
      assert.ok(await cover.evaluate(img => img.naturalWidth > 0 && img.clientWidth > 0))
    }
    assert.equal(detailReads, 1)
    assert.deepEqual(bookings, home ? ['available', 'PUT', 'reserved'] : [initial])
    assert.deepEqual(errors, [])
    console.log('PASS 年报分享', initial, width)
  } finally {
    await context.close()
  }
}

try {
  await run('available', 390)
  await run('reserved', 1280)
  await run('ready', 1280)
} finally {
  await browser.close()
}
