import assert from 'node:assert/strict'

async function checkLayout(page, board) {
  for (const [width, height] of [[320, 568], [568, 320], [844, 390], [820, 1024], [881, 680], [1024, 768],
    [1161, 830], [1440, 930], [1920, 1080], [390, 844]]) {
    await page.setViewportSize({ width, height })
    const issues = await board.evaluate(async root => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const errors = []
      if (document.documentElement.scrollWidth > innerWidth || root.scrollWidth > root.clientWidth + 1) errors.push('页面溢出')
      if (root.querySelector('.host-header').clientHeight > 68) errors.push('标题被撑高')
      for (const block of root.querySelectorAll('.host-columns, .host-sheet, .host-guests, .host-groups, .host-meals, button')) {
        if (!block.clientWidth) continue
        if (block.scrollWidth > block.clientWidth + 1) errors.push((block.className || block.textContent) + ' 溢出')
        const rect = block.getBoundingClientRect()
        if (block.tagName === 'BUTTON' && (rect.height < 43 || rect.width < 43)) errors.push(block.textContent + ' 点击区域太小')
      }
      for (const face of root.querySelectorAll('.guest-name, .tastes')) {
        if (!face.clientWidth) continue
        const rect = face.getBoundingClientRect(), seat = face.parentElement.getBoundingClientRect()
        if (rect.left < seat.left - 1 || rect.right > seat.right + 1) errors.push(face.textContent + ' 超出座位')
      }
      return errors
    })
    assert.deepEqual(issues, [], width + 'px ' + issues.join('、'))
  }
}

export async function checkHostBrowser(page, tap, { town, pond }) {
  const path = new URL('/town?page=host', page.url()).href
  const api = /\/api\/v3\/me\/town(?:\/(?:pond|host-[a-z]+))?$/
  const board = page.locator('.host-house')
  const button = name => board.getByRole('button', { name, exact: true })
  const group = id => board.locator('[data-group="' + id + '"]')
  const seat = id => board.locator('[data-guest="' + id + '"]')
  const dish = id => board.locator('[data-dish="' + id + '"]')
  const book = board.locator('.host-header button').last()
  const status = board.locator('.host-status')
  const host = { known: [], active: null, pages: [] }
  const writes = []
  let failRead = false
  const handler = route => {
    const request = route.request()
    const action = new URL(request.url()).pathname.split('/').at(-1)
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (action === 'pond') return ok(pond)
    if (action === 'town') {
      if (failRead) { failRead = false; return route.abort() }
      return ok(town)
    }
    const body = request.postDataJSON()
    const key = request.headers()['idempotency-key']
    const receipt = { action, message: '已确认' }
    assert.ok(key)
    const earlier = writes.find(w => w.key === key)
    writes.push({ action, body, key })
    if (earlier) {
      assert.deepEqual(writes.at(-1), earlier)
      return ok(receipt)
    }
    assert.equal(body.revision, town.revision++)
    if (action === 'host-start') {
      assert.equal(host.active, null)
      host.active = { group: body.group, menu: null, order: null }
      if (writes.length === 1) return route.abort()
    } else if (action === 'host-menu') host.active.menu = body.menu
    else if (action === 'host-serve') host.active.order = body.order
    else if (action === 'host-return') {
      host.pages.push({ ...host.active, guest: body.guest, dish: body.dish, day: town.day })
      host.active = null
      failRead = true
    } else {
      assert.equal(action, 'host-cancel')
      host.active = null
    }
    return ok(receipt)
  }
  await page.route(api, handler)
  try {
    await page.goto(path)
    await page.getByText('当前版本还没开放一日东家。').waitFor()
    await tap('回小院')
    await page.locator('.town-beds').waitFor()
    assert.equal(await page.locator('.outings .hosting').count(), 0)
    town.host = host
    await page.reload()
    await page.locator('.outings .hosting').tap()
    await button('请客入席').waitFor()
    assert.equal(await board.locator('.host-groups button:disabled').count(), 3)
    assert.equal(await group('street').getAttribute('aria-pressed'), 'true')
    await checkLayout(page, board)
    await book.tap()
    await tap('去请客')
    await tap('请客入席')
    await tap('核对原操作')
    await board.locator('.host-cook').waitFor()
    assert.deepEqual(writes[0], writes[1])
    assert.deepEqual(writes[0].body, { revision: 0, group: 'street' })
    await dish('bread').press('Enter')
    assert.match(await status.innerText(), /热汤暖胃/)
    for (const item of ['soup', 'bread', 'cake']) await dish(item).tap()
    assert.ok(await button('定下菜单').isDisabled())
    await seat('post').press('Space')
    await dish('pepper-skewer').tap()
    await checkLayout(page, board)
    await page.locator('.town-purse').tap()
    await tap('回一日东家')
    assert.equal(await dish('pepper-skewer').getAttribute('aria-pressed'), 'true')
    assert.equal(writes.length, 2)
    await tap('定下菜单')
    await board.locator('.host-order').waitFor()
    assert.deepEqual(writes[2].body, { revision: 1, menu: ['soup', 'pepper-skewer', 'cake'] })
    await page.reload()
    await board.locator('.host-order').waitFor()
    for (const id of ['post', 'boat', 'herb']) await seat(id).tap()
    assert.ok(await button('按序上菜').isDisabled())
    await tap('重排')
    for (const id of ['boat', 'herb', 'post']) await seat(id).tap()
    await book.tap()
    await tap('接着招待')
    await checkLayout(page, board)
    await tap('按序上菜')
    await board.locator('.host-return').waitFor()
    assert.deepEqual(writes[3].body, { revision: 2, order: ['boat', 'herb', 'post'] })
    await seat('post').tap()
    assert.ok(await dish('clear-cup').isDisabled())
    await seat('herb').tap()
    await dish('cake').tap()
    assert.match(await status.innerText(), /刚才吃过/)
    assert.ok(await button('招待回头客').isDisabled())
    await dish('clear-cup').tap()
    await checkLayout(page, board)
    await tap('招待回头客')
    await tap('重新读取')
    await board.getByText('阿桂又来了一趟').waitFor()
    assert.deepEqual(writes[4].body, { revision: 3, guest: 'herb', dish: 'clear-cup' })
    assert.equal(writes.length, 5)
    await tap('再请这一桌')
    assert.equal(await group('street').getAttribute('aria-pressed'), 'true')
    host.known = ['boat', 'post', 'herb']
    host.pages.push({ group: 'boat', menu: ['bread', 'clear-cup', 'soup'], order: ['boat', 'herb', 'post'],
      guest: 'herb', dish: 'kelp-pot', day: town.day })
    town.revision += 4
    await page.reload()
    await group('boat').tap()
    await tap('请客入席')
    await board.locator('.host-cook').waitFor()
    assert.deepEqual(writes[5].body, { revision: 8, group: 'boat' })
    // 另一窗口散席又重开同一桌，字段相同但不是刚才那一桌。
    await dish('bread').tap()
    await seat('boat').tap()
    assert.equal(await dish('bread').getAttribute('aria-pressed'), 'true')
    town.revision += 2
    await page.locator('.town-reload').tap()
    await board.locator('.host-cook [data-dish=bread][aria-pressed=false]').waitFor()
    assert.equal(writes.length, 6)
    await book.tap()
    await board.locator('.host-book').waitFor()
    await checkLayout(page, board)
    await tap('上一篇')
    assert.match(await board.locator('.second-helping').innerText(), /清汤鱼丸杯/)
    await tap('下一篇')
    assert.match(await board.locator('.second-helping').innerText(), /海带鱼丸锅/)
    await tap('接着招待')
    await tap('散席')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '取消', exact: true }).tap()
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(writes.length, 6)
    await tap('散席')
    await dialog.getByRole('button', { name: '确认散席' }).tap()
    await button('请客入席').waitFor()
    assert.deepEqual(writes[6].body, { revision: 11 })
    assert.equal(writes.length, 7)
    assert.equal(host.pages.length, 2)
    await book.tap()
    await tap('再请这一桌')
    assert.equal(await group('boat').getAttribute('aria-pressed'), 'true')
    console.log('一日东家旧版、街坊与老客、配菜、上菜、回访、原键核对、续玩、翻页、散席与钱包往返通过')
  } finally {
    await page.unroute(api, handler)
  }
}
