import assert from 'node:assert/strict'
import { petCareFixture } from './pet-care-fixture.mjs'

/** 叠加在小镇触屏测试的隔离场景上，不接真实账号或外部服务。 */
export async function checkVisits(page, town, tap) {
  const { serverNow: now } = town
  const cropIds = ['scallion','lettuce','radish','tomato','wheat','rice','berry','apple','goldrice']
  const farm = {
    serverNow: now, nextDay: town.nextDay, revision: town.farm.revision, balance: 0,
    level: 1, xp: 0, startXp: 0, nextXp: 32, sales: 0, salesLimit: 360, fertilizer: 6, helpCount: 0,
    waterPercent: 10, boostPercent: 20, henReady: false, visitable: false, relief: false,
    season: town.season, weather: 'sun', tomorrow: 'rain',
    beds: [null, { ...town.farm.preview[1], xp: 5, weeded: false, fertilized: false }, null, null, null, null],
    crops: cropIds.map(id => ({ id, name: ({ scallion: '小葱', tomato: '番茄' })[id] ?? id, minutes: 10, buy: 1, sell: 2,
      xp: 5, inSeason: true, plots: 6, seeds: 6, stock: 0 })),
    tiers: [6,9,12,16,20,24].map(plots => ({ plots, level: 1, capacity: 96, price: 60, benefit: '水井' })),
  }
  const { catalog, adopted } = petCareFixture()
  const state = adopted()
  const pet = state.pet
  pet.id = '42'
  const writes = []
  const sow = Promise.withResolvers()
  let townReads = 0, farmReads = 0
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/v3/me/town' && request.method() === 'GET') townReads++
  })
  let loseHarvest = true
  await page.route(/\/api\/v3\/(me\/(farm|garden|pet)\b|pets\/catalog)/, async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (request.method() === 'GET') {
      if (path === '/api/v3/me/farm') { farmReads++; return ok(farm) }
      if (path === '/api/v3/pets/catalog') return ok(catalog)
      if (path === '/api/v3/me/pet') return ok(state)
      if (path === '/api/v3/me/garden/wallet') return ok({
        balance: 0, serverNow: now, page: Number(url.searchParams.get('p')) || 1, pageCount: 2,
        days: Array.from({ length: 7 }, (_, i) => ({ date: '2026-12-' + (i + 15), income: 0, expense: 0 })),
        sources: [], ledger: [], petRemaining: 60, weekStart: town.day, weekIncome: 0, bonusPaid: 0, bonusAvailable: 0,
      })
      return route.fallback()
    }
    writes.push({ path, body: request.postDataJSON(), key: request.headers()['idempotency-key'] })
    if (path === '/api/v3/me/farm/harvest') {
      if (loseHarvest) {
        loseHarvest = false
        farm.beds[1] = town.farm.preview[1] = null
        town.farm.dates = []
        farm.crops[0].stock = town.farm.goods[0].stock = 1
        town.farm.revision = ++farm.revision
        return route.fulfill({ status: 503, json: { code: 'operation_outcome_unknown', msg: '收获回执中断' } })
      }
      return ok({ action: 'harvest', message: '已经收获' })
    }
    if (path === '/api/v3/me/farm/sow') {
      await sow.promise
      const bed = { crop: 'scallion', plantedAt: now, readyAt: now + 600000, watered: false }
      town.farm.preview[1] = bed
      town.farm.dates = [bed.readyAt]
      farm.beds[1] = { ...bed, xp: 5, weeded: false, fertilized: false }
      farm.crops[0].seeds--
      town.farm.revision = ++farm.revision
      return ok({ action: 'sow', message: '已经播种' })
    }
    if (path === '/api/v3/me/pet/activities/claim') {
      pet.activity = null
      town.pet.activity = ''
      town.pet.endsAt = 0
      return ok({ operation: 'activity-claim', petId: pet.id, activityId: '18', committedAt: state.serverNow })
    }
    if (path === '/api/v3/me/pet/actions') {
      pet.water = 100
      return ok({ operation: 'water', petId: pet.id, committedAt: state.serverNow })
    }
    return route.fallback()
  })
  const href = () => new URL(page.url())
  const stay = () => page.locator('.town-home:visible').waitFor()
  const bar = page.getByRole('navigation', { name: '小镇玩法切换' })
  const destination = name => bar.getByRole('button', { name, exact: true })
  const switchTo = async (name, selector) => {
    await destination(name).tap()
    await page.locator('.visit-body ' + selector).waitFor()
    assert.equal(href().pathname, '/town')
    assert.equal(await destination(name).getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.visit-body').count(), 1)
  }
  // 离开未保存的冬日画册，切换玩法和账本页码后，只后退一次。
  await tap('重新编排')
  await tap('落款')
  await tap('不盖')
  await page.locator('.town-home .town-purse').tap()
  await page.locator('#garden-ledger').waitFor()
  assert.ok(await page.locator('.town-home').evaluate(main => main.inert && main.offsetHeight === 0))
  const length = await page.evaluate(() => history.length)
  await tap('下一页')
  await page.waitForURL(/ledgerPage=2/)
  assert.equal(href().searchParams.get('page'), 'album')
  await switchTo('农场', '.farm-tabs')
  assert.equal(href().searchParams.has('ledgerPage'), false)
  await switchTo('钱包', '#garden-ledger')
  assert.equal(await page.evaluate(() => history.length), length)
  for (const [width, height] of [[320, 700], [390, 844], [740, 420], [741, 905], [960, 740], [1440, 905]]) {
    await page.setViewportSize({ width, height })
    const visible = await bar.evaluate(async nav => {
      await document.fonts.ready
      return document.documentElement.scrollWidth === innerWidth && [...nav.querySelectorAll('button,a')].every(b => {
        const r = b.getBoundingClientRect()
        return r.width >= 32 && r.height >= 32 && r.left >= 0 && r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1
      })
    })
    assert.ok(visible, '玩法切换栏应在 ' + width + 'px 下完整可用')
  }
  await page.goBack()
  await stay()
  assert.equal(await page.locator('.album-stamps [aria-pressed=true]').innerText(), '不盖')
  assert.ok(await page.locator('.town-purse').evaluate(a => a === document.activeElement))
  assert.equal(writes.length, 0)
  await tap('取消改版')
  await tap('回小院')

  // 菜畦仅操作所选田地。响应丢失后，完整农场必须用相同内容和原编号核对。
  await page.setViewportSize({ width: 390, height: 844 })
  // 生产包可能先发起模块预加载，再发起正式请求。报错前持续离线，避免漏掉第二次。
  const plotModule = url => (url.pathname.endsWith('/town/TownPlot.vue') && !url.searchParams.has('type'))
    || /^\/assets\/TownPlot-[\w-]+\.js$/.test(url.pathname)
  const offline = route => route.abort()
  await page.route(plotModule, offline)
  try {
    await page.locator('.town-beds .ripe').tap()
    await page.getByText('菜畦手记没有加载成功').waitFor()
  } finally {
    await page.unroute(plotModule, offline)
  }
  await tap('重新加载')
  await page.getByRole('heading', { name: '第 2 块地' }).waitFor()
  assert.equal(href().search, '')
  await tap('第 1 块')
  await page.getByRole('button', { name: '种下小葱' }).waitFor()
  await page.locator('.town-book .farm-option').filter({ hasText: '番茄' }).tap()
  await page.locator('.town-book a[href*="warehouse"]').tap()
  await page.locator('.farm-tabs button[aria-pressed=true]').filter({ hasText: '仓库' }).waitFor()
  await tap('回小院')
  await page.getByRole('button', { name: '种下番茄' }).waitFor()
  await tap('收起')
  await page.locator('.town-beds a').first().tap()
  await page.getByRole('button', { name: '种下小葱' }).waitFor()
  await tap('第 2 块')
  assert.equal(writes.length, 0)
  await tap('收获小葱')
  await page.getByRole('button', { name: '核对原操作' }).waitFor()
  assert.deepEqual(writes[0].body, { plot: 2, revision: farm.revision - 1 })
  assert.ok(writes[0].key)
  await tap('看全部')
  await page.locator('.visit-body .farm-tabs').waitFor()
  assert.equal(writes.length, 1)
  await tap('核对原操作')
  await page.locator('.visit-body .town-issue').waitFor({ state: 'hidden' })
  assert.deepEqual(writes[1], writes[0])
  await tap('回小院')
  await page.locator('.plots [aria-pressed=true]').waitFor()
  assert.equal(await page.locator('.plots [aria-pressed=true]').innerText(), '第 2 块')
  // 播种请求还在途中时经过完整农场和钱包。回到原地等结果，不重复提交或提前刷新。
  await page.getByRole('button', { name: '种下小葱' }).waitFor()
  const reads = townReads
  const pending = page.waitForRequest('**/api/v3/me/farm/sow')
  await tap('种下小葱')
  await pending
  try {
    await tap('看全部')
    await page.locator('.visit-body .farm-tabs').waitFor()
    await switchTo('钱包', '#garden-ledger')
    await tap('回小院')
    await page.locator('.plots [aria-pressed=true]:disabled').waitFor()
    assert.equal(townReads, reads)
  } finally { sow.resolve() }
  await page.locator('.town-book .farm-selected').waitFor()
  await page.locator('.town-beds [aria-current=true][aria-label*="scallion"]').waitFor()
  assert.equal(townReads, reads + 1)
  assert.deepEqual(writes[2].body, { crop: 'scallion', plot: 2, revision: farm.revision - 1 })
  const before = farmReads
  await tap('刷新')
  await page.locator('.town-reload:enabled').waitFor()
  assert.equal(farmReads, before + 1)
  await tap('收起')
  assert.equal(await page.locator('.town-beds .ripe').count(), 0)
  await page.locator('.town-tool[href^="/farm"]').tap()
  await page.getByRole('link', { name: '去驿站送货' }).tap()
  await page.getByRole('heading', { name: '溪畔驿站' }).waitFor()
  assert.equal(href().search, '?page=delivery')
  assert.ok(await page.locator('.town-book').evaluate(b => b === document.activeElement && b.getBoundingClientRect().top < innerHeight / 2))
  await tap('逛小镇')
  await tap('走到溪畔农场')
  await page.locator('.walk-book a').filter({ hasText: '去仓库' }).tap()
  await page.locator('.farm-tabs button[aria-pressed=true]').filter({ hasText: '仓库' }).waitFor()
  assert.equal(href().searchParams.get('stop'), 'farm')
  await tap('继续逛')
  await page.locator('[data-stop=farm].active').waitFor()
  await tap('走到青竹谷')
  await page.locator('[data-stop=valley].active').waitFor()
  await page.locator('.town-home .town-purse').tap()
  await page.locator('#garden-ledger').waitFor()
  await page.reload()
  await page.locator('#garden-ledger').waitFor()
  assert.equal(await page.locator('.town-home').count(), 0, '直达玩法不应提前挂载地图')
  await page.goBack()
  await page.locator('[data-stop=valley].active').waitFor()
  await tap('走到溪畔农场')
  await tap('进农场')
  await page.locator('.farm-tabs').waitFor()
  await page.reload()
  await page.locator('.farm-tabs').waitFor()
  await tap('继续逛')
  await page.locator('[data-stop=farm].active').waitFor()

  // 完成的外出只能由本人点领取，之后可以在原处继续照料。
  town.pet = { id: pet.id, name: pet.name, species: pet.speciesId, food: 6, activity: 'outing', endsAt: now,
    rain: false, forestChime: false, pose: null, placed: [] }
  pet.activity = { ...catalog.places[0], id: '18', entryId: 'plaza', kind: 'outing', status: 'claimable',
    startedAt: state.serverNow - 300000, endsAt: state.serverNow }
  await page.goto(href().origin + '/town?page=pet')
  await page.getByRole('button', { name: '领取成果', exact: true }).waitFor()
  assert.equal(writes.length, 3)
  await tap('领取成果')
  const book = page.locator('.town-book')
  await book.getByRole('button', { name: /饮水/ }).tap()
  await book.locator('.vitals dd').filter({ hasText: '100' }).waitFor()
  assert.deepEqual(writes.slice(3).map(w => w.body), [{ petId: '42', activityId: '18' }, { petId: '42', action: 'water' }])
  await book.getByText('安排活动').tap()
  await page.locator('[data-pet-panel=activities]').waitFor()
  assert.equal(href().hash, '#pet-activities')
  await tap('回伙伴身边')
  await stay()
  // 从小镇返回大厅，旧场景的样式不能遮住直达链接。直达家园时不提前读取小院。
  await page.getByRole('link', { name: '游戏大厅', exact: true }).tap()
  const lobby = page.getByRole('navigation', { name: '游园游戏' })
  await lobby.waitFor()
  const beforeVisit = townReads
  for (const width of [1440, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await lobby.evaluate(nav => nav.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const reachable = await lobby.evaluate(nav => {
      const links = nav.querySelectorAll('a')
      return links.length === 9 && nav.scrollWidth <= nav.clientWidth && [...links].every(a => {
        const rect = a.getBoundingClientRect()
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return a.contains(hit) && rect.height >= 40 && rect.left >= 0 && rect.right <= innerWidth
      })
    })
    assert.ok(reachable, width + 'px 下大厅入口必须可点击')
  }
  await lobby.getByRole('link', { name: '小镇留题，输入题码' }).tap()
  await page.locator('#riddle-code').waitFor()
  assert.equal(href().pathname, '/town/riddle')
  assert.equal(townReads, beforeVisit)
  await page.locator('.riddle-page').getByRole('link', { name: '游戏大厅' }).tap()
  await lobby.getByRole('link', { name: '宠物家园' }).tap()
  await page.locator('.visit-body .pets-page').waitFor()
  assert.equal(href().pathname + href().search, '/town?visit=pets')
  assert.equal(townReads, beforeVisit)
  await tap('回小院')
  await page.locator('.town-beds').waitFor()
  assert.equal(href().pathname + href().search, '/town')
  assert.equal(writes.length, 5)
}
