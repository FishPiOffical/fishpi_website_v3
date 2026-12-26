// 只读取本地开发页。隔离会话，拦截全部接口、外部图片和实时连接。
import assert from 'node:assert/strict'
import { cultivationImage } from '../src/utils/cultivationImages.ts'
import { gameScene } from '../src/utils/parkGameArt.ts'
import { checkLights } from './helpers/pond-lights-browser.mjs'
import { checkGuide } from './helpers/town-guide-browser.mjs'
import { checkHostBrowser } from './helpers/town-host-browser.mjs'
import { checkExhibitBrowser } from './helpers/town-exhibit-browser.mjs'
import { checkShift } from './helpers/town-shift-browser.mjs'
import { checkPost } from './helpers/town-post-browser.mjs'
import { checkWindow } from './helpers/town-window-browser.mjs'
import { checkVisits } from './helpers/town-visits.mjs'
import { checkTrail } from './helpers/town-trail-browser.mjs'
import { checkHarvestTables } from './helpers/harvest-tables-browser.mjs'
import { checkPlantingControls } from './helpers/farm-planting-browser.mjs'

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:5173'
const assets = new Map([
  [gameScene('yard'), 'public/images/pets/courtyard/yard.webp'],
  ...['foot', 'pet', 'cart'].map(id => [cultivationImage('page-0-' + id + '.webp'), 'public/images/cultivation/page-0-' + id + '.webp']),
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

async function checkHarvest(page, tap) {
  // 旧服务无第三章，旧摊位和地图仍保留。这里再模拟升级后首次读取。
  await tap('走到河畔夜市')
  await page.locator('[data-stop="market"].active').waitFor()
  assert.equal(await page.getByRole('button', { name: '丰收夜市' }).count(), 0)
  town.harvest = { rounds: 0, banner: '', banners: [], pages: [], cartMs: 60000, carMs: 30000, shift: null }
  await tap('刷新')
  await tap('丰收夜市')
  await tap('生火开摊')
  await tap('甜点')
  assert.equal(await page.locator('.service .town-cta').isDisabled(), true)
  await tap('热汤')
  assert.equal(await page.locator('.flavors button:disabled').count(), 3)
  for (const [width, height] of [[320, 708], [390, 844], [568, 320], [667, 375], [844, 390], [768, 1024],
    [869, 952], [870, 952], [940, 950], [941, 950], [1024, 768], [1440, 950]]) {
    await page.setViewportSize({ width, height })
    const issues = await page.locator('.harvest-board').evaluate(async board => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      await Promise.all(Array.from(board.querySelectorAll('.scenery'), img => img.decode()))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const issues = []
      const stage = board.querySelector('.stage').getBoundingClientRect()
      const guest = board.querySelector('.visitor').getBoundingClientRect()
      const book = board.querySelector('.register').getBoundingClientRect()
      if (stage.height < 150 || stage.width < 240 || guest.width < 48 || guest.right > stage.right || guest.top < stage.top)
        issues.push('餐车或客人不在场景内')
      if (book.top + 1 < stage.bottom && book.left + 1 < stage.right) issues.push('手记挡住餐车')
      if (document.documentElement.scrollWidth > innerWidth || board.scrollWidth > board.clientWidth + 1)
        issues.push('页面横向溢出')
      for (const el of board.querySelectorAll('.sections button, .courses button, .flavors button, .town-cta')) {
        const r = el.getBoundingClientRect()
        if (r.left < book.left || r.right > book.right || r.width < 40 || r.height < 40)
          issues.push('按钮尺寸异常 ' + el.textContent)
      }
      return issues
    })
    assert.deepEqual(issues, [], width + '×' + height + ' ' + issues.join(' '))
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await tap('端上香菇清汤')
  await tap('核对原操作')
  await page.locator('.interval').waitFor()
  await tap('去挂摊旗')
  await tap('挂到餐车和小院')
  await page.locator('.hung').waitFor()
  await tap('回小院')
  await checkScene(page, '.town-flag')
  await page.setViewportSize({ width: 320, height: 800 })
  await tap('第三章，丰收夜市')
  await tap('食谱')
  assert.equal(await page.locator('.shelf button').count(), 12)
  await tap('番茄蛋花汤，未记录')
  assert.equal(await page.getByRole('link', { name: '溪畔农场', exact: true }).getAttribute('href'), '/farm?from=town&back=harvest')
  await tap('摊旗')
  await tap('收起摊旗')
  await page.locator('.hung').waitFor({ state: 'detached' })
  // 摘旗后已解锁的旗子会成为按钮内唯一的元素，不能被角标样式盖住或挡住页签。
  await page.setViewportSize({ width: 320, height: 568 })
  const lotus = page.getByRole('button', { name: '渡口白莲，已收到' })
  assert.ok(await lotus.evaluate(el => {
    const banner = el.querySelector('.harvest-banner')
    const flag = banner.getBoundingClientRect(), button = el.getBoundingClientRect()
    return flag.top >= button.top && flag.bottom <= button.bottom && flag.height > 40
      && getComputedStyle(banner).backgroundImage.includes('banners.webp')
  }), '摊旗应完整显示在自己的按钮里')
  await tap('摊前')
  await page.locator('.interval').waitFor()
  await page.setViewportSize({ width: 320, height: 800 })
  await tap('继续逛')
  await page.locator('[data-stop="market"].active').waitFor()
  assert.equal(town.harvest.pages.length, 1)
  assert.equal(town.harvest.banner, '')
  assert.equal(town.revision, 10)
}

async function checkAlbum(page, tap) {
  // 旧服务缺少字段时隐藏入口。装订前跳去其他章节只保留同一会话的排版。
  await page.goto(origin + '/town')
  await page.locator('.harvest-post').waitFor()
  assert.equal(await page.locator('.winter-post').count(), 0)
  assert.equal(await page.getByRole('button', { name: /窗前小展/ }).count(), 0)
  town.album = null
  town.window = { suppers: [], active: null, letters: [] }
  await tap('刷新')
  await tap('第四章，冬日画册')
  await tap('围巾雪兔')
  await page.getByRole('button', { name: /移动雪伙伴/ }).press('ArrowLeft')
  await tap('挑选回忆')
  await tap('去夏页')
  await tap('去池塘')
  await page.locator('.pond-board').waitFor()
  await tap('回画册')
  await tap('去秋页')
  await page.getByRole('button', { name: /香菇清汤/ }).tap()
  await tap('去落款')
  await tap('荷花渡口')
  await tap('明年，也一起逛小镇吧。')
  const desk = page.locator('.winter-desk')
  for (const [width, height] of [[320, 704], [390, 844], [568, 320], [720, 844], [721, 950], [844, 390], [1024, 768], [1440, 950]]) {
    await page.setViewportSize({ width, height })
    const issues = await desk.evaluate(async el => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const faults = []
      if (document.documentElement.scrollWidth > innerWidth || el.scrollWidth > el.clientWidth) faults.push('页面横向溢出')
      for (const b of el.querySelectorAll('button')) {
        const r = b.getBoundingClientRect()
        if (r.height < 32 || r.width < 32 || b.scrollWidth > b.clientWidth + 1 || r.left < 0 || r.right > innerWidth)
          faults.push(b.getAttribute('aria-label') || b.textContent.trim())
      }
      return faults
    })
    assert.deepEqual(issues, [], width + 'px ' + issues.join(' '))
  }
  await tap('装订画册')
  await tap('核对原操作')
  await tap('导出图片')
  const image = page.locator('dialog img')
  await image.waitFor()
  const size = await image.evaluate(async img => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight, img.src.startsWith('blob:')]
  })
  assert.equal(size[0], 1440)
  assert.ok(size[1] > size[0] && size[2])
  await tap('关闭预览')
  await page.reload()
  await tap('重新编排')
  await page.getByRole('button', { name: '取消改版' }).waitFor()
  for (const width of [320, 390, 720, 721, 806, 1081, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const clear = await desk.evaluate(el => {
      const title = document.createRange()
      title.selectNodeContents(el.querySelector('h1'))
      const avoid = [title.getBoundingClientRect(), el.querySelector('.album-ribbons').getBoundingClientRect()]
      return [...el.querySelectorAll('.desk-top > *')].every(item => {
        const box = item.getBoundingClientRect()
        return !box.width || avoid.every(b => b.right <= box.left || box.right <= b.left || b.bottom <= box.top || box.bottom <= b.top)
      })
    })
    assert.ok(clear, width + 'px 画册操作挡住标题或书签')
  }
  await tap('落款')
  assert.equal(await page.getByRole('button', { name: '保存第 2 版' }).isDisabled(), true)
  await tap('不盖')
  await tap('窗前小展')
  await page.locator('.town-window').waitFor()
  await tap('冬日画册')
  await tap('导出原版')
  await page.locator('dialog img').waitFor()
  await tap('关闭预览')
  assert.equal(await page.locator('.album-stamps [aria-pressed="true"]').innerText(), '不盖')
  await tap('保存第 2 版')
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).tap()
  await tap('取消改版')
  await page.locator('.album-index').waitFor()
  assert.equal(town.album.edition, 1)
  assert.equal(town.revision, 11)
}

const engine = process.argv.includes('--webkit') ? webkit : chromium
const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
try {
  const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' })
  // 这里按 v3 路径提供隔离数据。开发环境默认聚合请求，测试标签页单独使用直连。
  await page.addInitScript(() => sessionStorage.setItem('fp.bff.mode', 'direct'))
  const initial = structuredClone({ town, pond })
  const problems = []
  let valleyKey, serveKey, albumKey
  page.on('pageerror', error => problems.push(error.message))
  // 通知和私信留在隔离页。按约定应答，避免不断重试票据干扰整页刷新。
  await page.routeWebSocket(/.*/, socket => socket.onMessage(raw => {
    const message = JSON.parse(raw)
    if (message.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }))
    if (message.type !== 'authenticate') return
    for (const channel of ['notifications', 'messages']) {
      if (message.ticket === 'local-' + channel) socket.send(JSON.stringify({ type: 'ready', data: { channel } }))
    }
  }))
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (path === '/api/v3/realtime/tickets' || path === '/api/v3/me/messages/realtime-ticket') {
      const channel = path.endsWith('/tickets') ? 'notifications' : 'messages'
      return ok({ path: '/api/v3/realtime', ticket: 'local-' + channel, channel })
    }
    if (path === '/api/v3/auth/refresh') return ok({ accessToken: 'town-layout-fixture' })
    if (path === '/api/v3/auth/session') return ok({ linked: true, revision: null, userId: '1' })
    if (path === '/api/v3/fish-games') return ok({ list: [], pagination: { p: 1, size: 18, total: 0, pageCount: 0 } })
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
    if (path.startsWith('/api/v3/me/town/harvest-') && request.method() === 'POST' && town.harvest) {
      const action = path.split('/').at(-1)
      const body = request.postDataJSON()
      const key = request.headers()['idempotency-key']
      const h = town.harvest
      if (action === 'harvest-serve' && serveKey && key === serveKey && body.revision === town.revision - 1)
        return ok({ action, message: '已上菜' })
      if (!key || body.revision !== town.revision) problems.push('操作编号或版本不符')
      if (action === 'harvest-open' && body.car === '' && !h.shift) {
        h.shift = { openedAt: now, car: '', orders: [
          { guest: 'boat', dish: 'soup', crop: null, readyAt: now },
          { guest: 'post', dish: 'bread', crop: null, readyAt: now + 60000 },
          { guest: 'herb', dish: 'cake', crop: null, readyAt: now + 120000 },
        ] }
      } else if (action === 'harvest-serve' && body.guest === 'boat' && body.dish === 'soup' && body.crop === '' && !serveKey) {
        h.shift.orders[0].crop = ''
        h.pages.push({ guest: 'boat', dish: 'soup', crop: '', day: town.day })
        h.banners.push('boat')
        serveKey = key
        town.revision++
        return route.fulfill({ status: 503, json: { code: 'operation_outcome_unknown', msg: '上菜回执中断' } })
      } else if (action === 'harvest-banner' && body.banner === (h.banner ? '' : 'boat')) {
        h.banner = body.banner
      } else problems.push('未预期的夜市操作 ' + action)
      town.revision++
      return ok({ action, message: '已记录' })
    }
    if (path === '/api/v3/me/town/album-bind' && request.method() === 'POST') {
      const body = request.postDataJSON()
      const key = request.headers()['idempotency-key']
      const expected = { snow: 'rabbit', seat: 'pond', note: 'friends', lamp: '', lampAt: 0, recipe: 'soup',
        route: '', seal: 'pond', revision: 10 }
      if (!key || Object.keys(body).length !== Object.keys(expected).length ||
        Object.entries(expected).some(([field, v]) => body[field] !== v)) problems.push('装订内容与排版不符')
      if (!albumKey && town.album === null) {
        albumKey = key
        town.album = { edition: 1, day: town.day, snow: body.snow, seat: body.seat, note: body.note, spring: null,
          summer: null, stamp: { stop: body.seal, day: town.day },
          autumn: { recipe: body.recipe, stars: 0, guest: 'boat', day: town.day } }
        town.revision++
        return route.fulfill({ status: 503, json: { code: 'operation_outcome_unknown', msg: '装订回执中断' } })
      }
      if (key !== albumKey) problems.push('装订重试没有复用原编号')
      return ok({ action: 'album-bind', message: '已装订' })
    }
    if (path === '/api/v3/me/town/pond' && request.method() === 'GET') return ok(pond)
    if (/^\/api\/v3\/me\/(town|farm)\b/.test(path)) problems.push(request.method() + ' ' + path)
    if (path.startsWith('/api/v3/')) return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
    // WebKit 也会把浏览器本地合成的明信片交给路由拦截器。
    if (url.protocol === 'blob:' && url.origin === origin && request.resourceType() === 'image') return route.continue()
    if (assets.has(url.href)) return route.fulfill({ path: assets.get(url.href) })
    if (url.origin === origin && request.method() === 'GET' &&
      (path === '/town' || path === '/town/riddle' || path === '/farm' || path === '/__fp/version.json' || path === '/server/bff-routes.ts' || /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\//.test(path) || path === '/logo.png'))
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
  await checkTrail(page, pond, tap, checkScene)
  await checkWalk(page, tap)
  await checkHarvest(page, tap)
  await checkHarvestTables(page, town, tap)
  await checkAlbum(page, tap)
  await checkVisits(page, town, tap)
  await checkPlantingControls(page, pond, tap, town)
  await checkLights(page, tap, structuredClone(initial))
  await checkShift(page, tap, structuredClone(initial))
  await checkGuide(page, tap, structuredClone(initial))
  await checkHostBrowser(page, tap, structuredClone(initial))
  await checkExhibitBrowser(page, tap, structuredClone(initial))
  await checkPost(page, tap, structuredClone(initial))
  await checkWindow(page, tap, initial.town, initial.pond, checkScene)
  assert.deepEqual(problems, [])
  console.log(engine.name(), '小院、三块菜畦、池塘、荷塘小路、地图、盖章、小镇导游、明信片、丰收夜市、丰收换桌、冬日画册、窗前小展、两岸通邮、换班掌勺、渡口点灯、一日东家、三年小展、匿名题卡、游戏大厅直达、玩法切换、小院、农场混种、邻里种子会、老铺新传、渡口开饭、试验田、轮作和夜市常客通过')
} finally {
  await browser.close()
}
