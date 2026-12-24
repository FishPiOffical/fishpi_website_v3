import assert from 'node:assert/strict'

async function checkPins(page) {
  for (const width of [320, 390, 466, 640, 940, 941, 1080, 1440]) {
    await page.setViewportSize({ width, height: 940 })
    const result = await page.locator('.trail-map').evaluate(async map => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const issues = []
      const board = map.closest('.trail-board')
      const view = map.getBoundingClientRect()
      if (document.documentElement.scrollWidth > innerWidth || board.scrollWidth > board.clientWidth) issues.push('内容出界')
      const hits = []
      for (const button of map.querySelectorAll('button')) {
        const rect = button.getBoundingClientRect()
        const name = button.textContent.trim()
        if (rect.height < 44 || rect.width < 44) issues.push(name + '点按区过小')
        if (rect.left < view.left || rect.right > view.right || rect.top < view.top || rect.bottom > view.bottom)
          issues.push(name + '超出地图')
        if (!button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)))
          issues.push(name + '被遮挡')
        if (hits.some(r => rect.x < r.right && rect.right > r.x && rect.y < r.bottom && rect.bottom > r.y))
          issues.push(name + '与其他地点重叠')
        hits.push(rect)
      }
      return issues
    })
    assert.deepEqual(result, [], width + 'px ' + result.join(' '))
  }
  await page.setViewportSize({ width: 390, height: 844 })
}

// 用可变的本人手记模拟另一个页面开始活动。只检查客户端发出的操作与当前 GET 的投影。
export async function checkTrail(page, pond, tap, checkScene) {
  const original = structuredClone(pond)
  const pet = { id: '12', name: '小苇', species: 'hexiaotun', exploration: true, expression: false, busy: false, seat: false }
  const trail = { active: null, pages: [], pet }
  const writes = []
  const endpoint = '**/api/v3/me/town/pond/trail-*'
  const handler = async route => {
    const request = route.request()
    const action = new URL(request.url()).pathname.split('/').at(-1)
    const input = request.postDataJSON()
    assert.equal(request.method(), 'POST')
    assert.ok(request.headers()['idempotency-key'])
    writes.push({ action, ...input })
    if (action === 'trail-start') {
      trail.active = { story: 'basket', route: 'track', petId: '12', steps: [], miss: '', hint: '', clue: '找柳岸' }
    } else if (action === 'trail-walk') {
      Object.assign(trail.active, { petId: '', clue: '找水车' })
    } else if (input.spot === 'market') {
      Object.assign(trail.active, { miss: 'market', hint: '看看树下' })
    } else {
      const run = trail.active
      run.steps.push(input.spot)
      Object.assign(run, { miss: '', hint: '', clue: run.steps.length === 1 ? '找荷丛' : '找码头' })
      if (run.steps.length === 3) {
        trail.pages.push({ story: run.story, route: run.route, petName: '', steps: run.steps, at: pond.serverNow })
        trail.active = null
      }
    }
    pond.revision++
    return route.fulfill({ json: { code: 0, data: { action, message: '已记录' } } })
  }
  await page.route(endpoint, handler)
  try {
    pond.trail = trail
    await tap('第二章，池塘来信')
    await checkScene(page, '.pond-tabs [aria-label="荷塘小路"]')
    await tap('荷塘小路')
    await page.locator('.episode').first().waitFor()
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'trail')
    assert.equal(await page.locator('.episode:disabled').count(), 2)
    await checkPins(page)
    await page.locator('.paths button').last().tap()
    assert.ok(await page.locator('.together').isDisabled())
    const school = page.getByRole('link', { name: '去家园上课' })
    assert.ok(await school.isVisible())
    assert.match(await school.getAttribute('href'), /#pet-school-expression$/)
    await page.locator('.paths button').first().tap()
    await tap('带小苇同行 · 探索')
    const board = page.locator('.trail-board[aria-busy="false"]')
    await page.locator('.spot').first().waitFor()
    await board.waitFor()
    await checkPins(page)
    await tap('茶摊')
    await page.getByText('茶摊没找到。看看树下').waitFor()
    await tap('柳岸')
    await page.locator('.spot.visited').waitFor()
    await board.waitFor()
    await checkPins(page)
    pet.busy = true
    trail.active.clue = null
    await tap('回渡口歇歇')
    await tap('荷塘小路')
    await page.getByText('伙伴暂时不能同行').waitFor()
    assert.equal(await page.locator('.spot[aria-disabled=true]').count(), 6)
    await page.setViewportSize({ width: 320, height: 545 })
    await tap('改为步行')
    await page.getByText('找水车', { exact: true }).waitFor()
    await page.waitForFunction(() => {
      const stage = document.querySelector('.trail-stage')
      const bounds = stage.getBoundingClientRect()
      return stage === document.activeElement && bounds.top >= 0 && bounds.bottom <= innerHeight + 1
    })
    await page.setViewportSize({ width: 390, height: 844 })
    const mill = page.getByRole('button', { name: '水车', exact: true })
    await page.locator('.spot.visited').press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    assert.ok(await mill.evaluate(button => document.activeElement === button))
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.locator('.spot:focus').getAttribute('aria-label'), '荷丛')
    await page.keyboard.press('ArrowRight')
    assert.ok(await mill.evaluate(button => document.activeElement === button))
    await page.keyboard.press('Enter')
    await page.getByText('找码头', { exact: true }).waitFor()
    await tap('码头')
    await page.locator('.ending').waitFor()
    await tap('回忆 1')
    await tap('沿岸追踪 · 步行')
    await tap('去下一段 · 追船找信')
    assert.match(await page.locator('.trail-picture').getAttribute('src'), /summer-night/)
    assert.deepEqual(writes, [
      { action: 'trail-start', story: 'basket', route: 'track', petId: '12', revision: 0 },
      { action: 'trail-step', spot: 'market', revision: 1 }, { action: 'trail-step', spot: 'willow', revision: 2 },
      { action: 'trail-walk', revision: 3 }, { action: 'trail-step', spot: 'mill', revision: 4 },
      { action: 'trail-step', spot: 'pier', revision: 5 },
    ])
  } finally {
    await page.unroute(endpoint, handler)
    delete pond.trail
    Object.assign(pond, original)
  }
  await tap('小院')
  await page.locator('.town-beds').waitFor()
}
