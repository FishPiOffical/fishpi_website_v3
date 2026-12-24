import assert from 'node:assert/strict'

// 前端隔离快照仅用于检查操作、回读和导航。轮作、双版本和事务另见 Rhythm FarmTrialTest。
export async function checkTrialControls(page, farm, town, tap) {
  const base = new URL(page.url()).origin
  const previous = Array(24).fill(null)
  previous[23] = 'rice'
  const trial = farm.trial = { previous, plot: 1, featured: null, recipes: [] }
  const writes = []
  const routes = /\/api\/v3\/me\/(farm\b.*|town(?:\/trial-serve)?)$/
  const serve = route => {
    const req = route.request(), path = new URL(req.url()).pathname
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (req.method() === 'GET') {
      if (path.endsWith('/farm')) return ok(farm)
      const { plot, featured, recipes, rotation } = trial
      const goods = farm.crops.map(({ id, name, stock }) => ({ id, name, stock, total: 6 }))
      return ok({ ...town, farm: { ...town.farm, goods, plots: farm.beds.length, revision: farm.revision,
        trial: { plot, featured, recipes, rotation } } })
    }
    const action = path.split('/').at(-1)
    const body = req.postDataJSON()
    writes.push({ action, body, key: req.headers()['idempotency-key'] })
    if (action === 'trial-mark') trial.plot = body.plot
    else if (action === 'trial-serve') {
      town.revision++
      if (trial.rotation) trial.rotation.featured = body.rotationId ?? null
      if (body.crop) trial.featured = body.crop
      const page = body.crop ? trial.recipes.find(r => r.crop === body.crop)
        : trial.rotation.recipes.find(r => r.id === body.rotationId)
      page.servedDay ??= town.day
    } else return route.fulfill({ status: 422, json: { code: 'unexpected' } })
    farm.revision++
    return ok({ action, message: '已记录' })
  }
  await page.route(routes, serve)
  try {
    await page.setViewportSize({ width: 320, height: 790 })
    await page.goto(base + '/town?visit=farm&tab=trial&plot=3')
    const plot = page.getByRole('combobox', { name: '选择试验田' })
    await plot.waitFor()
    assert.equal(await plot.inputValue(), '3')
    await plot.selectOption('24')
    await tap('返回第 1 块田')
    await tap('收起试种牌')
    await tap('取消')
    await plot.selectOption('24')
    assert.equal(writes.length, 0)
    const revision = farm.revision
    await tap('把牌移到第 24 块田')
    await page.locator('.farm-hit[aria-label*="第 24 块地，试验田"]').waitFor()
    farm.crops.find(c => c.id === 'tomato').seeds = 0
    await page.reload()
    await plot.waitFor()
    assert.equal(await plot.inputValue(), '24')
    await page.getByRole('button', { name: /霞纹番茄/ }).tap()
    await tap('去商店补番茄种子')
    assert.equal(await page.locator('#farm-quantity').inputValue(), '1')
    await tap('返回试验田')
    await page.getByRole('button', { name: '去商店补番茄种子' }).waitFor()
    trial.recipes.push({ crop: 'tomato', day: town.day, servedDay: null, plot: 24 })
    trial.previous[23] = 'tomato'
    const farmRevision = ++farm.revision
    const townRevision = town.revision
    await page.reload()
    await page.getByRole('link', { name: /去夜市招待灯匠棠姨/ }).tap()
    await page.locator('.regulars').waitFor()
    for (const width of [320, 390, 768, 941, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      const fit = await page.locator('.regulars').evaluate(el =>
        el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth)
      assert.ok(fit, width + 'px 夜市常客溢出')
    }
    await tap('端上番茄米汤')
    await page.getByText('番茄米汤已是摊上的主打菜').waitFor()
    await tap('食谱')
    assert.equal(await page.locator('.shelf button').count(), 12)
    await tap('常客')
    await page.reload()
    await page.getByText('番茄米汤已是摊上的主打菜').waitFor()
    assert.deepEqual(writes.map(({ action, body }) => [action, body]), [
      ['trial-mark', { revision, plot: 24 }],
      ['trial-serve', { revision: townRevision, farmRevision, crop: 'tomato', day: town.day }],
    ])
    assert.ok(writes.every(w => w.key) && writes[0].key !== writes[1].key)

    // 升级后仍能接着旧记录玩。试种牌下的前茬决定推荐种法，浏览一律不提交。
    const rotation = trial.rotation = { recipes: [], featured: null }
    const collection = page.getByRole('combobox', { name: '查种法' })
    const dishes = page.getByRole('combobox', { name: '找菜' })
    await page.setViewportSize({ width: 320, height: 844 })
    await page.goto(base + '/town?visit=farm&tab=trial')
    await collection.waitFor()
    assert.equal(await collection.inputValue(), 'tomato')
    assert.equal(await collection.locator('option').count(), 9)
    await collection.selectOption('scallion')
    await tap('上一种作物')
    assert.equal(await collection.inputValue(), 'goldrice')
    await tap('下一种作物')
    assert.equal(await page.locator('.paths button').count(), 2)
    assert.equal(await collection.inputValue(), 'scallion')
    for (const id of ['scallion-lettuce', 'lettuce-radish', 'radish-scallion']) {
      rotation.recipes.push({ id, day: town.day, plot: 24, servedDay: null })
    }
    trial.previous[23] = 'lettuce'
    farm.revision++
    await page.reload()
    await page.getByRole('link', { name: /去夜市招待采茶人青禾/ }).tap()
    await dishes.waitFor()
    assert.equal(await dishes.inputValue(), 'scallion-lettuce')
    assert.equal(await dishes.locator('option').count(), 4)
    assert.equal(await page.locator('.plates button').count(), 2)
    await tap('上一位常客')
    await page.getByText('番茄米汤已是摊上的主打菜').waitFor()
    await tap('待招待 3 位 ›')
    await dishes.selectOption('radish-scallion')
    await page.getByRole('heading', { name: '更夫钟叔来点菜了' }).waitFor()
    assert.equal(await page.locator('.plates .another').count(), 0)
    assert.equal(await page.locator('.plates button').count(), 2)
    await dishes.selectOption('scallion-lettuce')
    assert.equal(writes.length, 2)
    const version = { revision: town.revision, day: town.day, farmRevision: farm.revision }
    await tap('端上葱香菜卷')
    await page.getByText('葱香菜卷已是摊上的主打菜').waitFor()
    assert.deepEqual(writes[2].body, { ...version, rotationId: 'scallion-lettuce' })
    await page.reload()
    await page.getByText('葱香菜卷已是摊上的主打菜').waitFor()
    await dishes.selectOption('tomato')
    await tap('换成主打菜 · 番茄米汤')
    await page.getByText('番茄米汤已是摊上的主打菜').waitFor()
    assert.equal(rotation.featured, null)
    assert.equal(rotation.recipes[0].servedDay, town.day)
    assert.deepEqual(writes[3].body, { revision: version.revision + 1, farmRevision: version.farmRevision + 1,
      crop: 'tomato', day: town.day })

    // 只开了六块的农场可以翻看进阶种法，查看扩建条件后原路回到所选路线。
    farm.beds = Array(6).fill(null)
    delete farm.mix
    Object.assign(trial, { plot: 1, previous: Array(6).fill(null), recipes: [], featured: null,
      rotation: { recipes: [], featured: null } })
    await page.goto(base + '/town?visit=farm&tab=trial')
    await collection.selectOption('goldrice')
    await page.getByRole('button', { name: /金盏苹果/ }).tap()
    await page.getByRole('button', { name: /扩建至 24 块田可试种/ }).tap()
    await tap('返回试验田')
    assert.equal(await collection.inputValue(), 'goldrice')
    assert.match(await page.locator('.paths button[aria-pressed=true]').innerText(), /金盏苹果/)
    assert.equal(writes.length, 4)
    assert.equal(new Set(writes.map(w => w.key)).size, 4)
  } finally {
    await page.unroute(routes, serve)
  }
}
