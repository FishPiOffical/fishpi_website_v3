import assert from 'node:assert/strict'

async function checkSize(page, board) {
  for (const [width, height] of [[320, 568], [568, 320], [820, 1024], [941, 740], [1280, 800], [1920, 1080], [390, 844]]) {
    await page.setViewportSize({ width, height })
    const errors = await board.evaluate(async root => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const issues = []
      if (document.documentElement.scrollWidth > innerWidth) issues.push('页面溢出')
      const panel = root.querySelector('.winter-book')
      const handle = document.querySelector('.fp-set-handle')?.getBoundingClientRect()
      const heading = panel.querySelector('h2')?.getBoundingClientRect()
      if (handle && heading && heading.left < handle.right) issues.push('左侧设置入口遮住标题')
      const nav = root.querySelector('.winter-nav')
      if (nav && nav.getBoundingClientRect().top < panel.getBoundingClientRect().top) issues.push('导航被裁切')
      const scene = root.querySelector('.winter-landscape')
      await scene.decode()
      const ticket = root.querySelector('.winter-ticket')?.getBoundingClientRect()
      const name = root.querySelector('.winter-name').getBoundingClientRect()
      if (ticket && name.bottom > ticket.top && name.right > ticket.left) issues.push('展签挡住标题')
      for (const child of root.querySelectorAll('.winter-book, .winter-ledge, .winter-choices, .curio-grid, button, .winter-pair')) {
        if (child.clientWidth && child.scrollWidth > child.clientWidth + 1) issues.push(child.className || child.innerText)
      }
      return issues
    })
    assert.deepEqual(errors, [], width + 'px ' + errors.join('、'))
  }
}

// 浏览器对同一透明贴图的缩放有舍入差。记录真正交给画布的文字、图片及裁切坐标，仍让浏览器绘制和解码 PNG。
async function readExport(page, tap, action) {
  await page.evaluate(() => {
    const entries = []
    const proto = CanvasRenderingContext2D.prototype
    const original = { drawImage: proto.drawImage, fillText: proto.fillText }
    for (const [method, operation] of Object.entries(original)) {
      proto[method] = function (item, ...args) {
        if (this.canvas.width === 1080 && this.canvas.height === 1440) {
          entries.push([method, method === 'drawImage' ? item.src : item, ...args])
        }
        return operation.call(this, item, ...args)
      }
    }
    window.finishPrintCheck = () => {
      Object.assign(proto, original)
      delete window.finishPrintCheck
      return entries
    }
  })
  await tap(action)
  const preview = page.locator('dialog .export-view img')
  assert.deepEqual(await preview.evaluate(async img => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }), [1080, 1440])
  const instructions = await page.evaluate(() => window.finishPrintCheck())
  const filename = await page.locator('dialog a[download]').getAttribute('download')
  await tap('关闭预览')
  await page.locator('dialog[open]').waitFor({ state: 'detached' })
  assert.ok(instructions.some(([method]) => method === 'fillText'))
  assert.ok(instructions.some(([method]) => method === 'drawImage'))
  return { instructions, filename }
}

export async function checkExhibitBrowser(page, tap, { town, pond }) {
  const path = new URL('/town?page=exhibit', page.url())
  const board = page.locator('.winter-exhibit')
  const button = name => board.getByRole('button', { name, exact: true })
  const choose = async (key, ids) => {
    for (const id of ids) await board.locator('[data-' + key + '="' + id + '"]').tap()
  }
  const api = /\/api\/v3\/me\/town(?:\/(?:pond|stamp|exhibit-[a-z]+))?$/
  const exhibit = { choices: [], active: null, edition: null }
  const writes = []
  const question = ['boat', 'basket', 'mail']
  const broken = { status: 503, json: { code: 'operation_outcome_unknown', msg: '展品回执中断' } }
  let failRead = false, reads = 0
  const handler = route => {
    const req = route.request()
    const action = new URL(req.url()).pathname.split('/').at(-1)
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (action === 'pond') { reads++; return ok(pond) }
    if (action === 'town') {
      reads++
      if (failRead) { failRead = false; return route.fulfill(broken) }
      return ok(town)
    }
    const body = req.postDataJSON()
    const key = req.headers()['idempotency-key']
    assert.ok(key)
    const found = writes.find(w => w.key === key)
    writes.push({ action, body, key })
    const receipt = { action, message: '已保存' }
    if (found) {
      assert.deepEqual(writes.at(-1), found)
      return ok(receipt)
    }
    assert.equal(body.revision, town.revision++)
    if (action === 'stamp') {
      town.stamps.push({ day: town.day, stop: body.stop })
      exhibit.choices.push({ ...town.stamps[0], piece: 'stamp-' + body.stop })
    } else if (action === 'exhibit-start') {
      const item = body.piece === 'lights' ? { piece: 'lights', stop: 'pond', day: town.day }
        : exhibit.choices.find(m => m.piece === body.piece)
      assert.ok(item)
      exhibit.active = { ...item, revisited: false }
      if (writes.length === 2) return route.fulfill(broken)
    } else if (action === 'exhibit-revisit') {
      assert.deepEqual(body.steps, ['walk', 'arrive', 'stamp'])
      exhibit.active.revisited = true
    } else if (action === 'exhibit-bind') {
      const { piece, day, stop } = exhibit.active
      exhibit.edition = { piece, day, stop, boundDay: town.day, cover: body.cover, question: body.question, edition: 1 }
      exhibit.active = null
      failRead = true
    } else {
      assert.equal(action, 'exhibit-cancel')
      exhibit.active = null
    }
    return ok(receipt)
  }
  await page.route(api, handler)
  try {
    await page.goto(path.href)
    await page.getByText('当前版本还没开放三年小展。').waitFor()
    await tap('回小院')
    await page.locator('.town-beds').waitFor()
    assert.equal(await page.locator('.outings .showcase').count(), 0)
    Object.assign(town, { stamps: [], album: null, exhibit })
    await page.reload()
    await page.locator('.outings .showcase').tap()
    await tap('去盖一枚章')
    await tap('盖章')
    await tap('带章回三年小展')
    await button('摆上展台').waitFor()
    await checkSize(page, board)
    await tap('摆上展台')
    await tap('核对原操作')
    await button('重温这段回忆').waitFor()
    assert.deepEqual(writes[1].body, { revision: 1, piece: 'stamp-home' })
    assert.deepEqual(writes[2], writes[1])
    await page.reload()
    await choose('step', ['stamp', 'walk', 'arrive'])
    await tap('重温这段回忆')
    await board.locator('.winter-error').waitFor()
    assert.equal(writes.length, 3)
    await tap('重排')
    await choose('step', ['walk', 'arrive', 'stamp'])
    await tap('重温这段回忆')
    await button('定稿并保存').waitFor()
    await page.reload()
    await choose('frame', ['lamp'])
    await choose('curio', [...question, 'mail'])
    assert.ok(await button('定稿并保存').isDisabled())
    await board.locator('[data-curio=mail]').press('Space')
    await page.locator('.town-purse').tap()
    await tap('回三年小展')
    assert.equal(await board.locator('.curio-grid [aria-pressed=true]').count(), 3)
    await board.locator('summary').tap()
    await checkSize(page, board)
    await board.locator('summary').tap()
    await tap('定稿并保存')
    await tap('重新读取')
    await button('分享题卡').waitFor()
    assert.equal(writes.length, 5)
    assert.deepEqual(writes[4].body, { revision: 3, cover: 'lamp', question })
    await checkSize(page, board)
    assert.doesNotMatch(await board.innerText(), /XZ-/)
    const personal = await readExport(page, tap, '导出小展')
    assert.match(JSON.stringify(personal.instructions), /桃花小院章/)
    await tap('分享题卡')
    const link = '/town/riddle#XZ-1874'
    assert.equal(await board.locator('a[target=_blank]').getAttribute('href'), link)
    assert.doesNotMatch(await board.innerText(), /桃花小院|2026-|小满|gardener/)
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }))
    await tap('复制链接')
    await board.getByText('复制受限，请手动复制上方的链接').waitFor()
    assert.equal(await board.locator('input').inputValue(), path.origin + link)
    await tap('复制题码')
    assert.equal(await board.locator('input').inputValue(), 'XZ-1874')
    const card = await readExport(page, tap, '导出匿名题卡')
    assert.equal(card.filename, '小镇留题-XZ-1874.png')
    assert.doesNotMatch(JSON.stringify(card.instructions), /桃花小院|2026-|小满|gardener|第 1 版|seals\.webp/)
    assert.equal(card.instructions.filter(([method]) => method === 'drawImage').length, 7)
    // 换了展品、日期和版次，同一谜面导出的内容仍须一致。
    Object.assign(exhibit.edition, { piece: 'supper', day: null, stop: 'pond', edition: 2, boundDay: '2026-12-19' })
    town.revision = 10
    await page.reload()
    await tap('分享题卡')
    assert.deepEqual(await readExport(page, tap, '导出匿名题卡'), card)
    await tap('返回小展')

    exhibit.choices.push(...['farm', 'valley', 'delivery', 'market', 'pond'].map(stop => ({ piece: 'stamp-' + stop, stop, day: town.day })),
      { piece: 'shop', stop: 'farm', day: town.day })
    pond.revision = 5
    pond.lights = { active: null, pages: [{ at: pond.serverNow, color: 'sun', pattern: 'ring', contributed: false }] }
    await page.reload()
    await tap('重新布展')
    await tap('下一页')
    await choose('piece', ['shop'])
    await tap('摆上展台')
    await button('查看原版').waitFor()
    assert.deepEqual(writes.at(-1).body, { revision: 10, piece: 'shop', farmRevision: town.farm.revision })
    await tap('查看原版')
    await tap('继续草稿')
    const cancel = async () => {
      await tap('放弃草稿')
      await page.getByRole('dialog').getByRole('button', { name: '放弃这次草稿' }).tap()
      await button('重新布展').waitFor()
    }
    await cancel()
    await tap('重新布展')
    await tap('下一页')
    await choose('piece', ['lights'])
    await tap('摆上展台')
    await button('查看原版').waitFor()
    assert.deepEqual(writes.at(-1).body, { revision: 12, piece: 'lights', pondRevision: 5 })
    await cancel()
    assert.equal(exhibit.edition.edition, 2)

    // 访客不恢复登录。只允许读取公共页面，自输入和换题开始，小镇请求数不再变化。
    const previous = [reads, writes.length]
    const noLogin = route => route.fulfill({ status: 401, json: { code: 'unauthorized' } })
    const refresh = '**/api/v3/auth/refresh'
    await page.route(refresh, noLogin)
    try {
      await page.goto(path.origin + link)
      await button('核对摆法').waitFor()
      await checkSize(page, board)
      await choose('curio', [...question].reverse())
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('fp:api-offline')))
      assert.equal(await board.locator('.curio-grid [aria-pressed=true]').count(), 3)
      assert.equal(page.url(), path.origin + link)
      await tap('核对摆法')
      assert.match(await board.locator('.winter-error').innerText(), /左右/)
      await tap('再给点提示')
      await tap('清空重摆')
      await choose('curio', question)
      await tap('核对摆法')
      await tap('再玩一次')
      await tap('换个题码')
      await board.locator('input').fill('XZ-1875')
      await tap('打开题卡')
      await board.getByText(/题码不对/).waitFor()
      await board.locator('input').fill('1874')
      await board.locator('input').press('Enter')
      await button('核对摆法').waitFor()
      assert.equal(page.url(), path.origin + link)
      assert.deepEqual([reads, writes.length], previous)
    } finally {
      await page.unroute(refresh, noLogin)
    }
    console.log('三年小展旧版、盖章、重访、断流重试、跨仓库版本、换展、匿名导出与游客答题通过')
  } finally {
    await page.unroute(api, handler)
  }
}
