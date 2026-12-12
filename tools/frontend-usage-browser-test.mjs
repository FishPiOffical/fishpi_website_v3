import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = new URL(process.env.FISHPI_TEST_ORIGIN || 'http://127.0.0.1:5173')
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage()
const firstDay = '2026-11-30', nextDay = '2026-12-01'
const ids = ['41001', '41002']
let user = '', receiptDate = firstDay, fail = false
const visits = []
await context.routeWebSocket('**/*', ws => ws.close())
await context.route('**/*', async route => {
  const req = route.request(), url = new URL(req.url())
  const ok = data => route.fulfill({ json: { code: 0, data } })
  if (url.pathname.startsWith('/api/v3/')) {
    switch (url.pathname) {
      case '/api/v3/auth/refresh':
        return user ? ok({ accessToken: 'fixture-' + user }) : route.fulfill({ status: 401, json: { code: 'unauthorized' } })
      case '/api/v3/auth/login':
        user = req.postDataJSON().nameOrEmail
        assert.ok(ids.includes(user))
        return ok({ accessToken: 'fixture-' + user })
      case '/api/v3/auth/logout':
        user = ''
        return ok({})
      case '/api/v3/auth/session': return ok({ linked: true, revision: null, userId: user || null })
      case '/api/v3/me': return ok({ id: user, userName: 'tester' + user })
      case '/api/v3/me/membership': return ok({ active: false })
      case '/api/v3/me/frontend-usage':
        assert.equal(req.method(), 'PUT')
        assert.equal(req.postData(), null)
        assert.equal(req.headers().authorization, 'Bearer fixture-' + user)
        assert.equal(req.headers().cookie, undefined)
        visits.push(user)
        return fail ? route.fulfill({ status: 503, body: '' }) : ok({ date: receiptDate })
      default: return route.fulfill({ status: 404, json: { code: 'not_found' } })
    }
  }
  return url.origin === base.origin ? route.continue() : route.abort()
})

const login = id => page.evaluate(id => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').login(id, 'fixture'), id)
const navigate = path => page.evaluate(path => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path), path)
const key = () => page.keyboard.press('Shift')
const visibility = state => page.evaluate(state => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}, state)
const response = () => page.waitForResponse(r => new URL(r.url()).pathname === '/api/v3/me/frontend-usage')

try {
  await page.clock.setFixedTime(new Date(firstDay + 'T23:59:20+08:00'))
  await page.goto(new URL('/agreement', base).href)
  await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__?.config.globalProperties.$pinia._s.get('auth')?.initialized)
  await key()
  assert.deepEqual(visits, [])
  await visibility('hidden')
  await login(ids[0])
  assert.deepEqual(visits, [])
  await Promise.all([response(), visibility('visible')])
  await key()
  await navigate('/privacy')
  assert.deepEqual(visits, [ids[0]])
  await page.reload()
  await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__?.config.globalProperties.$pinia._s.get('auth')?.isLoggedIn)
  await key()
  assert.deepEqual(visits, [ids[0]])

  await page.clock.setFixedTime(new Date(nextDay + 'T00:00:01+08:00'))
  receiptDate = nextDay
  fail = true
  await Promise.all([response(), key()])
  await key()
  await navigate('/agreement')
  assert.equal(new URL(page.url()).pathname, '/agreement')
  assert.deepEqual(visits, [ids[0], ids[0]])
  fail = false
  await page.clock.setFixedTime(new Date(nextDay + 'T00:01:02+08:00'))
  await Promise.all([response(), key()])
  await key()
  await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').logout())
  await Promise.all([response(), login(ids[1])])
  await navigate('/privacy')
  assert.deepEqual(visits, [ids[0], ids[0], ids[0], ids[1]])
  console.log('PASS 新版统计：游客和后台标签页、首次可见、同日切页与刷新、北京跨日、统计失败后恢复、换账号')
} finally {
  await browser.close()
}
