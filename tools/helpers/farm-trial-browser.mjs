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
      const { plot, featured, recipes } = trial
      return ok({ ...town, farm: { ...town.farm, plots: 24, revision: farm.revision, trial: { plot, featured, recipes } } })
    }
    const action = path.split('/').at(-1)
    const body = req.postDataJSON()
    writes.push({ action, body, key: req.headers()['idempotency-key'] })
    if (action === 'trial-mark') trial.plot = body.plot
    else if (action === 'trial-serve') {
      town.revision++
      trial.featured = body.crop
      trial.recipes[0].servedDay = town.day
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
  } finally {
    await page.unroute(routes, serve)
  }
}
