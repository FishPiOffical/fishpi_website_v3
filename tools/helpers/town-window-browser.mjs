import assert from 'node:assert/strict'

async function checkSigns(page) {
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [641, 900], [860, 940], [861, 760], [1440, 920]]) {
    await page.setViewportSize({ width, height })
    const issues = await page.locator('.town-window').evaluate(async root => {
      await document.fonts.ready
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const problems = []
      if (root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) problems.push('超出屏幕')
      const map = root.querySelector('.wind-map').getBoundingClientRect()
      const signs = [...root.querySelectorAll('.sign')].map(b => b.getBoundingClientRect())
      signs.forEach((a, i) => {
        if (a.height < 44 || a.left < map.left || a.right > map.right || a.top < map.top || a.bottom > map.bottom)
          problems.push('路牌超界或太小')
        if (signs.slice(i + 1).some(b => a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom))
          problems.push('路牌重叠')
      })
      return problems
    })
    assert.deepEqual(issues, [], width + 'px ' + issues.join('、'))
  }
}

// 用独立账号快照跑首次盖章。布展回执丢失，寄画成功后首次读取失败，均不得再做一次。
export async function checkWindow(page, tap, town, pond, checkScene) {
  const url = new URL('/town?page=window', page.url()).href
  const api = /\/api\/v3\/me\/town(?:\/(?:pond|stamp|window-[a-z]+))?$/
  const show = town.window = { suppers: [], active: null, letters: [] }
  Object.assign(town, { stamps: [], album: null, farm: null, balance: null, tune: 'foot', souvenirs: ['foot'] })
  const writes = []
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
    if (action === 'window-show' && show.active) return ok(receipt)
    assert.equal(body.revision, town.revision)
    town.revision++
    if (action === 'stamp') {
      town.stamps.push({ day: town.day, stop: body.stop })
    } else if (action === 'window-show') {
      show.active = { piece: body.piece, ribbon: body.ribbon, fromDay: town.day, steps: [], miss: '', sounds: ['wheel'] }
      return route.fulfill(broken)
    } else if (action === 'window-step') {
      const active = show.active
      if (!active.steps.length && body.stop !== 'farm') active.miss = body.sound
      else {
        active.miss = ''
        const step = active.steps.push(body.stop)
        active.sounds = [[], ['leaves', 'wok'], ['oar'], []][step]
      }
    } else if (action === 'window-mail') {
      const { piece, ribbon, fromDay, steps } = show.active
      show.letters.push({ piece, ribbon, fromDay, steps, day: town.day, note: body.note })
      show.active = null
      failRead = true
    }
    return ok(receipt)
  }
  await page.route(api, handler)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(url)
    await tap('去小镇盖章')
    await tap('盖章')
    await tap('带章回小展')
    await page.locator('.sill canvas').waitFor()
    await tap('摆上窗台')
    await page.getByRole('button', { name: '核对原操作' }).waitFor()
    await tap('回小院')
    await page.locator('.town-issue button').tap()
    await checkScene(page, '.town-exhibit canvas')
    await page.locator('.town-chime').waitFor()
    await tap('看看窗前的展品')
    await page.locator('.wind-map .sign').first().waitFor()
    await checkSigns(page)
    await page.route('**/sounds/town/wheel.mp3', route => route.abort(), { times: 1 })
    await tap('听一听')
    await page.getByText(/暂时播放不了/).waitFor()
    assert.ok(await page.locator('.directions .clue').isVisible())
    await tap('荷花渡口')
    await page.locator('.directions > .tip').waitFor()
    await tap('溪畔农场')
    await tap('右边的风')
    await tap('河畔夜市')
    await page.locator('.wind-map .reached').nth(1).waitFor()
    await page.reload()
    await tap('荷花渡口')
    await page.locator('.note-choice button').last().tap()
    await tap('寄出这幅画')
    await page.locator('.town-window .town-issue button').tap()
    await tap('导出回信和画')
    const image = page.locator('dialog .export-view img')
    await image.waitFor()
    assert.deepEqual(await image.evaluate(async img => {
      await img.decode()
      return [img.naturalWidth, img.naturalHeight]
    }), [1200, 1440])
    await tap('关闭预览')
    assert.deepEqual(writes.map(w => w.action), ['stamp', 'window-show', 'window-show',
      'window-step', 'window-step', 'window-step', 'window-step', 'window-mail'])
    assert.ok(writes.every(w => !!w.key))
    assert.deepEqual(writes[1], writes[2])
    assert.deepEqual(writes[1].body, { piece: 'stamp-home', ribbon: 'wheat', revision: 1 })
    assert.equal(writes[5].body.sound, 'wok')
    assert.deepEqual(writes.at(-1).body, { note: 'invite', revision: 6 })
    assert.equal(show.letters.length, 1)
    assert.equal(town.album, null)
  } finally {
    await page.unroute(api, handler)
  }
}
