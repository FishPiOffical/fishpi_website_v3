// 只读取本地开发页。隔离会话，拦截全部接口、外部图片和实时连接。
import assert from 'node:assert/strict'
import { cultivationImage } from '../src/utils/cultivationImages.ts'
import { gameScene } from '../src/utils/parkGameArt.ts'

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:5173'
const assets = new Map([
  [gameScene('yard'), 'public/images/pets/courtyard/yard.webp'],
  [cultivationImage('page-0-foot.webp'), 'public/images/cultivation/page-0-foot.webp'],
])
const now = Date.parse('2026-12-21T10:00:00+08:00')
const time = { serverNow: now, nextDay: now + 14 * 3600000 }
const town = {
  ...time, revision: 0, day: '2026-12-21', balance: 0, season: '冬', weather: 'sun',
  pinwheel: false, tune: '', souvenirs: [], recipes: [], pet: null, parking: null, mountain: null, delivery: null,
  market: { joined: false, partners: 0, recipes: [], order: '', lantern: false },
  sentToday: false, exchangedToday: false, searchedToday: false, boxSize: 3, riceCost: 2, seeds: 2, walkMinutes: 20, carMinutes: 5,
  farm: {
    revision: 2, level: 1, plots: 6, space: 20, remaining: 360, bonus: 0, dates: [now],
    preview: [null, { crop: 'scallion', plantedAt: now - 600000, readyAt: now, watered: false }, null],
    goods: ['scallion', 'lettuce', 'radish', 'tomato', 'wheat', 'rice'].map(id => ({ id, name: id, stock: 0, total: 6 })),
  },
}
const pond = {
  ...time, revision: 0, visits: false, pattern: false, spots: [], dryMs: 60000, car: null, draft: null,
  placed: '', bank: 'willow', stall: '', lamps: [], memories: [], contributions: 0,
  ferry: { nextWeek: now + 7 * 86400000, goals: [1, 2, 4], contributed: false, stage: 0, total: 0, thisWeek: 0 },
}

async function checkScene(page, selector) {
  await page.locator(selector).waitFor({ state: 'attached' })
  for (const width of [320, 390, 640, 641, 940, 941, 1440]) {
    await page.setViewportSize({ width, height: 950 })
    const issues = await page.locator('.town-scene').evaluate(async scene => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const problems = []
      const rect = scene.getBoundingClientRect()
      if (rect.width < 260 || rect.height < 240) problems.push('场景尺寸异常')
      if (document.documentElement.scrollWidth > innerWidth) problems.push('页面溢出')
      for (const button of scene.querySelectorAll('a,button:not(:disabled)')) {
        const r = button.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        if (!hit || !button.contains(hit)) problems.push(button.outerHTML.slice(0, 100))
      }
      const lotus = scene.querySelector('.lotus .plaque')
      if (lotus && lotus.getBoundingClientRect().bottom >= scene.querySelector('.pond-tabs').getBoundingClientRect().top)
        problems.push('荷丛标牌与底栏重叠')
      return problems
    })
    assert.deepEqual(issues, [], selector + ' ' + width + 'px ' + issues.join(' '))
  }
}

const engine = process.argv.includes('--webkit') ? webkit : chromium
const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
try {
  const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const problems = []
  page.on('pageerror', error => problems.push(error.message))
  await page.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (path === '/api/v3/auth/refresh') return ok({ accessToken: 'town-layout-fixture' })
    if (path === '/api/v3/auth/session') return ok({ linked: true, revision: null, userId: '1' })
    if (path === '/api/v3/me') return ok({ id: '1', userName: 'gardener', userNickname: '小满', userAvatarURL: '', userPoint: 0 })
    if (path === '/api/v3/me/town' && request.method() === 'GET') return ok(town)
    if (path === '/api/v3/me/town/pond' && request.method() === 'GET') return ok(pond)
    if (/^\/api\/v3\/me\/(town|farm)\b/.test(path)) problems.push(request.method() + ' ' + path)
    if (path.startsWith('/api/v3/')) return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
    if (assets.has(url.href)) return route.fulfill({ path: assets.get(url.href) })
    if (url.origin === origin && request.method() === 'GET' &&
      (path === '/town' || /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\//.test(path) || path === '/logo.png'))
      return route.continue()
    return route.abort()
  })
  await page.goto(origin + '/town')
  await checkScene(page, '.town-pond-entry')
  assert.equal(await page.locator('.town-beds a').count(), 3)
  assert.equal(await page.locator('.town-beds .ripe').getAttribute('href'), '/farm?from=town&plot=2')
  await page.setViewportSize({ width: 390, height: 844 })
  const tap = name => page.getByRole('button', { name, exact: true }).tap()
  await tap('第二章，池塘来信')
  await checkScene(page, '.reed.lotus')
  await page.setViewportSize({ width: 320, height: 844 })
  await tap('共建')
  await page.getByRole('heading', { name: '一起修渡口' }).waitFor()
  await tap('回小院')
  await page.locator('.town-beds').waitFor()
  assert.deepEqual(problems, [])
  console.log(engine.name(), '小院、三块菜畦、池塘标牌与触屏切换通过')
} finally {
  await browser.close()
}
