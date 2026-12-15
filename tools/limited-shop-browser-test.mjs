// 仅从本机开发服务读取真实前端模块和公开素材。认证、积分、商城和所有写入均为隔离夹具。
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const server = 'http://127.0.0.1:5173'
const html = await readFile('index.html', 'utf8')
const browser = await chromium.launch({ channel: 'chrome' })
const headers = {
  'access-control-allow-origin': server,
  'access-control-allow-credentials': 'true',
  'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
  'access-control-allow-headers': 'authorization,content-type,idempotency-key',
}

async function verify(width, guest = false) {
  const phone = width < 600
  const stillOnly = width === 320 || width === 390
  const context = await browser.newContext({
    viewport: { width, height: phone ? 844 : 900 }, locale: 'zh-CN', reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    serviceWorkers: 'block', isMobile: phone, hasTouch: phone,
  })
  if (width === 320) await context.addInitScript(() => Object.defineProperty(navigator.connection, 'saveData', { get: () => true }))
  const list = [['night-voyage', '夜航', 10000, 90], ['aquarium', '海底藏馆', 20000, 90],
    ['moonrise', '月下鲸跃', 50000, 0], ['lighthouse', '灯塔互助专场', 100000, 7]]
    .map(([productId, name, price, days]) => ({ productId, name, price, days, owned: false, equipped: false, revision: 1, expiresAt: 0 }))
  const now = Date.now()
  const orders = new Map(), writes = [], records = [], errors = [], assets = []
  let balance = 250000, lighthouse = null, skipRead = false, reads = 0
  const account = { id: '111', userName: 'reader', userNickname: '小满', userAvatarURL: '/images/user-thumbnail.png', needBindPhone: false }
  await context.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    const ok = data => route.fulfill({ headers, json: { code: 0, data } })
    const fail = (status, code = 'temporarily_unavailable') => route.fulfill({ headers, status, json: { code, msg: '暂时无法读取' } })
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    if (req.isNavigationRequest() && url.origin === server) return route.fulfill({ contentType: 'text/html', body: html })
    if (url.origin === server && req.method() === 'GET' && (path === '/logo.png' || /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\//.test(path))) {
      if (path.startsWith('/images/limited/')) assets.push(path)
      return route.continue()
    }
    if (!path.startsWith('/api/v3/')) return route.abort()
    if (path === '/api/v3/auth/refresh') return guest ? fail(401) : ok({ accessToken: 'limited-fixture' })
    if (path === '/api/v3/auth/session') return ok({ linked: !guest, revision: null, userId: guest ? null : '111' })
    if (path === '/api/v3/me') return guest ? fail(401) : ok({ ...account, userPoint: balance })
    if (path === '/api/v3/me/messages/unread-count') return ok({ count: 0 })
    if (path === '/api/v3/me/points') return ok({
      list: records, pagination: { p: 1, size: 20, total: records.length, pageCount: records.length ? 1 : 0 },
    })
    if (path === '/api/v3/me/point-rewards') return ok({
      days: ['20261214', '20261213', '20261212'].map(date => ({ date, amount: 0, claimable: false, claimed: false })),
      newcomer: { eligible: false, activeDays: 0, earned: 0, total: 0, steps: [] },
      professionWeek: { weekStart: '2026-12-14', weekEnd: '2026-12-20', days: 2, target: 3, amount: 100, granted: false },
    })
    if (path === '/api/v3/appearance-shop') return ok({ list: [] })
    if (path === '/api/v3/me/appearance-items') return ok({ list: [], mountId: '', serverNow: now, balance })
    if (path === '/api/v3/me/chat-appearance') return ok({ frameId: 'none', bubbleId: 'classic', version: 1 })
    if (path === '/api/v3/community/lighthouse') return ok({ serverNow: now, lighthouse })
    if (path === '/api/v3/me/limited-shop') {
      reads++
      if (skipRead) { skipRead = false; return fail(503) }
      return ok({ serverNow: now, balance, lighthouse, list })
    }
    if (path === '/api/v3/me/limited-purchases' || path === '/api/v3/me/limited-equipment') {
      const body = req.postDataJSON(), key = req.headers()['idempotency-key']
      const buy = path.endsWith('purchases'), item = list.find(p => p.productId === body.productId)
      assert.equal(req.headers().authorization, 'Bearer limited-fixture')
      assert.ok(key && item)
      assert.equal(req.method(), buy ? 'POST' : 'PUT')
      writes.push({ key, path, body })
      if (orders.has(key)) return ok(orders.get(key))
      if (!buy) {
        assert.ok(item.owned && item.productId !== 'lighthouse')
        assert.deepEqual(body, { productId: item.productId, equipped: !item.equipped })
        item.equipped = body.equipped
        return ok(body)
      }
      assert.deepEqual(body, { productId: item.productId, revision: 1 })
      assert.ok(!['moonrise', 'lighthouse'].includes(item.productId) || !item.owned)
      if (item.productId === 'night-voyage' && item.owned) skipRead = true
      if (item.productId === 'moonrise' || item.productId === 'lighthouse') item.equipped = true
      item.owned = true
      if (item.days) item.expiresAt = Math.max(now, item.expiresAt) + item.days * 86400000
      if (item.productId === 'lighthouse') lighthouse = { userId: '111', userName: 'reader', userNickname: '小满', expiresAt: item.expiresAt }
      balance -= item.price
      records.unshift({ time: now, amount: item.price, operation: '-', balance, type: 1, displayType: '外观', descriptionHtml: item.name })
      orders.set(key, { id: String(orders.size + 1), productId: item.productId, paidPoints: item.price, expiresAt: item.expiresAt })
      // 扣款后响应中断，恢复时按键重放。若客户端换键会被计为第二笔购买。
      return item.productId === 'aquarium' ? route.abort('connectionreset') : ok(orders.get(key))
    }
    return fail(404)
  })

  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  const shop = page.getByRole('dialog', { name: '深海鎏金', exact: true })
  const shortcuts = page.getByRole('navigation', { name: '积分互助与消费' })
  const stage = shop.locator('.stage')
  const close = async () => {
    await shop.getByRole('button', { name: '关闭' }).click()
    await shop.waitFor({ state: 'hidden' })
  }
  async function display(id) {
    await shop.locator('[data-limited-product="' + id + '"]').click()
    await stage.locator('img.art-still').evaluate(image => image.decode())
    assert.ok(await shop.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    if (process.env.LIMITED_SCREENSHOTS) await shop.screenshot({ path: '/tmp/limited-' + width + '-' + id + '.png' })
  }
  async function confirm(action, cancel = false) {
    await shop.locator('[data-limited-buy]').click()
    const dialog = page.getByRole('dialog', { name: '确认' + action })
    await dialog.getByText(/本次扣除/).waitFor()
    assert.equal(await dialog.locator('button:focus').innerText(), '取消')
    await dialog.getByRole('button', { name: cancel ? '取消' : '确认' + action, exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
  }
  async function wear(action, opposite) {
    await shop.getByRole('button', { name: action, exact: true }).click()
    await shop.getByRole('button', { name: opposite, exact: true }).waitFor()
  }
  try {
    await page.goto(server + '/points', { waitUntil: 'domcontentloaded' })
    if (guest) {
      await page.waitForURL('**/login**')
      assert.equal(reads, 0)
      assert.equal(assets.length, 0)
      return
    }
    await shortcuts.getByRole('button', { name: /挑头像框/ }).click()
    await page.locator('.shop-tabs button[aria-pressed=true]').filter({ hasText: '头像框' }).waitFor()
    await page.locator('.shop-tabs').getByRole('button', { name: '深海鎏金' }).click()
    await page.locator('.shop-tabs').waitFor({ state: 'hidden' })
    await display('night-voyage')
    assert.ok(assets.every(asset => asset.includes('/a-')))
    if (stillOnly) assert.equal(await stage.locator('.motion').count(), 0)
    else {
      await stage.getByRole('button', { name: '暂停动效' }).click()
      await stage.locator('.art-light').waitFor({ state: 'detached' })
      await stage.getByRole('button', { name: '播放动效' }).click()
      await stage.locator('.art-light').waitFor()
    }
    await confirm('购买', true)
    assert.equal(writes.length, 0)
    await confirm('购买')
    await wear('佩戴', '卸下')
    await confirm('续期')
    await shop.getByRole('button', { name: '重新读取' }).click()
    await wear('卸下', '佩戴')
    assert.equal(list[0].expiresAt, now + 180 * 86400000)
    assert.equal(orders.size, 2)
    await display('aquarium')
    await confirm('购买')
    await shop.getByRole('button', { name: '恢复原操作' }).waitFor()
    const nav = path => page.evaluate(p => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(p), path)
    await nav('/games')
    await shop.waitFor({ state: 'hidden' })
    await nav('/points')
    await shortcuts.getByRole('button', { name: /核对原操作/ }).click()
    await shop.getByRole('button', { name: '恢复原操作' }).click()
    await wear('佩戴', '卸下')
    assert.deepEqual(writes[4], writes[5])
    assert.equal(orders.size, 3)
    await display('moonrise')
    await confirm('购买')
    await wear('隐藏', '展示')
    await wear('展示', '隐藏')
    assert.equal(await shop.locator('[data-limited-buy]').count(), 0)
    await close()
    const beacon = page.getByRole('region', { name: '灯塔互助专场' })
    await beacon.getByRole('button', { name: '赞助灯塔' }).click()
    await display('lighthouse')
    await confirm('赞助')
    await shop.getByText(/本期已有人赞助/).waitFor()
    assert.equal(await shop.locator('[data-limited-buy]').count(), 0)
    assert.equal(await shop.getByRole('button', { name: '佩戴' }).count(), 0)
    await close()
    await beacon.getByRole('link', { name: '小满' }).waitFor()
    await page.locator('.record-desc').first().filter({ hasText: '灯塔互助专场' }).waitFor()
    assert.equal(await page.locator('.balance-value strong').innerText(), '60,000')
    assert.equal(await page.locator('.record-item').count(), 5)
    assert.equal(orders.size, 5)
    assert.equal(writes.length, 11)
    assert.equal(new Set(writes.map(w => w.key)).size, 10)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    assert.equal(assets.some(a => a.endsWith('.mp4')), !stillOnly)
    assert.equal(assets.some(a => a.endsWith('.svg')), !stillOnly)
    assert.deepEqual(errors, [])
    if (process.env.LIMITED_SCREENSHOTS) await page.locator('.points-view').screenshot({ path: '/tmp/limited-' + width + '-points.png' })
    console.log('PASS 限定外观 ' + width + 'px 购买、续期、佩戴、切页恢复、互助和账本刷新')
  } catch (error) {
    console.log((await page.locator('body').innerText()).slice(-430), errors)
    throw error
  } finally { await context.close() }
}
try {
  await verify(1280)
  await verify(430)
  await verify(390)
  await verify(320)
  await verify(390, true)
  console.log('PASS 游客无私有读取，未加载限定素材')
} finally { await browser.close() }
