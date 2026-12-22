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

async function checkWalk(page, tap) {
  await tap('逛小镇')
  await page.locator('.walk-board .landscape').evaluate(img => img.decode())
  for (const width of [320, 390, 640, 660, 661, 768, 820, 940, 941, 1024, 1080, 1081, 1220, 1440]) {
    await page.setViewportSize({ width, height: 950 })
    const result = await page.locator('.walk-board').evaluate(async board => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const issues = []
      const map = board.querySelector('.world').getBoundingClientRect()
      if (map.width < 260 || Math.abs(map.width - 1.5 * map.height) > 1) issues.push('地图尺寸异常')
      if (document.documentElement.scrollWidth > innerWidth) issues.push('页面溢出')
      if (innerWidth > 660 && innerWidth <= 1080) {
        const action = board.querySelector('.interact').getBoundingClientRect()
        const marks = Array.from(board.querySelectorAll('.print'), el => el.getBoundingClientRect().top)
        if (action.left < map.right || action.bottom > map.bottom) issues.push('操作区没有与地图并排')
        if (marks.length !== 6 || new Set(marks).size !== 1) issues.push('平板印章没有排成一行')
      }
      for (const b of board.querySelectorAll('.sign,.tools button')) {
        const r = b.getBoundingClientRect()
        if (r.height < 32 || !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          issues.push(b.getAttribute('aria-label'))
      }
      return issues
    })
    assert.deepEqual(result, [], width + 'px ' + result.join(' '))
  }
  const actorX = () => page.locator('.actor').evaluate(el => parseFloat(el.style.left))
  const start = await actorX()
  await page.locator('.viewport').focus()
  await page.keyboard.press('ArrowRight')
  assert.ok(await actorX() > start, '轻点方向键也要向前走')
  // 不支持集章的旧版仍能走路和打开原入口。
  await tap('走到溪畔农场')
  assert.equal(await page.locator('.collect').count(), 0)
  await page.getByRole('button', { name: '进农场' }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  town.stamps = []
  await tap('刷新')
  await page.locator('.collect').waitFor()
  for (const [width, height] of [[568, 320], [640, 360], [667, 375], [844, 390], [932, 430]]) {
    await page.setViewportSize({ width, height })
    const missed = await page.evaluate(async () => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const issues = []
      for (const button of document.querySelectorAll('.town-path :is(a,button), .sign, .tools button, .interact button')) {
        const r = button.getBoundingClientRect()
        if (!button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          issues.push(button.getAttribute('aria-label') || button.textContent)
      }
      if (document.documentElement.scrollWidth > innerWidth) issues.push('页面溢出')
      return issues
    })
    assert.deepEqual(missed, [], width + 'px 横屏 ' + missed.join(' '))
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await tap('跟随人物')
  await page.locator('.joystick').waitFor()
  await tap('查看全景')
  await tap('看夜景')
  await page.locator('img[src$="winter-night.webp"]').evaluate(img => img.decode())
  for (const stop of ['home', 'valley', 'delivery', 'market', 'pond', 'farm']) {
    const stamp = page.locator('[data-visit="' + stop + '"]')
    await stamp.tap()
    await page.locator('[data-stop="' + stop + '"].active').waitFor()
    assert.equal(await page.locator('.trail').count(), 0, '减少动态效果时应直接到达')
    await page.locator('.collect').evaluate(b => { b.click(); b.click() })
    if (stop === 'valley') {
      await page.getByRole('button', { name: '核对原操作' }).waitFor()
      assert.equal(await page.locator('.inked').count(), 1)
      await tap('核对原操作')
    }
    await page.locator('.collect.done').waitFor()
    assert.equal(town.stamps.at(-1).stop, stop)
  }
  assert.equal(town.revision, 6)
  assert.equal(await page.locator('.inked').count(), 6)
  await page.getByRole('button', { name: '打开小镇明信片' }).waitFor()
  await tap('制作明信片')
  await tap('春')
  await tap('换白天')
  const preview = page.locator('.preview img')
  assert.deepEqual(await preview.evaluate(async img => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }), [1504, 1520])
  assert.equal(await page.locator('dialog a[download]').getAttribute('download'), '摸鱼小镇-春日.png')
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({ state: 'detached' })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await tap('走到河畔夜市')
  await page.locator('.trail').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.trail').waitFor({ state: 'detached' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tap('走到荷花渡口')
  await page.keyboard.press('Enter')
  await page.locator('.pond-board').waitFor()
  await tap('继续逛')
  await page.locator('[data-stop="pond"].active').waitFor()
}

const engine = process.argv.includes('--webkit') ? webkit : chromium
const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
try {
  const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const problems = []
  let valleyKey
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
    if (path === '/api/v3/me/town/stamp' && request.method() === 'POST' && town.stamps) {
      const body = request.postDataJSON()
      const key = request.headers()['idempotency-key']
      if (valleyKey && key === valleyKey && body.stop === 'valley' && body.revision === town.revision - 1)
        return ok({ action: 'stamp', message: '已盖章' })
      if (!key || body.revision !== town.revision || town.stamps.some(s => s.stop === body.stop))
        problems.push('未经预期的盖章请求')
      town.stamps.push({ stop: body.stop, day: town.day })
      town.revision++
      if (body.stop === 'valley') {
        valleyKey = key
        return route.fulfill({ status: 503, json: { code: 'operation_outcome_unknown', msg: '未收到盖章结果' } })
      }
      return ok({ action: 'stamp', message: '已盖章' })
    }
    if (path === '/api/v3/me/town/pond' && request.method() === 'GET') return ok(pond)
    if (/^\/api\/v3\/me\/(town|farm)\b/.test(path)) problems.push(request.method() + ' ' + path)
    if (path.startsWith('/api/v3/')) return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
    // WebKit 也会把浏览器本地合成的明信片交给路由拦截器。
    if (url.protocol === 'blob:' && url.origin === origin && request.resourceType() === 'image') return route.continue()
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
  await checkWalk(page, tap)
  assert.deepEqual(problems, [])
  console.log(engine.name(), '小院、三块菜畦、池塘、地图、盖章与明信片触屏切换通过')
} finally {
  await browser.close()
}
