// 仅使用本地开发服务器的浏览器资源。页面、业务接口和 WebSocket 都在 Chrome 内隔离。
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:5173'
const out = process.env.ACTIVITY_OUTPUT || '/tmp/fp-activity'
const html = await readFile('index.html', 'utf8')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const progress = points => ({ points, maxPoints: 888, liveness: Math.round(points * 10000 / 888) / 100 })

async function run(width, guest = false) {
  const mobile = width < 600
  const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 960 },
    locale: 'zh-CN', reducedMotion: 'reduce', isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' })
  const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,OPTIONS', 'access-control-allow-headers': 'authorization,content-type,idempotency-key' }
  const author = { id: '540', userName: 'summer', userNickname: '小夏', userAvatarURL: '' }
  const checkin = { ...progress(60), gamePoints: 60, gameLimit: 60, streak: 12, threshold: 10, checkedIn: false }
  const views = [], errors = []
  let reads = 0, rewards = 0, refresh = 0
  await ctx.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    const ok = data => route.fulfill({ headers, json: { code: 0, data } })
    const fail = status => route.fulfill({ headers, status, json: { code: 'unavailable', msg: '隔离测试' } })
    try {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (req.isNavigationRequest() && url.origin === origin) return route.fulfill({ contentType: 'text/html', body: html })
      if (!path.startsWith('/api/v3/')) {
        if (url.origin === origin && req.method() === 'GET' && (/^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\//.test(path) || path === '/logo.png')) return route.continue()
        return route.abort()
      }
      if (path === '/api/v3/auth/refresh') { refresh++; return guest ? fail(401) : ok({ accessToken: 'activity-fixture' }) }
      if (path === '/api/v3/me') return guest ? fail(401) : ok({ id: '111', userName: 'gardener', userNickname: '小满', userAvatarURL: '', userPoint: 10, needBindPhone: false })
      if (path === '/api/v3/auth/session') return ok({ linked: !guest, revision: null, userId: guest ? null : '111' })
      if (path === '/api/v3/me/messages/unread-count') return ok({ count: 0 })
      if (path === '/api/v3/me/checkin') {
        assert.equal(req.headers().authorization, 'Bearer activity-fixture')
        reads++
        return ok(checkin)
      }
      if (path === '/api/v3/me/activity/yesterday-reward') {
        assert.equal(req.method(), 'GET')
        rewards++
        return ok({ date: '20261214', amount: 155, claimed: false, claimable: true })
      }
      if (/^\/api\/v3\/articles\/\d+$/.test(path)) {
        const id = path.split('/').at(-1)
        if (id === '606') return fail(403)
        return ok({ id, type: id === '603' ? 6 : 0, anonymous: false, author, title: '看得见的正文',
          content: '阅读测试', contentHtml: '<p>阅读测试</p>', commentable: true, statement: 0,
          preview: '', viewCount: 5, commentCount: 0, tags: '测试', createdAt: 1700000000000,
          contentFormat: 'markdown', rewardPoint: 0, rewarded: false })
      }
      if (path === '/api/v3/me/activity/article-views') {
        const { articleId } = req.postDataJSON()
        const key = req.headers()['idempotency-key']
        assert.equal(req.method(), 'POST')
        assert.equal(req.headers().authorization, 'Bearer activity-fixture')
        assert.deepEqual(req.postDataJSON(), { articleId })
        assert.ok(key)
        views.push({ articleId, key })
        if (articleId === '602') return fail(401)
        if (articleId === '603') return fail(404)
        if (articleId === '605') return route.abort('connectionreset')
        if (articleId === '607') return fail(502)
        return ok({ articleId })
      }
      if (/^\/api\/v3\/articles\/\d+\/reads$/.test(path)) return ok({ articleId: path.split('/')[4], recorded: true })
      if (path === '/api/v3/me/parking/collect') {
        assert.equal(req.headers().authorization, 'Bearer activity-fixture')
        Object.assign(checkin, { ...progress(105), checkedIn: true, gamePoints: 30 })
        return ok({ action: 'collect', amount: 16 })
      }
      if (path === '/api/v3/me/partners/hire') return fail(409)
      return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
    } catch (error) { errors.push(error); return route.abort() }
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => errors.push(error))
  const navigate = path => page.evaluate(path => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path), path)
  const card = page.locator('.activity-page .checkin-section')
  const write = action => page.evaluate(async action => {
    // Vite 热更新后模块 URL 会携带时间戳，必须复用当前页面实例及其内存身份。
    const source = performance.getEntriesByType('resource').find(resource =>
      resource.name.split('?')[0] === location.origin + '/src/api/http.ts')
    const { request } = await import(source?.name || '/src/api/http.ts')
    await request('/api/v3/me/' + action, { method: 'POST', headers: { 'Idempotency-Key': 'fixture' }, body: '{}' })
  }, action)
  const read = async (id, expected = true) => {
    await navigate('/article/' + id)
    const body = page.locator('.fp-article-prose').first()
    await body.waitFor()
    await body.scrollIntoViewIfNeeded()
    assert.match(await body.innerText(), /阅读测试/)
    if (expected) await page.waitForTimeout(1350)
  }
  try {
    await page.goto(origin + '/activity', { waitUntil: 'domcontentloaded' })
    if (guest) {
      await page.locator('.activity-page').waitFor()
      await read('601')
      assert.equal(reads + rewards + views.length, 0)
      assert.deepEqual(errors, [])
      console.log('PASS 游客不取私有活跃度，不登记阅读')
      return
    }
    await card.getByText('待签到').waitFor()
    const ring = card.getByRole('progressbar')
    assert.equal(await ring.getAttribute('aria-valuenow'), '6.76')
    assert.match(await card.innerText(), /达 10% 自动签到/)
    assert.match(await card.innerText(), /60 \/ 888/)
    await card.screenshot({ path: join(out, 'game-limit-' + width + '.png') })
    Object.assign(checkin, { ...progress(15 + 5 * 15), gamePoints: 15 })
    await card.getByRole('button', {name:'刷新签到状态'}).click()
    await card.getByText(/已达 10%，等待自动签到/).waitFor()
    assert.equal(await ring.getAttribute('aria-valuenow'), '10.14')
    assert.match(await card.innerText(), /90 \/ 888/)
    assert.match(await card.innerText(), /15 \/ 60/)
    assert.match(await card.innerText(), /155 积分/)
    assert.equal(reads, 2)
    await card.screenshot({ path: join(out, 'activity-' + width + '.png') })
    await write('partners/hire').then(() => assert.fail('模拟失败未触发'), () => {})
    await page.waitForTimeout(1000)
    assert.equal(reads, 2)
    await Promise.all([write('parking/collect'), write('parking/collect')])
    await card.getByText('已签到').waitFor()
    assert.equal(reads, 3)
    assert.equal(rewards, 2)
    assert.match(await card.innerText(), /30 \/ 60/)
    assert.equal(await ring.getAttribute('aria-valuenow'), '11.82')
    Object.assign(checkin, { ...progress(888), gamePoints: 60 })
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await card.getByText(/今日已满活/).waitFor()
    assert.equal(reads, 4)
    assert.equal(await ring.getAttribute('aria-valuenow'), '100')
    assert.match(await card.innerText(), /888 \/ 888/)
    assert.equal(await card.evaluate(el => el.scrollWidth <= el.clientWidth), true)
    await card.screenshot({ path: join(out, 'full-' + width + '.png') })
    await read('601')
    assert.deepEqual(views.map(x => x.articleId), ['601'])
    const before = refresh
    await read('602')
    assert.equal(refresh, before)
    await read('601')
    await read('603')
    await page.evaluate(() => {
      window.offlineEvents = 0
      window.addEventListener('fp:api-offline', () => window.offlineEvents++)
    })
    await read('605')
    await read('607')
    assert.equal(await page.evaluate(() => window.offlineEvents), 0)
    assert.match(await page.locator('.fp-article-prose').first().innerText(), /阅读测试/)
    await read('604', false)
    await navigate('/activity')
    await page.waitForTimeout(1200)
    assert.deepEqual(views.map(x => x.articleId), ['601', '602', '603', '605', '607'])
    assert.equal(new Set(views.map(x => x.key)).size, 5)
    assert.ok(await page.evaluate(() => [localStorage, sessionStorage].every(store =>
      !Object.values(store).some(value => /activity-fixture|settings:[a-f0-9]{32}/.test(value)))))
    assert.deepEqual(errors, [])
    console.log('PASS ' + width + ' 签到与满活、同日回焦、游戏写入合并、长短文阅读去重与失败隔离')
  } catch (error) {
    console.error((await page.locator('body').innerText()).slice(0, 600), errors)
    throw error
  } finally { await ctx.close() }
}
try {
  await run(390)
  await run(1440)
  await run(390, true)
} finally { await browser.close() }
