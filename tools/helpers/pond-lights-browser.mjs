import assert from 'node:assert/strict'

async function checkSize(page) {
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390], [940, 890], [941, 780], [1024, 768], [1440, 920]]) {
    await page.setViewportSize({ width, height })
    const issues = await page.locator('.ferry-lights').evaluate(async root => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const problems = []
      if (root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) problems.push('页面溢出')
      if (root.querySelector('.lights-header').clientHeight > 72) problems.push('标题换行')
      const field = root.querySelector('.lanterns')
      if (field?.clientWidth) {
        const bounds = field.getBoundingClientRect()
        const pieces = [...field.querySelectorAll('button')].map(button => button.getBoundingClientRect())
        if (pieces.length !== 8) problems.push('灯数')
        pieces.forEach((r, i) => {
          if (r.width < 44 || r.height < 44 || r.left < bounds.left || r.right > bounds.right ||
            r.top < bounds.top || r.bottom > bounds.bottom) problems.push('灯号越界或点击区域太小')
          if (pieces.slice(i + 1).some(o => o.x < r.right && o.right > r.x && o.y < r.bottom && o.bottom > r.y))
            problems.push('灯号重叠')
        })
      }
      for (const b of root.querySelectorAll('button')) {
        if (b.clientWidth && b.scrollWidth > b.clientWidth + 1) problems.push(b.innerText + '溢出')
      }
      return problems
    })
    assert.deepEqual(issues, [], width + 'px ' + issues.join('、'))
  }
  await page.setViewportSize({ width: 390, height: 844 })
}

export async function checkLights(page, tap, { town, pond }) {
  const link = new URL('/town?page=pond&tab=lights', page.url()).href
  const route = /\/api\/v3\/me\/town(?:\/pond(?:\/light-[a-z]+)?)?$/
  const root = page.locator('.ferry-lights')
  const button = name => root.getByRole('button', { name, exact: true })
  const lamps = root.locator('.lanterns button')
  const lit = () => lamps.evaluateAll(items => items.map(b => Number(b.getAttribute('aria-pressed') === 'true')).join(''))
  const writes = []
  const lost = { status: 503, json: { code: 'operation_outcome_unknown', msg: '模拟断线' } }
  let breakRead = false
  const handler = r => {
    const req = r.request()
    const action = new URL(req.url()).pathname.split('/').at(-1)
    const ok = data => r.fulfill({ json: { code: 0, data } })
    if (action === 'town') return ok(town)
    if (action === 'pond') {
      if (breakRead) { breakRead = false; return r.fulfill(lost) }
      return ok(pond)
    }
    const key = req.headers()['idempotency-key']
    assert.ok(key)
    const body = req.postDataJSON()
    const repeated = writes.some(w => w.key === key)
    writes.push({ action, body, key })
    const receipt = { action, message: '已确认' }
    if (repeated) return ok(receipt)
    assert.equal(pond.revision, body.revision)
    pond.revision++
    if (action === 'light-start') {
      pond.lights.active = { color: body.color, pattern: body.pattern, initial: '11001001' }
      if (writes.length === 1) return r.fulfill(lost)
    } else if (action === 'light-finish') {
      const { color, pattern } = pond.lights.active
      pond.lights = { active: null, pages: [{ color, pattern, contributed: true, at: pond.serverNow }] }
      Object.assign(pond.ferry, { total: 1, stage: 1, thisWeek: 1, contributed: true })
      pond.contributions = 1
      breakRead = true
    } else {
      assert.equal(action, 'light-cancel')
      pond.lights.active = null
    }
    return ok(receipt)
  }
  await page.route(route, handler)
  try {
    await page.goto(link)
    await page.getByText('当前版本还没开放渡口点灯。').waitFor()
    await tap('回池塘')
    await page.getByRole('heading', { name: '一起修渡口' }).waitFor()
    assert.equal(await page.locator('.winter-trip').count(), 0)
    pond.lights = { active: null, pages: [] }
    await page.goto(new URL('/town', link).href)
    await page.locator('.outings .winter').tap()
    await button('点亮自家灯').waitFor()
    await checkSize(page)
    await tap('日月')
    await tap('点亮自家灯')
    await tap('核对原操作')
    await lamps.first().waitFor()
    assert.deepEqual(writes[0], writes[1])
    assert.deepEqual(writes[0].body, { revision: 0, color: 'mix', pattern: 'snake' })
    await checkSize(page)
    assert.ok(await button('点亮渡口').isDisabled())
    await lamps.nth(2).press('ArrowRight')
    assert.ok(await lamps.nth(3).evaluate(b => b === document.activeElement))
    await page.keyboard.press('Space')
    assert.equal(await lit(), '11111000')
    await page.locator('.lights-header button').last().tap()
    await tap('回到灯阵')
    assert.equal(await lit(), '11111000')
    await page.locator('.town-home .town-purse').tap()
    await page.locator('#garden-ledger').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('pondTab'), 'lights')
    await tap('回渡口点灯')
    await button('上一步').waitFor()
    assert.equal(await lit(), '11111000')
    await tap('上一步')
    assert.equal(await lit(), '11001001')
    await lamps.first().tap()
    await tap('重摆')
    assert.equal(await lit(), '11001001')
    await lamps.last().tap()
    assert.equal(writes.length, 2)
    await page.reload()
    await button('提示').waitFor()
    assert.equal(await lit(), '11001001')
    for (let i = 0; i < 2; i++) {
      await tap('提示')
      await root.locator('button.hinted').tap()
    }
    assert.equal(await lit(), '11111111')
    // 请求太快时要保留已经解开的灯阵，由玩家手动重试。
    await page.route(/\/town\/pond\/light-finish$/, r => r.fulfill({
      status: 429, json: { code: 'too_many_requests' },
    }), { times: 1 })
    await tap('点亮渡口')
    await root.getByText(/操作过于频繁/).waitFor()
    await tap('重新读取')
    await root.locator('.town-issue').waitFor({ state: 'hidden' })
    assert.equal(await lit(), '11111111')
    assert.equal(writes.length, 2)
    await tap('点亮渡口')
    await tap('重新读取')
    await button('保存灯景').waitFor()
    assert.equal(writes.length, 3)
    assert.deepEqual(writes.at(-1).body, { revision: 1, switches: '00010010' })
    await root.getByText('本周 1 人参与', { exact: false }).waitFor()
    await checkSize(page)
    await tap('保存灯景')
    const preview = page.locator('dialog img[alt="渡口灯景导出预览"]')
    await preview.waitFor()
    assert.deepEqual(await preview.evaluate(async img => {
      await img.decode()
      return [img.naturalWidth, img.naturalHeight, img.src.startsWith('blob:')]
    }), [1536, 1024, true])
    // 直达时不加载冬日画册。明暗主题下预览必须有底色，保存链接也要有独立的点击区域。
    const previewStyles = await root.locator('dialog[open]').evaluate(dialog => {
      const html = document.documentElement
      const original = html.getAttribute('data-theme')
      try {
        return ['classic', 'classic-dark'].map(theme => {
          html.setAttribute('data-theme', theme)
          const background = getComputedStyle(dialog).backgroundColor
          const save = dialog.querySelector('a[download]')
          return background === getComputedStyle(dialog.closest('.ferry-lights')).backgroundColor &&
            background !== 'rgba(0, 0, 0, 0)' && getComputedStyle(save).backgroundColor !== 'rgba(0, 0, 0, 0)' &&
            save.getBoundingClientRect().height >= 44
        })
      } finally {
        if (original === null) html.removeAttribute('data-theme')
        else html.setAttribute('data-theme', original)
      }
    })
    assert.deepEqual(previewStyles, [true, true])
    await tap('关闭预览')
    // 共建满档后人数仍可增长。下周天灯重新计数，保留小铺和个人上周的点灯记录。
    Object.assign(pond.ferry, { total: 16, stage: 3, thisWeek: 15 })
    const sky = root.locator('.lantern-view canvas')
    await page.locator('.town-path .town-reload').tap()
    await root.getByText(/本周 15 人参与/).waitFor()
    await root.getByText(/天灯最多展示 12 盏/).waitFor()
    assert.match(await sky.getAttribute('aria-label'), /摆渡小铺，空中有12盏天灯/)
    pond.serverNow = pond.ferry.nextWeek
    pond.nextDay = pond.serverNow + 86400000
    Object.assign(pond.ferry, { thisWeek: 0, contributed: false, nextWeek: pond.serverNow + 7 * 86400000 })
    await page.locator('.town-path .town-reload').tap()
    await root.getByText('本周还没参与').waitFor()
    await root.getByText(/本周 0 人参与.*累计 16 次/).waitFor()
    await root.locator('.memory').getByText(/计入共建/).waitFor()
    assert.match(await sky.getAttribute('aria-label'), /摆渡小铺/)
    assert.doesNotMatch(await sky.getAttribute('aria-label'), /天灯/)
    await tap('晚霞游龙，未收集')
    assert.equal(await button('晚霞').getAttribute('aria-pressed'), 'true')
    await tap('点亮自家灯')
    await button('收起灯阵').tap()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '取消', exact: true }).tap()
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(writes.length, 4)
    await button('收起灯阵').tap()
    await dialog.getByRole('button', { name: '收起灯阵', exact: true }).tap()
    await button('点亮自家灯').waitFor()
    assert.deepEqual(writes.at(-1).body, { revision: 3 })
    await tap('回池塘')
    await page.locator('.winter-trip').tap()
    await tap('回小院')
    await page.locator('.winter').getByText('灯册 1/9').waitFor()
    console.log('渡口点灯的旧版回退、入口、灯阵、钱包返回、断线重读、导出、换周和收灯验证通过')
  } finally {
    await page.unroute(route, handler)
  }
}
