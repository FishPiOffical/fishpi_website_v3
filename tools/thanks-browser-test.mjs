// 开发服务只提供本地静态模块。文章、评论、登录态和写操作全部在浏览器隔离环境内模拟。
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:5173'
const html = await readFile('index.html', 'utf8')
const browser = await chromium.launch({ channel: 'chrome' })
const list = items => ({ list: items, pagination: { p: 1, size: 20, total: items.length, pageCount: items.length ? 1 : 0 } })
const author = { id: '222', userName: 'author', userNickname: '作者', userAvatarURL: '' }
const vote = id => ({ id, vote: null, upCount: 2, downCount: 0 })
const thanks = (id, thanked = false) => ({
  id, thanked, thankCount: thanked ? 1 : 0,
  ...id === '10' ? { thankPoint: 20, thankPointOptions: [5, 10, 20, 50] }
    : { canThank: !thanked, thankPoint: id === '30' ? 0 : 15, thankPointOptions: id === '30' ? [] : [3, 5, 15] },
})
const article = {
  id: '10', title: '如何照顾家里的小鱼？', type: 5, preview: '新手请教', tags: '养鱼', viewCount: 1,
  commentCount: 2, anonymous: false, author, createdAt: 1, content: '新手请教', contentHtml: '<p>新手请教</p>',
  contentFormat: 'markdown', commentable: true, rewarded: false, rewardPoint: 0, qna: { offerPoint: 50, accepted: false },
  interactions: { vote: vote('10'), thanks: thanks('10') },
}
const comment = id => ({
  id, articleId: '10', parentId: '', contentVisible: true, anonymous: id === '30', author: id === '30' ? {} : author,
  contentHtml: '<p>按时喂食，定期换水。</p>', createdAt: 2, replyCount: 0, replies: [],
  interactions: { vote: vote(id), thanks: thanks(id), reactions: {
    targetId: id, targetType: 'comment', groupType: 'emoji', currentUserReaction: '', summary: [],
  } },
})

async function check(width) {
  const mobile = width < 600
  const context = await browser.newContext({ viewport: { width, height: 860 }, isMobile: mobile, hasTouch: mobile,
    reducedMotion: 'reduce', locale: 'zh-CN', serviceWorkers: 'block' })
  const calls = [], errors = []
  let published
  await context.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await context.route('**/*', route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type,idempotency-key' }
    const ok = data => route.fulfill({ headers, json: { code: 0, data } })
    const fail = status => route.fulfill({ headers, status, json: { code: 'fixture_error', msg: '模拟读取失败' } })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (url.origin === origin && req.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: html })
    if (url.origin === origin && req.method() === 'GET' && (path === '/logo.png' || /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\//.test(path))) return route.continue()
    if (!path.startsWith('/api/v3/')) return route.abort()
    if (path === '/api/v3/auth/refresh') return ok({ accessToken: 'thanks-fixture' })
    if (path === '/api/v3/auth/session') return ok({ linked: true, revision: null, userId: '111' })
    if (path === '/api/v3/me') return ok({ id: '111', userName: 'reader', userNickname: '读者', userPoint: 300, needBindPhone: false })
    if (path === '/api/v3/me/messages/unread-count') return ok({ count: 0 })
    if (path === '/api/v3/me/drafts') return ok(list([]))
    if (path === '/api/v3/articles' && req.method() === 'POST') {
      published = req.postDataJSON()
      return ok({ id: '10', permalink: '/article/10' })
    }
    if (path === '/api/v3/articles') return ok(list([article]))
    if (path === '/api/v3/articles/10') return ok(article)
    if (path === '/api/v3/articles/10/comments') return ok(list([comment('20'), comment('30')]))
    if (path.endsWith('/accept')) return ok({ id: path.split('/')[4], canAccept: false, accepted: false, offerPoint: 50 })
    if (path.endsWith('/thanks')) {
      const id = path.split('/')[4]
      if (req.method() !== 'POST') return ok(thanks(id, calls.some(entry => entry.id === id)))
      calls.push({ id, key: req.headers()['idempotency-key'], body: req.postDataJSON() })
      if (calls.length === 1) return fail(503)
      return ok({ id, thanked: true, interaction: thanks(id, true) })
    }
    return fail(503)
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const checkWidth = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
  try {
    await page.goto(origin + '/qna', { waitUntil: 'domcontentloaded' })
    await page.getByRole('link', { name: '悬赏提问' }).click()
    const input = page.getByLabel('悬赏积分', { exact: true })
    assert.equal(await input.inputValue(), '20')
    await button('100').click()
    assert.equal(await input.inputValue(), '100')
    await input.fill('65')
    await page.getByPlaceholder('标题', { exact: true }).fill('测试提问')
    await page.getByPlaceholder('前端,摸鱼').fill('养鱼')
    await page.locator('.writing-panel .md-fallback').fill('如何照顾小鱼？')
    await checkWidth()
    await button('发布').click()
    await button('确认提交').click()
    await page.waitForURL('**/article/10')
    assert.equal(published.type, 5)
    assert.equal(published.qnaOfferPoint, 65)
    const post = page.locator('[aria-label="文章感谢"]')
    const reply = page.locator('#comment20 [aria-label="评论感谢"]')
    const anonymous = page.locator('#comment30 [aria-label="评论感谢"]')
    assert.equal(await post.locator('select').inputValue(), '20')
    assert.equal(await reply.locator('select').inputValue(), '15')
    await anonymous.locator('.act-thanks').waitFor()
    assert.equal(await anonymous.locator('select').count(), 0)
    await checkWidth()
    await post.locator('select').selectOption('5')
    await post.locator('.act-thanks').click()
    await page.getByText(/向文章作者支付 5 积分/).waitFor()
    await button('取消').click()
    assert.equal(calls.length, 0)
    await post.locator('.act-thanks').click()
    await button('确认感谢').click()
    await button('重试本次感谢').click()
    await post.getByText(/已感谢/).waitFor()
    assert.equal(calls.length, 2)
    assert.ok(calls[0].key)
    assert.deepEqual(calls[0], calls[1])
    assert.deepEqual(calls[1].body, { thankPoint: 5 })
    await reply.locator('select').selectOption('3')
    await reply.locator('.act-thanks').click()
    await page.getByText(/向评论作者支付 3 积分/).waitFor()
    await button('确认感谢').click()
    await reply.getByText(/已感谢/).waitFor()
    assert.deepEqual(calls[2].body, { thankPoint: 3 })
    await anonymous.locator('.act-thanks').click()
    await page.getByText(/当前感谢费用为 0 积分/).waitFor()
    await button('确认感谢').click()
    await anonymous.getByText(/已感谢/).waitFor()
    assert.equal(calls[3].body, null)
    assert.equal(calls.length, 4)
    await checkWidth()
    assert.deepEqual(errors, [])
    console.log('PASS', width, '问答入口、快选、自填、感谢确认、原价恢复、匿名免转账')
  } finally {
    await context.close()
  }
}

try {
  await check(1366)
  await check(390)
} finally {
  await browser.close()
}
