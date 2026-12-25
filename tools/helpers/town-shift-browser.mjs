import assert from 'node:assert/strict'

async function checkCounter(page) {
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390], [880, 940], [881, 670], [941, 790], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    const issues = await page.locator('.shift-house').evaluate(async root => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const failures = []
      if (root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) failures.push('页面溢出')
      if (root.querySelector('.shift-header').clientHeight > 80) failures.push('标题过高')
      const scene = root.querySelector('.shift-counter')
      if (!scene?.clientWidth) return failures
      const bounds = scene.getBoundingClientRect()
      const tiles = [...scene.querySelectorAll('.station')].map(el => el.getBoundingClientRect())
      const labels = [...scene.querySelectorAll('.plaque')].map(el => el.getBoundingClientRect())
      for (const [i, r] of [...tiles, ...labels].entries()) {
        if (i < 6 && Math.min(r.width, r.height) < 44) failures.push('点击区域太小')
        if (r.left < bounds.left || r.right > bounds.right || r.top < bounds.top || r.bottom > bounds.bottom)
          failures.push('菜单超出餐台')
      }
      for (const group of [tiles, labels]) group.forEach((r, i) => {
        if (group.slice(i + 1).some(o => o.x < r.right - 1 && o.right > r.x + 1 && o.y < r.bottom - 1 && o.bottom > r.y + 1))
          failures.push('交换位置重叠')
      })
      return failures
    })
    assert.deepEqual(issues, [], width + 'px ' + issues.join('、'))
  }
}

export async function checkShift(page, tap, { town, pond }) {
  const path = new URL('/town?page=shift', page.url()).href
  const api = /\/api\/v3\/me\/town(?:\/(?:pond|shift-[a-z]+))?$/
  const button = name => page.getByRole('button', { name, exact: true })
  const stage = page.locator('.shift-house')
  const positions = stage.locator('.shift-counter button')
  const book = { active: null, pages: [], offers: [], seals: [] }
  const offer = { ticket: '567', dish: 'clear-cup', stars: 3, role: 'runner' }
  const first = { layout: '102', clues: [{ kind: 'with', a: 0, b: 0 }, { kind: 'without', a: 1, b: 2 }] }
  const second = { layout: '201', clues: [{ kind: 'left', a: 0, b: 2 }, { kind: 'near', a: 0, b: 1 }, { kind: 'without', a: 0, b: 1 }] }
  const writes = []
  const interrupted = { status: 503, json: { code: 'operation_outcome_unknown', msg: '回执中断' } }
  let failRead = false
  let replaceOffer = false
  const handler = route => {
    const req = route.request()
    const action = new URL(req.url()).pathname.split('/').at(-1)
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (action === 'pond') return ok(pond)
    if (action === 'town') {
      if (failRead) { failRead = false; return route.fulfill(interrupted) }
      return ok(town)
    }
    const key = req.headers()['idempotency-key']
    const body = req.postDataJSON()
    const receipt = { action, message: '已确认' }
    const repeated = writes.find(w => w.key === key)
    writes.push({ action, body, key })
    assert.ok(key)
    if (replaceOffer) {
      if (!repeated) return route.fulfill(interrupted)
      assert.deepEqual(writes.at(-1), repeated)
      book.offers = [{ ...offer, ticket: '568' }]
      replaceOffer = false
      return route.fulfill({ status: 409, json: { code: 'town_changed', msg: '客单已变化' } })
    }
    if (repeated) {
      assert.deepEqual(writes.at(-1), repeated)
      return ok(receipt)
    }
    assert.equal(body.revision, town.revision++)
    if (action === 'shift-start') {
      const source = body.ticket ? { dish: offer.dish, stars: offer.stars, role: offer.role } : null
      book.active = { lead: body.lead, pick: body.pick, source, first: null, board: first }
      if (writes.length === 1) return route.fulfill(interrupted)
    } else if (action === 'shift-pass') {
      assert.equal(body.slots, '012')
      book.active.first = body.slots
      book.active.board = second
    } else if (action === 'shift-serve') {
      assert.equal(body.slots, '012')
      book.seals.push(book.active.source)
      book.pages.push({ lead: 'cook', guest: 'boat', dish: 'clear-cup', side: 'soup', day: town.day, source: book.active.source })
      book.active = null
      failRead = true
    } else {
      assert.equal(action, 'shift-cancel')
      book.active = null
    }
    return ok(receipt)
  }
  await page.route(api, handler)
  try {
    await page.goto(path)
    await page.getByText('当前版本还没开放换班掌勺。').waitFor()
    await tap('回小院')
    await page.locator('.town-beds').waitFor()
    assert.equal(await page.locator('.cookery').count(), 0)
    town.shift = book
    await page.reload()
    await page.locator('.outings .cookery').tap()
    await button('和街坊开摊').waitFor()
    await checkCounter(page)
    await page.locator('.shift-origins a').tap()
    await button('回换班掌勺').waitFor()
    const search = new URL(page.url()).searchParams
    assert.equal(search.get('page'), 'shift')
    assert.equal(search.get('visit'), 'partners')
    assert.equal(search.get('tab'), 'stall')
    book.offers = [offer]
    await tap('回换班掌勺')
    await stage.locator('.tickets button').last().tap()
    await tap('先选菜')
    await tap('带上联名菜开摊')
    await tap('核对原操作')
    await button('交班换位').waitFor()
    assert.deepEqual(writes[0], writes[1])
    assert.deepEqual(writes[0].body, { lead: 'cook', pick: 'clear-cup', ticket: '567', revision: 0 })
    await checkCounter(page)
    assert.ok(await button('交班换位').isDisabled())
    await positions.first().press('Enter')
    assert.equal(await positions.first().getAttribute('aria-pressed'), 'true')
    await positions.nth(1).press('Space')
    await tap('重摆')
    await tap('提示')
    await page.getByText('试试交换第 1 位和第 2 位。').waitFor()
    await positions.first().tap()
    await positions.nth(1).tap()
    await stage.locator('.shift-header button').last().tap()
    await tap('接着换班')
    assert.ok(await button('交班换位').isEnabled())
    await tap('交班换位')
    await button('出餐').waitFor()
    book.offers = []
    await page.reload()
    await button('出餐').waitFor()
    await checkCounter(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await tap('收摊')
    await tap('接着玩')
    for (const i of [0, 1, 1, 2]) await positions.nth(i).tap()
    await tap('出餐')
    await tap('重新读取')
    await page.locator('.pantry').waitFor()
    await page.getByText('两盏清秋', { exact: true }).last().waitFor()
    assert.equal(writes.filter(w => w.action === 'shift-serve').length, 1)
    assert.equal(await stage.locator('.ink').count(), 1)
    await checkCounter(page)
    await tap('再来一班')
    const before = writes.length
    await stage.locator('.shift-header button').last().tap()
    await stage.locator('.pantry button').last().tap()
    await tap('选海带鱼丸锅')
    assert.equal(await button('先选菜').getAttribute('aria-pressed'), 'true')
    assert.equal(await button('先选海带鱼丸锅').getAttribute('aria-pressed'), 'true')
    assert.equal(writes.length, before)
    await tap('听听邮差')
    await tap('和街坊开摊')
    await tap('收摊')
    await tap('确认收摊')
    await button('和街坊开摊').waitFor()
    assert.equal(writes.at(-2).body.pick, 'post')
    assert.equal(writes.at(-2).body.ticket, '')
    assert.equal(book.pages.length, 1)
    book.offers = [offer]
    await page.goto(new URL('/town?page=market', path).href)
    await tap('去换班掌勺')
    await stage.locator('.tickets button').last().tap()
    replaceOffer = true
    await tap('带上联名菜开摊')
    await tap('核对原操作')
    await page.getByText('这张出餐单已更新，请重新选一张，或选街坊。').waitFor()
    const warning = stage.locator('.town-notice')
    await warning.filter({ hasText: '客单已变化' }).waitFor()
    assert.ok((await warning.boundingBox()).height > 15)
    assert.equal(writes.at(-1).body.ticket, '567')
    assert.ok(await button('和街坊开摊').isDisabled())
    await stage.locator('.tickets button').first().tap()
    assert.ok(await button('和街坊开摊').isEnabled())
    await tap('回小院')
    await page.getByText('招牌 1/9').waitFor()
    console.log('换班掌勺的伙伴回程、交班续玩、键盘触屏、回执中断、手记和旧版回退通过')
  } finally {
    await page.unroute(api, handler)
  }
}
