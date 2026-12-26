import assert from 'node:assert/strict'
import { checkShopControls } from './farm-shop-browser.mjs'
import { checkSeedFairControls } from './farm-seed-fair-browser.mjs'
import { checkPuzzleControls } from './farm-puzzle-browser.mjs'
import { checkTrialControls } from './farm-trial-browser.mjs'

async function checkFarmMenus(page, tap) {
  const viewport = page.viewportSize()
  const board = page.locator('.farm-board')
  const layout = () => board.evaluate(root => {
    const frame = root.getBoundingClientRect()
    return ['.farm-meadow', '.farm-grid', '.farm-tools', '.farm-tabs', '.farm-sheet'].map(selector => {
      const r = root.querySelector(selector).getBoundingClientRect()
      return [r.width, r.height, r.left - frame.left, r.top - frame.top].map(Math.round)
    })
  })
  const sheet = board.locator('.farm-sheet')
  for (const [width, height] of [[1366, 768], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await tap('种植')
    const expected = await layout()
    await sheet.evaluate(el => { el.scrollTop = el.scrollHeight })
    for (const name of ['仓库', '商店', '扩建', '好友', '种植', '渡口开饭', '混种']) {
      await tap(name)
      if (name === '好友') await page.getByText('这一页暂时没有开放农场的好友。').waitFor()
      assert.deepEqual(await layout(), expected, width + 'px 切换到' + name + '时田地或菜单移动')
      assert.ok(await sheet.evaluate(el => !el.scrollTop && el.scrollWidth <= el.clientWidth + 1),
        width + 'px ' + name + '手记没有复位或横向溢出')
    }
  }
  await page.setViewportSize(viewport)
}

// 只把隔离快照交给页面。三轮配比、实际库存和事务由 Rhythm 的 FarmPlantingTest 单独验证。
export async function checkPlantingControls(page, pond, tap, town) {
  const base = new URL(page.url()).origin
  const now = pond.serverNow
  const ids = ['scallion', 'lettuce', 'radish', 'tomato', 'wheat', 'rice', 'berry', 'apple', 'goldrice']
  const crops = ids.map((id, i) => ({
    id, name: ['小葱', '生菜', '萝卜', '番茄', '小麦', '水稻', '草莓', '苹果树', '金穗稻'][i],
    minutes: [10,30,60,120,240,480,720,1440,720][i], plots: [6,6,6,6,6,6,9,12,24][i],
    seeds: i ? 6 : 12, stock: 0, buy: [1,2,3,5,8,12,16,24,28][i], sell: [2,4,6,10,16,25,33,52,48][i],
    inSeason: false, xp: 4,
  }))
  const mix = { plans: [null, null, null], supper: { journey: null, display: null, opened: {} } }
  const farm = {
    revision: 7, serverNow: now, nextDay: pond.nextDay, season: '冬', weather: 'sun', tomorrow: 'sun',
    balance: 100, level: 50, xp: 30000, startXp: 20384, nextXp: null,
    sales: 0, salesLimit: 360, waterPercent: 15, boostPercent: 20, fertilizer: 6, helpCount: 0,
    henReady: false, visitable: false, relief: false, crops, beds: Array(24).fill(null), mix,
    tiers: [6,9,12,16,20,24].map(plots => ({ plots, level: 1, price: 0, capacity: 720, benefit: '扩建' })),
  }
  const writes = []
  const first = { scallion: 2, lettuce: 2, radish: 2 }
  const second = { scallion: 2, lettuce: 2, radish: 1, tomato: 1 }
  const third = { wheat: 2, lettuce: 2, radish: 1, tomato: 1 }
  const routes = /\/api\/v3\/me\/(farm|town\/pond)\b/
  const serve = route => {
    const req = route.request(), path = new URL(req.url()).pathname
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (req.method() === 'GET' && path.endsWith('/farm')) return ok(farm)
    if (req.method() === 'GET' && path.endsWith('/farm/friends')) return ok({ page: 1, more: false, items: [] })
    if (req.method() === 'GET' && path.endsWith('/pond')) {
      const choice = mix.supper.display
      return ok({ ...pond, supper: choice && { route: choice, ...mix.supper.opened[choice] } })
    }
    const action = path.split('/').at(-1)
    const body = req.postDataJSON()
    writes.push({ action, body, key: req.headers()['idempotency-key'] })
    if (action === 'plan-save') mix.plans[body.slot - 1] = body.counts
    else if (action === 'supper-open') {
      mix.supper = { journey: null, display: 'takeout', opened: { takeout: { round: 2, counts: second } } }
    } else return route.fulfill({ status: 422, json: { code: 'unexpected' } })
    farm.revision++
    return ok({ action, message: '已记录' })
  }
  await page.route(routes, serve)
  try {
    const original = structuredClone(town)
    farm.tablePrep = { story: 'swap', plots: [1, 24] }
    town.farm.plots = 24
    town.harvest.tables = { active: { story: 'swap', orders: [],
      harvest: [{ plot: 1, crop: 'scallion' }, { plot: 24, crop: 'wheat' }] }, memories: [] }
    await page.goto(base + '/town?visit=farm&page=harvest&harvestTab=tables', { waitUntil: 'domcontentloaded' })
    await page.getByText('丰收换桌 · 2/6').waitFor()
    await page.locator('.farm-hit[aria-label*="第 1 块地"][aria-label*="本席已记过"]').waitFor()
    assert.equal(await page.locator('.table-prep').getAttribute('href'), '/town?page=harvest&tab=tables')
    await page.locator('.table-prep').tap()
    await page.waitForURL(base + '/town?page=harvest&tab=tables')
    await page.getByText('2 / 6 块').waitFor()
    Object.assign(town, original)
    delete farm.tablePrep
    await page.goto(base + '/town?visit=farm&tab=mix')
    await checkFarmMenus(page, tap)
    const number = name => page.getByRole('spinbutton', { name: name + '地块数' })
    await number('水稻').fill('24')
    await page.getByText('350 币', { exact: true }).waitFor()
    await page.getByText('10 份', { exact: true }).waitFor()
    await tap('去买水稻 × 18')
    assert.equal(await page.locator('#farm-quantity').inputValue(), '18')
    await tap('返回混种')
    assert.equal(await number('水稻').inputValue(), '24')
    await number('水稻').fill('12')
    await number('萝卜').fill('6')
    await number('生菜').fill('6')
    await page.getByText('360 币', { exact: true }).waitFor()
    assert.equal(writes.length, 0)
    await tap('我的种法')
    await page.getByRole('button', { name: '保存到这里' }).first().tap()
    await page.locator('.mix-grid').waitFor()
    await page.reload()
    await tap('我的种法')
    await tap('套用')
    assert.equal(await number('萝卜').inputValue(), '6')
    await tap('渡口开饭')
    await page.locator('.supper-choice').first().tap()
    await tap('帮我试排')
    await tap('为赶船的客人播种')
    await tap('取消')
    assert.equal(writes.length, 1)
    for (const width of [320, 390, 768, 941, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      const fit = await page.locator('.mix-editor').evaluate(el => el.scrollWidth <= el.clientWidth + 1
        && document.documentElement.scrollWidth <= innerWidth && el.querySelectorAll('input').length === 6)
      assert.ok(fit, width + 'px 混种控件溢出')
    }
    mix.supper.journey = { route: 'takeout', rounds: [first, second, third], pending: null }
    farm.revision++
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'supper')
    assert.equal(new URL(await page.locator('.visit-pop').getAttribute('href'), base).searchParams.get('tab'), 'supper')
    await page.reload()
    await page.locator('.supper-menus label').nth(1).tap()
    await tap('在渡口开张')
    await tap('确认开张')
    await page.getByRole('link', { name: '去渡口看看' }).tap()
    await page.locator('.supper-landing .takeout').waitFor()
    assert.equal(new URL(page.url()).search, '?page=pond')
    for (const width of [1440, 941, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await page.locator('.pond-scene').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const reachable = await page.locator('.pond-scene').evaluate(el => {
        const scene = el.getBoundingClientRect()
        return [...el.querySelectorAll('button:not(:disabled)')].every(b => {
          const r = b.getBoundingClientRect()
          const point = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return b.contains(point) && r.left + r.width / 2 < scene.right
        })
      })
      assert.ok(reachable, width + 'px 布置不能遮挡池塘操作')
    }
    await page.locator('.supper-landing').tap()
    await page.getByText(/小徒弟抢到了番茄/).waitFor()
    await page.getByRole('link', { name: '回农场换菜单' }).tap()
    await page.locator('.farm-page .supper-letter').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('visit'), 'farm')
    assert.deepEqual(writes.map(({ action, body }) => [action, body]), [
      ['plan-save', { revision: 7, slot: 1, counts: { rice: 12, lettuce: 6, radish: 6 } }],
      ['supper-open', { revision: 9, route: 'takeout', round: 2 }],
    ])
    assert.ok(writes.every(w => w.key) && writes[0].key !== writes[1].key)
  } finally {
    await page.unroute(routes, serve)
  }
  await checkPuzzleControls(page, farm, tap)
  await checkSeedFairControls(page, farm, tap, town)
  await checkShopControls(page, farm, tap, town)
  await checkTrialControls(page, farm, structuredClone(town), tap)
}
