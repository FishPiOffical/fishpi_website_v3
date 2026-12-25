import assert from 'node:assert/strict'
import { shopFixture } from './farm-shop.mjs'

export async function checkShopControls(page, snapshot, tap, town) {
  const origin = new URL(page.url()).origin
  const path = /\/api\/v3\/me\/farm\b/
  const oldShop = shopFixture()
  const farm = { ...structuredClone(snapshot), oldShop, tablePrep: { story: 'swap', plots: [1, 3] },
    seedFair: { number: 1, total: 380, sample: ['scallion','lettuce','radish','scallion','lettuce','radish'],
      active: null, seals: [], pages: [] } }
  const start = farm.revision
  const writes = []
  let firstKey, failRead = false
  const serve = route => {
    const request = route.request()
    const ok = data => route.fulfill({ json: { code: 0, data } })
    const fail = () => route.fulfill({ status: 503, json: { code: 'unavailable', msg: '临时断开' } })
    if (request.method() === 'GET') {
      if (failRead) { failRead = false; return fail() }
      return ok(farm)
    }
    const action = new URL(request.url()).pathname.split('/').at(-1)
    const key = request.headers()['idempotency-key'], body = request.postDataJSON()
    writes.push({ action, key, body })
    const receipt = { action, message: '已收到' }
    if (key && firstKey === key) return ok(receipt)
    if (body.revision !== farm.revision) return route.fulfill({ status: 409, json: { msg: '版本变化' } })
    if (action === 'shop-start') {
      oldShop.active = { kinds: body.kinds, total: body.total, pair: body.pair, first: null }
    } else if (action === 'shop-first') {
      firstKey = key
      oldShop.active.first = body.counts
      farm.revision++
      // 服务器已经保存，真正截断连接，核对入口仍须留在老铺。
      return route.abort()
    } else if (action === 'shop-finish') {
      oldShop.pages.push({ ...oldShop.active, second: body.counts, day: '2026-03-08' })
      oldShop.menu[0].done.push(oldShop.active.total)
      oldShop.active = null
      failRead = true
    } else if (action === 'shop-leave') oldShop.active = null
    else return route.fulfill({ status: 422, json: { msg: action } })
    farm.revision++
    return ok(receipt)
  }
  const area = page.locator('.old-shop')
  const button = name => area.getByRole('button', { name, exact: true })
  const crop = id => area.locator('[data-crop="' + id + '"]:visible')
  const tray = area.locator('.shop-round .shop-tray')
  const fits = async () => {
    assert.ok(await area.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && [...el.querySelectorAll('button, select')]
      .every(b => !b.offsetWidth || b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1)))
  }
  const pair = ['scallion', 'lettuce']
  // 独立农场会异步挂载桌宠。切换拦截数据前等旧页面的读取结束，避免 WebKit 取消请求触发离线导航。
  await page.waitForLoadState('networkidle')
  await page.route(path, serve)
  try {
    town.farm.shopOrders = { stage: 'choose', completed: 0, total: 487 }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(origin + '/town')
    await page.locator('.outings .shop-shortcut').tap()
    await button('挂单试排').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'old-shop')
    assert.equal(new URL(page.url()).searchParams.get('visit'), 'farm')
    await fits()
    assert.equal(await area.locator('.shop-total small').innerText(), '3 种配法')
    await tap('老铺手记')
    const progress = area.locator('.shop-progress dd')
    assert.deepEqual(await progress.allInnerTexts(), ['0 / 153', '0 / 274', '0 / 60'])
    await tap('去出题')
    await tap('配 5 种')
    await crop('lettuce').press('Space')
    assert.ok(await button('先选齐两样招牌').isDisabled())
    await crop('lettuce').press('Enter')
    await tap('配 3 种')
    await tap('下一个分量')
    await tap('上一个分量')
    await button('挂单试排').press('Enter')
    await button('交第一解').waitFor()
    assert.deepEqual(writes[0].body, { revision: start, kinds: 3, pair, total: 11 })
    assert.ok(await button('交第一解').isDisabled())
    await crop('scallion').press('Enter')
    await tap('老铺手记')
    await tap('继续试排')
    assert.equal(await tray.locator('button').count(), 1)
    for (const id of ['scallion', 'scallion', 'tomato']) await crop(id).tap()
    await tap('交第一解')
    await tap('核对原操作')
    await button('交第二解').waitFor()
    assert.deepEqual(writes[1], writes[2])
    assert.deepEqual(writes[1].body, { revision: start + 1, counts: { scallion: 4, lettuce: 1, tomato: 1 } })
    await page.reload()
    await button('交第二解').waitFor()
    assert.ok(await button('交第二解').isDisabled())
    await tap('撤单')
    await page.getByRole('dialog').getByRole('button', { name: '取消' }).tap()
    assert.equal(writes.length, 3)
    for (const width of [320, 390, 760, 1180]) {
      await page.setViewportSize({ width, height: 844 })
      await fits()
      assert.equal(await tray.locator('.fixed').count(), 2)
    }
    await button('问掌柜').press('Enter')
    const next = area.locator('button.suggested')
    assert.equal(await next.count(), 1)
    assert.ok(await tray.locator('button.suggested').evaluate(el => document.activeElement === el))
    await page.keyboard.press('Space')
    assert.equal(await next.count(), 1)
    assert.ok(await area.locator('.shop-crops button.suggested').evaluate(el => document.activeElement === el))
    await page.keyboard.press('Enter')
    assert.equal(await next.count(), 0)
    // 另一页撤单、重开同一题并交了不同的第一解。刷新后试排盘要跟着新配比走。
    const refresh = page.locator('.farm-page .town-path').getByRole('button', { name: '刷新', exact: true })
    const original = oldShop.active.first
    oldShop.active.first = { scallion: 2, lettuce: 3, radish: 1 }
    farm.revision += 3
    await refresh.tap()
    await area.locator('.shop-reference').filter({ hasText: '生菜×3' }).waitFor()
    assert.equal(await tray.getByRole('button', { name: /生菜/ }).count(), 2)
    oldShop.active.first = original
    farm.revision += 3
    await refresh.tap()
    await area.locator('.shop-reference').filter({ hasText: '小葱×4' }).waitFor()
    assert.equal(await tray.getByRole('button', { name: /小葱/ }).count(), 3)
    await tap('重新排')
    for (const id of ['scallion', 'scallion', 'radish', 'radish']) await crop(id).press('Enter')
    await tap('交第二解')
    await tap('重新读取')
    await button('重玩这单').waitFor()
    assert.equal(await area.locator('.shop-proof .shop-slot').count(), 12)
    assert.deepEqual(await progress.allInnerTexts(), ['1 / 153', '0 / 274', '0 / 60'])
    assert.match(await area.locator('.shop-receipt').innerText(), /把一格小葱、一格番茄换成两格萝卜/)
    assert.deepEqual(writes[3].body, { revision: start + 8, counts: { scallion: 3, lettuce: 1, radish: 2 } })
    await tap('重玩这单')
    await tap('撤单')
    await page.getByRole('dialog').getByRole('button', { name: '撤下这张订单' }).tap()
    await button('挂单试排').waitFor()
    await tap('回农场')
    await page.locator('.farm-shop-entry').waitFor()
    assert.equal(await page.locator('.farm-events > *').count(), 3)
    assert.ok(await page.locator('.farm-shop-entry').evaluate(el => document.activeElement === el))
    assert.deepEqual(writes.map(w => w.action), ['shop-start','shop-first','shop-first','shop-finish','shop-start','shop-leave'])
    assert.ok(writes.every(w => w.key) && new Set(writes.map(w => w.key)).size === 5)
    delete farm.oldShop
    await page.goto(origin + '/farm?tab=old-shop')
    await page.locator('.farm-fair-entry').waitFor()
    assert.equal(await page.locator('.old-shop,.farm-shop-entry').count(), 0)
    await page.waitForLoadState('networkidle')
    console.log('老铺双解、跨页暂存、断线核单、手记回读、键盘触屏与旧版入口验证通过')
  } finally {
    delete town.farm.shopOrders
    await page.unroute(path, serve)
  }
}
