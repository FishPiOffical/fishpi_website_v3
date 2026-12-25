import assert from 'node:assert/strict'

async function checkPortions(page) {
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [667, 375], [844, 390],
    [690, 944], [870, 950], [940, 950], [941, 950], [1024, 768], [1440, 950]]) {
    await page.setViewportSize({ width, height })
    const issues = await page.locator('.harvest-board').evaluate(async board => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      await document.fonts.ready
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const errors = []
      if (document.documentElement.scrollWidth > innerWidth || board.scrollWidth > board.clientWidth + 1)
        errors.push('换桌超出页面')
      const nav = document.querySelector('.town-path').getBoundingClientRect()
      if (nav.bottom > board.querySelector('h1').getBoundingClientRect().top + 1) errors.push('导航挡住席名')
      for (const n of board.querySelectorAll('.tickets li span')) {
        if (n.scrollWidth > n.clientWidth + 1 || n.offsetHeight > parseFloat(getComputedStyle(n).lineHeight) + 1)
          errors.push('地号溢出或换行 ' + n.textContent)
      }
      const buttons = board.querySelectorAll('button.portion')
      if (buttons.length !== 6) errors.push('图上应保留本席六份菜')
      for (const b of buttons) {
        const r = b.getBoundingClientRect()
        if (r.width < 44 || r.height < 44 || b.scrollWidth > b.clientWidth + 1) errors.push('菜品尺寸异常')
        if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)))
          errors.push('点不到' + b.textContent.trim())
      }
      return errors
    })
    assert.deepEqual(issues, [], width + '×' + height + ' ' + issues.join(' '))
  }
  await page.setViewportSize({ width: 390, height: 844 })
}

// 后端单独验证真实播种和收获。这里替换本人 GET 的进度，检查不能由前端申报收获、端菜回执不能覆盖当前菜单。
export async function checkHarvestTables(page, town, tap) {
  const original = structuredClone(town)
  const url = new URL('/town?page=harvest&tab=tables', page.url()).href
  const tables = { active: null, memories: [] }
  const endpoint = '**/api/v3/me/town/table-*'
  let lost, served
  const writes = []
  const handler = async route => {
    const req = route.request()
    const key = req.headers()['idempotency-key']
    const body = req.postDataJSON()
    const action = new URL(req.url()).pathname.split('/').at(-1)
    writes.push({ key, body, action })
    const ok = () => route.fulfill({ json: { code: 0, data: { action, message: '已记录', tables: { active: null, memories: [] } } } })
    if (key === lost) return ok()
    assert.ok(key)
    const base = { story: 'swap', revision: town.revision, day: town.day, farmRevision: town.farm.revision }
    if (action === 'table-prepare') {
      assert.deepEqual(body, base)
      tables.active = { story: 'swap', harvest: [], orders: [] }
    } else if (action === 'table-open') {
      assert.deepEqual(body, { ...base, guest: 'boat' })
      tables.active.orders = [
        { guest: 'boat', courses: [[1, 2], [3, 4], [5, 6]], served: [] },
        { guest: 'post', courses: [[1, 2], [4], [5, 6]], served: [] },
      ]
    } else if (action === 'table-serve' && !served) {
      assert.deepEqual(body, { ...base, guest: 'boat', starter: 1, main: 3, finish: 5 })
      tables.active.orders[0].served = [1, 3, 5]
      served = true
      lost = key
    } else {
      assert.equal(action, 'table-serve')
      assert.deepEqual(body, { ...base, guest: 'post', starter: 2, main: 4, finish: 6 })
      tables.active.orders[1].served = [2, 4, 6]
      tables.memories.push({ ...tables.active, day: town.day })
      tables.active = null
    }
    town.revision++
    town.farm.revision++
    if (lost === key) return route.fulfill({ status: 503, json: { code: 'operation_outcome_unknown', msg: '回执中断' } })
    return ok()
  }
  await page.route(endpoint, handler)
  const dish = n => page.locator('button.portion').nth(n - 1).tap()
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.locator('.sections').waitFor()
    assert.equal(await page.locator('.banquet').count(), 0, '旧服务继续原摊位')
    town.harvest.tables = tables
    await page.goto(new URL('/town', url).href, { waitUntil: 'domcontentloaded' })
    await page.locator('.outings .feast').tap()
    await tap('接单备菜 · 丰收换桌')
    await page.getByRole('heading', { name: '去田里收菜吧' }).waitFor()
    const harvest = town.farm.goods.map((g, i) => ({ crop: g.id, plot: i + 1 }))
    tables.active.harvest = harvest.slice(0, 5)
    town.farm.revision++
    await tap('刷新')
    await page.getByText('5 / 6 块').waitFor()
    assert.equal(await page.getByRole('button', { name: /^先请/ }).count(), 0)
    tables.active.harvest = harvest
    town.farm.revision++
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: /^先请摆渡婆婆/ }).press('Enter')
    await page.locator('button.portion.lit:focus').waitFor()
    await page.locator('button.portion').first().waitFor()
    await checkPortions(page)
    await dish(1)
    await dish(4)
    await page.getByText(/否则下一桌配不齐/).waitFor()
    assert.equal(await page.locator('button.portion[aria-pressed=true]').count(), 1)
    await tap('撤回一道')
    await tap('给个提示')
    await page.getByText(/两桌都能配齐/).waitFor()
    assert.equal(writes.length, 2)
    for (const n of [1, 3, 5]) await dish(n)
    await tap('给摆渡婆婆上菜')
    await tap('核对原操作')
    await page.getByText('已上桌', { exact: true }).waitFor()
    assert.deepEqual(writes[2], writes[3])
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByText('已上桌', { exact: true }).waitFor()
    assert.equal(await page.locator('button.portion.served:disabled').count(), 3)
    await page.locator('button.portion').nth(1).focus()
    for (const n of [2, 4, 6]) {
      const focused = page.locator('button.portion.lit:focus')
      await focused.waitFor()
      assert.ok((await focused.getAttribute('aria-label')).includes(n + ' 号田'))
      await page.keyboard.press('Enter')
    }
    await page.locator('.finish .town-cta:focus').waitFor()
    await page.keyboard.press('Enter')
    await tap('去看下一席')
    await page.getByRole('button', { name: '接单备菜 · 新客试菜' }).waitFor()
    await tap('纪念 1/6')
    await page.getByText('地号 1 → 3 → 5').waitFor()
    await tap('选席面')
    await page.getByRole('button', { name: '接单备菜 · 新客试菜' }).waitFor()
    await tap('回摊前')
    await page.locator('.sections').waitFor()
    await page.locator('.sections').getByRole('button', { name: '换桌' }).tap()
    await page.getByRole('button', { name: '接单备菜 · 新客试菜' }).waitFor()
    assert.equal(writes.length, 5)
    assert.equal(tables.memories.length, 1)
    assert.deepEqual(town.harvest.shift, original.harvest.shift)
    assert.deepEqual(town.farm.goods, original.farm.goods)

    // 扩建后地号可能都是两位数，夜市还有一页常客。
    town.farm.plots = 24
    town.farm.trial = { plot: 1, recipes: [{ crop: 'scallion', plot: 1, day: town.day, servedDay: null }], featured: null }
    tables.active = { story: 'swap', harvest: harvest.map(h => ({ ...h, plot: h.plot + 18 })),
      orders: tables.memories[0].orders.map(o => ({ ...o, served: [], courses: o.courses.map(c => c.map(n => n + 18)) })) }
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.locator('button.portion').first().waitFor()
    await checkPortions(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await tap('回摊前')
    const sizes = await page.locator('.sections button').evaluateAll(buttons =>
      buttons.map(b => [b.offsetWidth, b.offsetHeight]))
    assert.equal(sizes.length, 6)
    assert.ok(sizes.every(([w, h]) => w >= 40 && h >= 40))
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(writes.length, 5)
  } finally {
    await page.unroute(endpoint, handler)
    Object.assign(town, original)
  }
}
