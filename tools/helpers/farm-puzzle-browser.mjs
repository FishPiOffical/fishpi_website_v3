import assert from 'node:assert/strict'
import { puzzleFixture } from './farm-puzzles.mjs'

// 此处只拦截隔离快照，实际互关、版本、幂等和事务由 Rhythm 的 FarmChallengeTest 覆盖。
export async function checkPuzzleControls(page, snapshot, tap) {
  const base = new URL(page.url()).origin
  const farm = structuredClone(snapshot)
  const path = /\/api\/v3\/me\/farm\b/
  const writes = []
  let reads = 0, listed = true
  const issue = 'db892ea0-c15d-4cf9-b57e-8edad00adca5'
  const puzzles = farm.puzzles = puzzleFixture()
  const start = puzzles.sources[0].counts
  const peer = { ownerId: '2', issue, goal: 'cost', start, name: '街坊的题'.repeat(12), target: 11, answer: null }
  const serve = async route => {
    const req = route.request(), url = new URL(req.url())
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (req.method() === 'GET') {
      if (url.pathname.endsWith('/farm')) return ok(farm)
      if (url.pathname.endsWith('/challenges') && url.search === '?p=1') {
        reads++
        return ok({ page: 1, more: false, items: listed ? [peer] : [] })
      }
      return route.abort()
    }
    const action = url.pathname.split('/').at(-1)
    const body = req.postDataJSON()
    writes.push({ action, body, key: req.headers()['idempotency-key'] })
    if (action === 'puzzle-create')
      puzzles.post = { goal: body.goal, start, target: 11, answer: body.counts, best: 10, shared: false }
    else if (action === 'puzzle-share' || action === 'puzzle-hide') puzzles.post.shared = action === 'puzzle-share'
    else if (action === 'puzzle-answer') {
      if (!listed) return route.fulfill({ status: 403, json: { code: 'forbidden', msg: '无权访问' } })
      peer.answer = body.counts
      peer.best = 10
    } else return route.fulfill({ status: 422, json: { code: 'unexpected' } })
    farm.revision++
    return ok({ action, message: '已记录' })
  }
  const grid = page.locator('.puzzle-grid')
  const choose = index => grid.locator('button').nth(index - 1).tap()
  const done = () => page.locator('.farm-puzzle[aria-busy=false]').waitFor()
  await page.route(path, serve)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + '/town?visit=farm&tab=mix')
    const scallion = page.getByRole('spinbutton', { name: '小葱地块数' })
    await scallion.fill('4')
    await tap('渡口开饭')
    await page.locator('.supper-choice').last().tap()
    await scallion.fill('2')
    await tap('街坊出题')
    await tap('回农场')
    await tap('混种')
    assert.equal(await scallion.inputValue(), '4', '切到题桌不能清空混种试排')
    await tap('渡口开饭')
    assert.equal(await scallion.inputValue(), '2', '渡口备菜也要保留原来的试排')
    await tap('街坊出题')
    await tap('给点提示')
    assert.match(await page.locator('.puzzle-verdict').innerText(), /萝卜/)
    const rules = page.locator('.puzzle-rules')
    await rules.locator('summary').press('Enter')
    assert.match(await rules.innerText(), /收成值 24 币.*向上取整是 20 币/)
    assert.equal(await rules.locator('tbody tr').count(), 6)
    await rules.locator('summary').press('Enter')
    await grid.locator('button').nth(5).press('Space')
    await page.getByRole('button', { name: '换成生菜' }).press('Enter')
    assert.ok(await page.getByRole('button', { name: '交卷' }).isEnabled())
    await tap('少占地')
    await choose(1)
    await tap('留空')
    await page.locator('.puzzle-grid .swapped').waitFor()
    assert.equal(writes.length, 0)
    await page.reload()
    await page.getByRole('button', { name: '少占地', pressed: true }).waitFor()
    assert.equal(new URL(await page.locator('.visit-pop').getAttribute('href'), base).searchParams.get('puzzle'), 'land')
    assert.equal(await page.locator('.farm-tools').count(), 0)
    await tap('我出题')
    assert.ok(await page.getByRole('button', { name: '少等待' }).isDisabled())
    await choose(6)
    await tap('换成生菜')
    await tap('保存私题')
    await page.getByText('仅自己可见', { exact: true }).waitFor()
    await tap('挂给互关好友')
    await tap('取消')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    assert.equal(writes.length, 1)
    await tap('挂给互关好友')
    await tap('确认挂出')
    await tap('收回题目')
    await page.getByText('仅自己可见', { exact: true }).waitFor()
    assert.equal(reads, 0)
    await tap('好友题')
    await grid.waitFor()
    assert.equal(reads, 1)
    await choose(6)
    for (const width of [320, 390, 660, 661, 768, 940, 941, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1024 })
      await page.locator('.puzzle-desk').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const fit = await page.locator('.farm-puzzle').evaluate(el => {
        const rect = cls => el.querySelector(cls).getBoundingClientRect()
        const desk = rect('.puzzle-desk'), score = rect('.puzzle-score')
        const tray = rect('.puzzle-tray')
        const controls = el.querySelectorAll('.puzzle-seeds button, .puzzle-grid button')
        return controls.length === 12 && document.documentElement.scrollWidth <= innerWidth &&
          tray.bottom <= desk.bottom + 1 && (desk.right <= score.left + 1 || desk.bottom <= score.top + 1) &&
          [...controls].every(button => {
            const r = button.getBoundingClientRect()
            return button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          })
      })
      assert.ok(fit, width + 'px 试排卡片或作物被遮挡')
    }
    await tap('换成生菜')
    await tap('交卷')
    await done()
    await page.getByText(/已通过。还可以再试/).first().waitFor()
    await choose(6)
    await tap('换成小葱')
    listed = false
    await tap('更新成绩')
    await page.locator('.town-issue').waitFor()
    assert.equal(await grid.count(), 0)
    await tap('重新读取')
    await done()
    assert.equal(await grid.count(), 0)
    // 同一好友重新挂题也是新的一期，不能把旧解法带过去或默认代选。
    listed = true
    peer.issue = 'eb892ea0-c15d-4cf9-b57e-8edad00adca5'
    peer.answer = null
    delete peer.best
    await tap('刷新题目')
    const select = page.locator('.puzzle-select select')
    assert.equal(await select.inputValue(), '')
    assert.equal(await grid.count(), 0)
    assert.equal(await select.locator('option[value="' + issue + '"]').count(), 0)
    await select.selectOption(peer.issue)
    await grid.waitFor()
    assert.equal(await grid.locator('.swapped').count(), 0)
    await tap('回农场')
    await page.locator('.farm-tabs').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('puzzle'), null)
    await tap('街坊出题')
    delete farm.puzzles
    await page.locator('.farm-page > .town-path').getByRole('button', { name: '刷新' }).tap()
    await page.locator('.farm-items').waitFor()
    assert.equal(await page.locator('.farm-challenge-entry, .farm-puzzle').count(), 0)
    assert.deepEqual(writes.map(w => w.action), ['puzzle-create','puzzle-share','puzzle-hide','puzzle-answer','puzzle-answer'])
    assert.deepEqual(writes[0].body, { revision: snapshot.revision, source: 1, goal: 'cost', counts: { scallion: 2, lettuce: 3, radish: 1 } })
    assert.deepEqual(writes[3].body, { revision: snapshot.revision + 3, ownerId: '2', issue, counts: writes[0].body.counts })
    assert.ok(writes.every(w => w.key) && new Set(writes.map(w => w.key)).size === writes.length)
  } finally {
    await page.unroute(path, serve)
  }
}
