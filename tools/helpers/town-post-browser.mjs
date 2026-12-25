import assert from 'node:assert/strict'

async function checkMap(page) {
  const sizes = [[320, 568], [390, 844], [568, 320], [641, 900], [880, 940], [881, 760], [941, 760], [1440, 920], [1920, 1080]]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const problems = await page.locator('.post-office').evaluate(async root => {
      await document.fonts.ready
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const issues = []
      if (root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) issues.push('页面溢出')
      if (root.querySelector('.post-header').clientHeight > 90) issues.push('页头被小院样式撑高')
      const frame = root.querySelector('.post-map').getBoundingClientRect()
      const cells = [...root.querySelectorAll('.post-tile, .post-pin, .post-bridge')].map(b => b.getBoundingClientRect())
      cells.forEach((r, i) => {
        if (i < 12 && Math.min(r.width, r.height) < 44) issues.push('路块过小')
        if (r.left < frame.left || r.right > frame.right || r.top < frame.top || r.bottom > frame.bottom) issues.push('邮路超出地图')
        if (cells.slice(i + 1).some(o => o.x < r.right - 1 && o.right > r.x + 1 && o.y < r.bottom - 1 && o.bottom > r.y + 1))
          issues.push('邮路重叠')
      })
      return issues
    })
    assert.deepEqual(problems, [], width + 'px ' + problems.join('、'))
  }
}

export async function checkPost(page, tap, { town, pond }) {
  const url = new URL('/town?page=post', page.url()).href
  const api = /\/api\/v3\/me\/town(?:\/(?:pond|post-[a-z]+))?$/
  const writes = []
  const post = { active: null, letters: [], idleCar: null }
  const car = { id: 'creek', name: '皮卡', paint: '', parkedUntil: 0 }
  const broken = { status: 503, json: { code: 'operation_outcome_unknown', msg: '模拟断流' } }
  let failRead = false
  const handler = route => {
    const request = route.request()
    const action = new URL(request.url()).pathname.split('/').at(-1)
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (action === 'pond') return ok(pond)
    if (action === 'town') {
      if (failRead) { failRead = false; return route.fulfill(broken) }
      return ok(town)
    }
    const body = request.postDataJSON()
    const key = request.headers()['idempotency-key']
    writes.push({ action, body, key })
    const receipt = { action, message: '已记下' }
    if (key && writes.length > 1 && key === writes[0].key) return ok(receipt)
    assert.equal(body.revision, town.revision)
    town.revision++
    if (action === 'post-start') {
      const edge = body.car ? 1 : 3
      const banks = [0, 1].map(() => ({ entry: edge, exit: edge, tiles: '000000' }))
      post.active = { letter: body.letter, car: body.car, banks, stamps: 0, misses: [] }
      if (writes.length === 1) return route.fulfill(broken)
    } else if (action === 'post-stamp') {
      assert.equal(body.bank, post.active.stamps ? 'east' : 'west')
      assert.equal(body.tiles, '000011')
      post.active.banks[post.active.stamps++].tiles = body.tiles
    } else if (action === 'post-give') {
      assert.equal(post.active.stamps, 2)
      if (body.recipient === 'maker') {
        post.letters.push({ letter: post.active.letter, car: '', day: town.day })
        post.active = null
        failRead = true
      } else post.active.misses.push(body.recipient)
    } else {
      assert.equal(action, 'post-cancel')
      post.active = null
    }
    return ok(receipt)
  }
  const drive = page.getByRole('button', { name: '驿车绕行', exact: true })
  await page.route(api, handler)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(url)
    await page.getByText('当前版本还没开放两岸通邮。').waitFor()
    await tap('回小院')
    await page.locator('.town-beds').waitFor()
    assert.equal(await page.locator('.postal').count(), 0)
    town.post = post
    await page.reload()
    await page.locator('.postal').tap()
    await drive.waitFor()
    assert.ok(await drive.isDisabled())
    await tap('去驿站')
    await tap('两岸通邮 · 替街坊捎话')
    await tap('小邮差')
    await page.getByText('蓝布信袋').waitFor()
    await tap('摆渡婆婆')
    await tap('接信出发')
    await tap('核对原操作')
    await page.locator('.post-map').waitFor()
    assert.ok(writes[0].key)
    assert.deepEqual(writes[0], writes[1])
    assert.deepEqual(writes[0].body, { letter: 'lantern', car: '', revision: 0 })
    await checkMap(page)
    const west = page.locator('.post-bank').first().locator('button')
    await west.nth(4).press('Enter')
    await west.nth(4).press('ArrowRight')
    assert.ok(await west.nth(5).evaluate(e => e === document.activeElement))
    await page.keyboard.press('ArrowRight')
    assert.ok(await west.nth(5).evaluate(e => e === document.activeElement))
    await page.keyboard.press('Space')
    await tap('盖西岸戳')
    await page.getByText('东岸拼路').waitFor()
    await page.reload()
    await page.getByText('东岸拼路').waitFor()
    assert.ok(await west.first().isDisabled())
    await page.setViewportSize({ width: 320, height: 568 })
    for (let i = 0; i < 2; i++) {
      await tap('给个提示')
      await page.locator('.post-tile.suggested').tap()
    }
    await tap('盖东岸戳')
    const wrong = page.getByRole('button', { name: /船工阿渡/ })
    await wrong.tap()
    await page.getByText('已问过').waitFor()
    assert.ok(await wrong.isDisabled())
    await page.reload()
    await page.getByText('已问过').waitFor()
    await page.getByRole('button', { name: /灯匠棠姨/ }).tap()
    await tap('重新读取')
    await page.getByText('灯匠棠姨的回信').waitFor()
    assert.equal(writes.filter(w => w.action === 'post-give').length, 2)
    await tap('再接一封')
    await page.locator('.post-transport').waitFor()
    assert.equal(await page.locator('.post-notes [aria-pressed=true]').innerText(), '芦苇湾')
    town.parking = { ...car, parkedUntil: town.serverNow }
    await page.reload()
    await page.getByText('停车中，请先收车').waitFor()
    assert.ok(await drive.isDisabled())
    town.parking = car
    town.delivery = { crop: 'scallion', name: '小葱', count: 3, total: 8, car: car.id, readyAt: town.serverNow }
    await page.reload()
    await page.getByText('这辆车还有配送单').waitFor()
    assert.ok(await drive.isDisabled())
    // 当前车还有配送，但另一辆自家车能用，开局后车库变化不阻断续玩。
    post.idleCar = { id: 'lotus', name: '荷塘慢车', paint: '' }
    await page.reload()
    await page.getByText('荷塘慢车可出发').waitFor()
    await drive.tap()
    await tap('接信出发')
    await page.locator('.post-bridge.driven').waitFor()
    assert.equal(writes.at(-1).body.car, 'lotus')
    town.parking = null
    town.delivery = null
    post.idleCar = null
    await page.reload()
    await page.locator('.post-bridge.driven').waitFor()
    await tap('交还口信')
    const confirm = page.getByRole('dialog')
    await confirm.getByRole('button', { name: '取消' }).tap()
    await confirm.waitFor({ state: 'hidden' })
    assert.equal(post.active.car, 'lotus')
    await tap('交还口信')
    await confirm.getByRole('button', { name: '交还口信' }).tap()
    await page.locator('.post-methods').waitFor()
    assert.equal(post.active, null)
    assert.equal(post.letters.length, 1)
    assert.deepEqual(writes.map(w => w.action), ['post-start', 'post-start', 'post-stamp', 'post-stamp',
      'post-give', 'post-give', 'post-start', 'post-cancel'])

    const letters = ['lantern', 'reed', 'swallow', 'patch', 'color', 'sequel', 'spring', 'glaze', 'song']
    post.letters = ['', 'creek'].flatMap(car => letters.map(letter => ({ letter, car, day: town.day })))
    await page.reload()
    await page.locator('.post-header button').last().tap()
    await page.locator('.post-letter').waitFor()
    const index = page.locator('.post-index')
    assert.equal(await index.locator('option').count(), 18)
    await index.selectOption({ index: 14 })
    await page.getByText('说书人柳先生的回信').waitFor()
    const fits = await index.evaluate(async select => {
      await document.fonts.ready
      const ctx = document.createElement('canvas').getContext('2d')
      const style = getComputedStyle(select)
      ctx.font = style.fontSize + ' ' + style.fontFamily
      // 全站的自绘箭头已经包含在右内边距里。原生箭头才额外留位置。
      const arrow = style.appearance === 'none' ? 0 : 28
      const width = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - arrow
      return [...select.options].every(o => ctx.measureText(o.text).width <= width)
    })
    assert.ok(fits, '满册的每个信名和邮路都要在窄屏上显示完整')
    await tap('上一封')
    await page.getByText('画师小墨的回信').waitFor()
    await tap('下一封')
    await page.getByText('说书人柳先生的回信').waitFor()
    await tap('重选这封信的邮路')
    assert.equal(await page.locator('.post-notes [aria-pressed=true]').innerText(), '下回分解')
    await page.getByRole('button', { name: '重送这封信', exact: true }).waitFor()
  } finally {
    await page.unroute(api, handler)
  }
}
