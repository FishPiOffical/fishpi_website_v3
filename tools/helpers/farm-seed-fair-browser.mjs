import assert from 'node:assert/strict'
import { puzzleFixture } from './farm-puzzles.mjs'

// 只拦截本地浏览器测试的农场请求。数值穷举、互关校验、原子提交和重放另见 Rhythm 的同名测试。
export async function checkSeedFairControls(page, snapshot, tap, town) {
  const base = new URL(page.url()).origin
  const path = /\/api\/v3\/me\/farm\b/
  const sample = ['scallion', 'lettuce', 'radish', 'scallion', 'lettuce', 'radish']
  const rotated = ['scallion', 'lettuce', 'scallion', 'scallion', 'lettuce', 'scallion']
  const puzzles = puzzleFixture()
  const fair = { number: 1, total: 380, sample, pages: [], seals: [], active: null }
  const farm = { ...structuredClone(snapshot), seedFair: fair, puzzles, tablePrep: { story: 'swap', plots: [1, 24] } }
  const peer = { ownerId: '2', issue: 'db892ea0-c15d-4cf9-b57e-8edad00adca5', goal: 'cost',
    name: '互关街坊'.repeat(12), start: puzzles.sources[0].counts, target: 11, answer: null }
  let shared = true, reads = 0, finishKey
  const writes = []
  const serve = route => {
    const req = route.request(), url = new URL(req.url())
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (req.method() === 'GET') {
      if (url.pathname.endsWith('/farm')) return ok(farm)
      if (!url.pathname.endsWith('/challenges') || url.search !== '?p=1') return route.abort()
      reads++
      return ok({ page: 1, more: false, items: shared ? [peer] : [] })
    }
    const action = url.pathname.split('/').at(-1)
    const body = req.postDataJSON(), key = req.headers()['idempotency-key']
    writes.push({ action, body, key })
    if (action === 'seed-finish' && key === finishKey && key) return ok({ action, message: '已收下' })
    if (body.revision !== farm.revision) return route.fulfill({ status: 409, json: { msg: '版本变化' } })
    if (action === 'seed-join') {
      fair.active = { source: body.seedSource, plots: sample, floor: 5, rotated: null, budget: null }
    } else if (action === 'seed-rotate') {
      if (fair.active.source === 'friend' && !shared) {
        fair.active = { source: 'friend', expired: true }
        return route.fulfill({ status: 409, json: { msg: '好友题已收回' } })
      }
      Object.assign(fair.active, { rotated, budget: 5 })
    } else if (action === 'seed-finish') {
      fair.pages.push({ plots: rotated, top: 1, bottom: 5, cost: 5, day: '2024-05-10', gold: true })
      fair.seals.push({ crop: 'scallion', gold: true })
      fair.active = null
      finishKey = key
    } else if (action === 'seed-leave') fair.active = null
    else return route.fulfill({ status: 422, json: { code: 'unexpected' } })
    farm.revision++
    if (action === 'seed-finish') return route.fulfill({ status: 503, json: { msg: '回执中断' } })
    return ok({ action, message: '已记录' })
  }
  const at = selector => page.locator('.seed-fair ' + selector).first().waitFor()
  const tile = n => page.locator('.seed-tray button').nth(n - 1)
  const rotate = async () => {
    for (const n of [3, 6]) {
      await tile(n).press('Enter')
      await page.locator('.seed-choice').first().press('Space')
    }
    await tap('换好后茬，去留种')
  }
  await page.route(path, serve)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    town.farm.seedSeals = 0
    await page.goto(base + '/town')
    await page.locator('.outings .fair-shortcut').tap()
    await at('.seed-sources')
    assert.equal(new URL(page.url()).searchParams.get('visit'), 'farm')
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'seed-fair')
    assert.equal(reads, 0)
    await tap('回农场')
    await tap('混种')
    const amount = page.getByRole('spinbutton', { name: '小葱地块数' })
    await amount.fill('3')
    await page.locator('.farm-fair-entry').tap()
    await tap('互关好友')
    await at('.seed-select select')
    await tap('用这袋试种')
    await at('.seed-choices')
    assert.equal(reads, 1)
    assert.deepEqual(writes[0].body, { revision: snapshot.revision, seedSource: 'friend', ownerId: peer.ownerId, issue: peer.issue })
    shared = false
    await rotate()
    await at('.town-issue')
    assert.equal(await tile(1).count(), 0)
    await tap('重新读取')
    await tap('重新挑种袋')
    await tap('自家')
    await tap('用这袋试种')
    await at('.seed-choices')
    assert.equal(writes.at(-1).body.batch, 1)
    for (const width of [320, 390, 641, 801, 941, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const fits = await page.locator('.seed-fair').evaluate(el => {
        const frame = el.getBoundingClientRect()
        const packets = Array.from(el.querySelectorAll('.seed-packet'), b => b.getBoundingClientRect())
        return document.documentElement.scrollWidth <= innerWidth && packets.length === 6
          && packets.every(r => r.width > 60 && r.height > 60 && r.x >= frame.x && r.right <= frame.right)
          && packets[0].y === packets[2].y && packets[3].y > packets[0].bottom
          && Array.from(el.querySelectorAll('button')).every(b => b.getBoundingClientRect().height >= 44)
      })
      assert.ok(fits, width + 'px 六格试种台溢出或触控区不足')
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await rotate()
    await at('.seed-prices')
    await tile(2).tap()
    await tile(5).tap()
    assert.match(await page.locator('.seed-advice').innerText(), /同一列/)
    assert.ok(await page.locator('.seed-brief .town-cta').isDisabled())
    await tile(1).tap()
    await tap('收下金印')
    await tap('核对原操作')
    await at('.seed-stamp.gold')
    assert.equal(fair.pages.length, 1)
    assert.ok(finishKey)
    assert.deepEqual(writes.at(-1), writes.at(-2))
    await tap('带去混种预览')
    await tap('取消')
    await tap('回农场')
    await tap('混种')
    assert.equal(await amount.inputValue(), '3')
    await page.locator('.farm-fair-entry').tap()
    await tap('种子手记')
    await tap('带去混种预览')
    await tap('替换试排')
    assert.equal(await amount.inputValue(), '4')
    assert.equal(await page.getByRole('spinbutton', { name: '生菜地块数' }).inputValue(), '2')
    assert.deepEqual(writes.map(w => w.action), ['seed-join','seed-rotate','seed-leave','seed-join','seed-rotate','seed-finish','seed-finish'])
    delete farm.seedFair
    await page.goto(base + '/farm?tab=seed-fair')
    await page.locator('.farm-tabs').waitFor()
    assert.equal(await page.locator('.farm-fair-entry, .seed-fair').count(), 0)
    console.log('种子会小院直达、好友收回、键盘与触屏、恢复、草稿确认和旧版回退通过')
  } finally {
    delete town.farm.seedSeals
    await page.unroute(path, serve)
  }
}
