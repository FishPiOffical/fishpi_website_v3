import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = new URL(process.env.FISHPI_TEST_ORIGIN || 'http://127.0.0.1:5173')
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), '只在本机开发服务器运行')
const market = 'https://ext.adventext.fun'
const alice = '8900000000000000001', bob = '8900000000000000002', missing = '8900000000000000003'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
await context.addInitScript(() => performance.setResourceTimingBufferSize(8192))
const page = await context.newPage()
page.setDefaultTimeout(12_000)
const modules = []
const forbidden = []
let actor = '', tokenVersion = 0, documents = 0, holdLogout, holdModule, pendingModule
let themeSelection = 'original'
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }

// The browser runs the site's real AppShell, router, auth store and module imports.
// Only the external marketplace and its two signed-in users are fixtures.
function marketModule(id) {
  return `export function createWebHost({ userId, signal }) {
    if (userId !== ${JSON.stringify(id)} || signal.aborted) throw new Error('wrong identity')
    let ran = false, disposed = false
    const theme = document.createElement('style')
    theme.dataset.testOwner = userId
    theme.textContent = 'html { --market-example: installed; --market-selection: ${themeSelection} }'
    let badge
    return {
      hadScripts: () => ran,
      update(href) {
        if (disposed || signal.aborted) throw new Error('updated stale host')
        const url = new URL(href)
        if (ran && url.pathname !== '/games') return 'reload'
        document.documentElement.dataset.marketLocation = url.pathname + url.search + url.hash
        if (['/games','/download'].includes(url.pathname)) document.head.append(theme)
        else theme.remove()
        if (url.pathname === '/games' && userId === ${JSON.stringify(alice)} && !ran) {
          ran = true
          badge = document.createElement('aside')
          badge.dataset.testExtension = userId
          badge.textContent = '已启用的演示扩展'
          document.body.append(badge)
        }
        return 'ready'
      },
      dispose() {
        disposed = true
        theme.remove()
        badge?.remove()
        delete document.documentElement.dataset.marketLocation
      }
    }
  }`
}

await context.routeWebSocket('**/*', socket => socket.close())
await context.route('**/*', async intercepted => {
  const request = intercepted.request(), url = new URL(request.url())
  if (url.pathname === '/getApiKeyInWeb' || url.pathname.endsWith('/loader.js')) forbidden.push(url.pathname)
  if (url.origin === market) {
    const id = /^\/api\/items\/(\d+)\/web-v3\.js$/.exec(url.pathname)?.[1]
    if (!id || url.search) { forbidden.push(url.href); return intercepted.abort() }
    modules.push({ id, headers: await request.allHeaders() })
    if (holdModule) { pendingModule = holdModule; await holdModule.promise }
    return intercepted.fulfill({ status: id === missing ? 404 : 200, contentType:'text/javascript',
      headers:{'Access-Control-Allow-Origin':'*', 'Cache-Control':'no-store'}, body:id === missing ? '' : marketModule(id) })
  }
  if (url.pathname.startsWith('/api/')) {
    if (!url.pathname.startsWith('/api/v3/')) { forbidden.push(url.pathname); return intercepted.abort() }
    const ok = data => intercepted.fulfill({ json: {code:0, data} })
    switch (url.pathname) {
      case '/api/v3/auth/login':
        actor = request.postDataJSON().nameOrEmail
        assert.ok([alice, bob, missing].includes(actor))
        return ok({accessToken:'fixture-' + ++tokenVersion})
      case '/api/v3/auth/refresh':
        return actor ? ok({accessToken:'fixture-' + ++tokenVersion}) : intercepted.fulfill({status:401,json:{code:401}})
      case '/api/v3/auth/session': return ok({userId:actor || null,revision:null,linked:true})
      case '/api/v3/auth/logout':
        if (holdLogout) await holdLogout.promise
        actor = ''
        return ok({})
      case '/api/v3/me': return ok({id:actor,userName:'fixture',userNickname:'本地试玩'})
      case '/api/v3/me/membership': return ok({active:false})
      default: return intercepted.fulfill({status:404,json:{code:404,msg:'unrelated fixture'}})
    }
  }
  if (url.origin !== base.origin) return intercepted.abort()
  if (request.resourceType() === 'document') documents++
  return intercepted.continue()
})

const count = id => modules.filter(entry => entry.id === id).length
const ready = () => page.waitForFunction(() => document.querySelector('#app')?.__vue_app__?.config.globalProperties.$pinia?._s.get('auth')?.initialized)
const login = id => page.evaluate(id => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').login(id, 'local-only'), id)
const navigate = path => page.evaluate(path => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path), path)
const locationIs = path => page.waitForFunction(p => document.documentElement.dataset.marketLocation === p, path)
const hasTheme = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--market-example').trim() === 'installed')

try {
  const initial = await page.goto(new URL('/download', base).href)
  const html = await initial.text()
  assert.ok(!html.includes('/web-v3.js') && !html.includes('/my-purchases'), 'SSR 输出不能包含账号加载器或私有入口')
  await ready()
  await page.evaluate(() => new Promise(resolve => requestIdleCallback(resolve)))
  assert.deepEqual(modules, [])
  assert.ok(await page.locator('a[href="' + market + '/market"]').count())
  assert.equal(await page.locator('a[href="' + market + '/my-purchases"]').count(), 0)

  await login(alice)
  await locationIs('/download')
  assert.ok(await hasTheme())
  await page.getByRole('button', { name:/打开用户菜单/ }).click()
  const management = page.getByRole('menuitem', {name:'我的扩展'})
  assert.equal(await management.getAttribute('href'), market + '/my-purchases')
  assert.match(await management.getAttribute('rel'), /noopener/)
  await page.getByRole('button', { name:/打开用户菜单/ }).click()
  await page.evaluate(async () => {
    const entry = performance.getEntriesByType('resource').find(resource => new URL(resource.name).pathname === '/src/api/http.ts')
    const http = await import(entry.name)
    if (!await http.refreshAccessToken()) throw new Error('fixture refresh failed')
  })
  await navigate('/games')
  await page.locator('[data-test-extension]').waitFor()
  await navigate('/games?mode=test#progress')
  await locationIs('/games?mode=test#progress')
  assert.equal(await page.locator('[data-test-extension]').count(),1)
  assert.equal(count(alice),1)
  assert.equal(documents,1)
  console.log('PASS 游客与 SSR、账号菜单、同账号续期、路由与锚点，演示脚本和 CSS 已在真实页面生效')

  await navigate('/privacy')
  await page.waitForURL('**/privacy')
  await locationIs('/privacy')
  assert.equal(documents,2,'离开无法卸载的已激活脚本，应换一份干净文档')
  assert.equal(await hasTheme(), false)
  await navigate('/games')
  await page.locator('[data-test-extension]').waitFor()
  holdLogout = deferred()
  await page.evaluate(() => { void document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').logout() })
  await page.waitForFunction(() => !document.querySelector('[data-test-extension]'))
  assert.equal(await hasTheme(),false)
  assert.equal(documents,2,'退出回执未到不能提前刷新')
  const reload = page.waitForEvent('domcontentloaded')
  holdLogout.resolve()
  await reload
  await ready()
  assert.equal(documents,3)
  assert.equal(await page.locator('[data-test-extension]').count(),0)
  console.log('PASS 离开脚本适用页清理，退出等待服务器撤销后再刷新')

  holdModule = deferred()
  await login(bob)
  await expectEventually(() => !!pendingModule)
  await login(missing)
  holdModule.resolve()
  holdModule = undefined
  await expectEventually(() => count(missing) === 1)
  await navigate('/download?missing=1')
  await page.waitForURL('**/download?missing=1')
  assert.equal(await page.locator('[data-test-extension], style[data-test-owner]').count(),0)
  assert.equal(await page.locator('a[href="' + market + '/market"]').count() > 0,true)
  assert.equal(documents,3)
  console.log('PASS 旧账号迟到响应丢弃、市场 404 后照常导航')

  // Theme-only accounts can sign out and in again without replacing the document.
  // A fresh module must reflect changes made in the market since the previous login.
  const beforeBob = count(bob)
  await login(bob)
  await locationIs('/download?missing=1')
  assert.equal(count(bob), beforeBob + 1)
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--market-selection').trim()), 'original')
  await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').logout())
  assert.equal(await hasTheme(), false)
  themeSelection = 'reselected'
  await login(bob)
  await locationIs('/download?missing=1')
  assert.equal(count(bob), beforeBob + 2)
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--market-selection').trim()), 'reselected')
  assert.equal(documents,3)

  await navigate('/games')
  await login(alice)
  await page.locator('[data-test-extension]').waitFor()
  const switched = page.waitForEvent('domcontentloaded')
  await page.evaluate(id => { void document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').login(id, 'local-only') }, bob)
  await switched
  await ready()
  await locationIs('/games')
  assert.equal(await page.locator('style[data-test-owner]').getAttribute('data-test-owner'), bob)
  assert.equal(await page.locator('[data-test-extension]').count(), 0)
  assert.equal(documents,4)
  assert.deepEqual(forbidden,[])
  assert.ok(modules.every(({headers}) => !headers.authorization && !headers.cookie))
  console.log('PASS 未刷新文档再次登录读到最新主题；运行过脚本的账号直接换号后旧效果消失，市场不收本站凭据')
} finally {
  holdModule?.resolve()
  holdLogout?.resolve()
  await browser.close()
}

async function expectEventually(check) {
  for (let n=0; n<100; n++) {
    if (check()) return
    await new Promise(resolve => setTimeout(resolve,100))
  }
  assert.fail('等待夹具请求超时')
}
