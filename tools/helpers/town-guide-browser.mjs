import assert from 'node:assert/strict'
import { cultivationImage } from '../../src/utils/cultivationImages.ts'

async function checkLayout(page, board) {
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [667, 375], [740, 900], [820, 1024], [844, 390], [841, 670], [940, 768],
    [1024, 768], [1199, 900], [1200, 900], [1440, 930], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    const issues = await board.evaluate(async root => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const failures = []
      if (document.documentElement.scrollWidth > innerWidth || root.scrollWidth > root.clientWidth + 1) failures.push('页面溢出')
      if (root.querySelector('.guide-head').clientHeight > 75) failures.push('标题被撑高')
      for (const parent of root.querySelectorAll('.guide-map, .guide-sheet, .guide-routes, .guide-location, .guide-thirds')) {
        if (parent.scrollWidth > parent.clientWidth + 1) failures.push(parent.className + ' 溢出')
      }
      const marker = root.querySelector('.guide-focus i')
      if (marker) {
        const rect = marker.getBoundingClientRect()
        const frame = marker.parentElement.getBoundingClientRect()
        const x = frame.left + frame.width * parseFloat(marker.style.left) / 100
        const y = frame.top + frame.height * parseFloat(marker.style.top) / 100
        if (Math.abs(rect.left + rect.width / 2 - x) > 1 || Math.abs(rect.top + rect.height / 2 - y) > 1)
          failures.push('线索圈偏离画面细节')
        if (rect.left < frame.left || rect.top < frame.top || rect.right > frame.right || rect.bottom > frame.bottom)
          failures.push('线索圈超出原画')
      }
      for (const button of root.querySelectorAll('.guide-pin, .guide-sheet button, .guide-routes button')) {
        if (!button.clientWidth) continue
        const rect = button.getBoundingClientRect()
        if (rect.height < 43 || rect.width < 43) failures.push(button.textContent + ' 点击区域太小')
        if (button.scrollWidth > button.clientWidth + 1) failures.push(button.textContent + ' 文字溢出')
        if (button.matches('.guide-pin')) {
          const area = button.parentElement.getBoundingClientRect()
          if (rect.left < area.left || rect.right > area.right || rect.top < area.top || rect.bottom > area.bottom)
            failures.push(button.textContent + ' 路牌出界')
        }
      }
      return failures
    })
    assert.deepEqual(issues, [], width + 'px ' + issues.join('、'))
  }
}

export async function checkGuide(page, tap, { town, pond }) {
  const path = new URL('/town?page=guide', page.url()).href
  const api = /\/api\/v3\/me\/town(?:\/(?:pond|guide-[a-z]+))?$/
  const board = page.locator('.summer-guide')
  const button = name => board.getByRole('button', { name, exact: typeof name === 'string' })
  const routeButtons = board.locator('.guide-pin')
  const tags = board.locator('.guide-tags button')
  const book = { active: null, done: [], pages: [] }
  const petImage = cultivationImage('page-0-pet.webp')
  const localPetImage = new URL('/images/cultivation/page-0-pet.webp', path).href
  const blockArt = route => route.abort()
  const writes = []
  let failRead = false
  const handler = route => {
    const request = route.request()
    const action = new URL(request.url()).pathname.split('/').at(-1)
    const ok = data => route.fulfill({ json: { code: 0, data } })
    if (action === 'pond') return ok(pond)
    if (action === 'town') {
      if (failRead) { failRead = false; return route.abort() }
      return ok(town)
    }
    const body = request.postDataJSON()
    const key = request.headers()['idempotency-key']
    const receipt = { action, message: '已确认' }
    assert.ok(key)
    const repeated = writes.find(w => w.key === key)
    writes.push({ action, body, key })
    if (repeated) {
      assert.deepEqual(writes.at(-1), repeated)
      return ok(receipt)
    }
    assert.equal(body.revision, town.revision++)
    if (action === 'guide-start') {
      const { stops, borrowed, page } = body
      assert.equal(book.active, null)
      book.active = { stops, borrowed, page, marks: [], detail: null, signal: 'LW' }
      if (writes.length === 1) return route.abort()
    } else if (action === 'guide-ring') {
      const i = book.active.marks.length
      assert.equal(body.stop, book.active.stops[i])
      assert.equal(body.tones, ['LW', 'BW', 'LBW'][i])
      book.active.marks.push([2, 0, 1][i])
      book.active.signal = ['WB', 'WLB', null][i]
      if (i === 2) book.active.detail = 0
    } else if (action === 'guide-find') {
      const { stops, borrowed, page, detail } = book.active
      assert.equal(body.stop, 'valley')
      book.pages.push({ stops, borrowed, page, day: town.day, detail, found: body.stop })
      book.done.push(stops)
      book.active = null
      failRead = true
    } else {
      assert.equal(action, 'guide-cancel')
      book.active = null
    }
    return ok(receipt)
  }
  await page.route(api, handler)
  try {
    await page.goto(path)
    await page.getByText('当前版本还没开放小镇导游。').waitFor()
    await tap('回小院')
    await page.locator('.town-beds').waitFor()
    assert.equal(await page.locator('.guiding').count(), 0)
    town.guide = book
    town.stamps = []
    await page.reload()
    await page.locator('.guiding').tap()
    await button('街坊样本，古道步行').waitFor()
    await checkLayout(page, board)
    await button('看夜景').tap()
    await board.locator('.guide-map.night').waitFor()
    await button('看白天').tap()
    await button(/走遍双桥/).tap()
    await button('出发 · 走遍双桥').waitFor()
    await tap('倒过来走')
    while (await board.locator('.guide-order button').count()) await board.locator('.guide-order button').first().tap()
    await routeButtons.nth(1).press('Enter')
    await routeButtons.nth(2).press('Space')
    await routeButtons.nth(4).tap()
    assert.equal(await board.locator('.guide-pin[aria-pressed="true"]').count(), 3)
    await button('街坊样本，灵宠引路').tap()
    assert.equal(writes.length, 0)
    await tap('出发 · 上游石桥')
    await tap('核对原操作')
    await board.locator('.village').waitFor()
    assert.deepEqual(writes[0], writes[1])
    assert.deepEqual(writes[0].body, { revision: 0, borrowed: true, page: 'pet', stops: ['farm', 'valley', 'delivery'] })
    await tap('走到河畔夜市')
    await page.getByText(/和线索对不上/).waitFor()
    await tap('走到溪畔农场')
    await tap('敲溪水')
    await tap('敲溪水')
    assert.ok(await button('收下画签').isDisabled())
    assert.equal(writes.length, 2)
    await button('敲竹叶').press('Enter')
    await board.locator('.guide-head button').last().tap()
    await tap('接着带路')
    await button('敲溪水').press('Space')
    await tap('收下画签')
    await button('帮我找下一站').waitFor()
    town.mountain = { pages: [{ route: 'foot', story: '清泉', completedAt: null, carName: '', petName: '', guestName: '', hostName: '' }],
      dye: false, hasSeed: false, inValley: true, plot: null }
    await page.reload()
    await page.getByText('街坊样本 · 灵宠引路').waitFor()
    await board.locator('[data-stop="farm"].active').waitFor()
    await tap('帮我找下一站')
    await tap('敲车铃')
    await tap('敲溪水')
    await tap('收下画签')
    await button('帮我找下一站').waitFor()
    await tags.last().tap()
    await button('敲溪水').waitFor()
    await checkLayout(page, board)
    await page.setViewportSize({ width: 390, height: 844 })
    for (const name of ['敲竹叶', '敲车铃', '敲溪水', '收下画签']) await tap(name)
    await board.locator('.guide-whole').waitFor()
    await checkLayout(page, board)
    await tap('在溪畔驿站寻访')
    await board.locator('.missed').waitFor()
    assert.equal(writes.length, 5)
    await tags.nth(1).tap()
    await tap('在青竹谷寻访')
    await tap('重新读取')
    await board.locator('.guide-memory').waitFor()
    assert.equal(writes.length, 6)
    assert.deepEqual(town.stamps, [])
    await checkLayout(page, board)
    await tap('再排这条路')
    await button('重走 · 上游石桥').waitFor()
    assert.equal(await board.locator('.guide-pages button').count(), 1)
    assert.equal(await button('我的画页，古道步行').getAttribute('aria-pressed'), 'true')
    await page.locator('.town-purse').tap()
    await tap('回小镇导游')
    await tap('重走 · 上游石桥')
    assert.equal(writes.at(-1).body.borrowed, false)
    await tap('取消行程')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '取消', exact: true }).tap()
    await dialog.waitFor({ state: 'hidden' })
    await tap('取消行程')
    await dialog.getByRole('button', { name: '确认取消行程' }).tap()
    await board.locator('.guide-planning').waitFor()
    assert.equal(book.pages.length, 1)
    assert.deepEqual(writes.map(w => w.action), ['guide-start', 'guide-start', 'guide-ring', 'guide-ring', 'guide-ring',
      'guide-find', 'guide-start', 'guide-cancel'])
    await tap('逛小镇')
    await page.locator('.to-guide').tap()
    await board.locator('.guide-head button').last().tap()
    await board.locator('summary').tap()
    await board.locator('.guide-archive button').tap()
    await button('重走 · 上游石桥').waitFor()
    assert.equal(writes.length, 8)
    // 同一站收尾的几篇手记也能翻阅。切换时地图、画签和题名要一起变，不能重新提交寻访。
    const latest = book.pages[0]
    const other = ['market', 'pond', 'delivery', 'home', 'farm']
    const older = other.map((stop, i) => ({
      ...latest, stops: [stop, other[(i + 1) % other.length], 'valley'], detail: i % 3,
    }))
    book.pages = [...older, latest]
    book.done = book.pages.map(p => p.stops)
    town.revision += 5 * older.length
    await page.setViewportSize({ width: 320, height: 568 })
    await page.reload()
    await board.locator('.guide-head button').last().tap()
    const pager = board.locator('.guide-recent span')
    await pager.waitFor()
    assert.equal(await pager.innerText(), '第 6 / 6 篇')
    assert.ok(await button('下一篇').isDisabled())
    await tap('上一篇')
    assert.match(await board.getByRole('heading', { level: 2 }).innerText(), /粉花/)
    assert.match(await board.locator('.guide-sheet:visible .guide-copy').first().innerText(), /农场 → 夜市 → 青竹谷/)
    assert.match(await board.locator('.guide-pin:visible').first().innerText(), /农场/)
    await board.locator('.guide-focus i').waitFor()
    await checkLayout(page, board)
    for (let i = 0; i < 4; i++) await tap('上一篇')
    assert.ok(await button('上一篇').isDisabled())
    await tap('下一篇')
    assert.equal(await pager.innerText(), '第 2 / 6 篇')

    // 两处都读不到原画时只显示文字提示，不能把线索圈画在空白处。
    await page.route(petImage, blockArt)
    await page.route(localPetImage, blockArt)
    await page.reload()
    await board.locator('.guide-head button').last().tap()
    await board.getByText('画页暂时打不开，找到的是狼崽。').waitFor()
    assert.equal(await board.locator('.guide-focus i').count(), 0)
    assert.equal(writes.length, 8)
    console.log('小镇导游旧版、选站、敲铃、借阅、寻访、原键重试、取消、手记翻页与钱包往返通过')
  } finally {
    await page.unroute(petImage, blockArt)
    await page.unroute(localPetImage, blockArt)
    await page.unroute(api, handler)
  }
}
