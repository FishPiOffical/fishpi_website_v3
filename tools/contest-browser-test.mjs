// 先启动 127.0.0.1:5173，按现有浏览器测试设置 PLAYWRIGHT_MODULE 后运行。
// CONTEST_OUTPUT 可指定截图目录。CONTEST_MANUAL=1 在本机打开隔离的模拟帐号供人工验收。
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { installContests, origin } from './fixtures/contest.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const output = process.env.CONTEST_OUTPUT || '/tmp/contest-browser'
const manual = process.env.CONTEST_MANUAL === '1'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: !manual })

async function guest() {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const fixture = await installContests(context, false)
  const page = await context.newPage()
  try {
    const target = '/vote?id=1001'
    await page.goto(origin + target, { waitUntil: 'domcontentloaded' })
    await page.waitForURL(url => url.pathname === '/login')
    assert.equal(new URL(page.url()).searchParams.get('redirect'), target)
    assert.deepEqual(fixture.reads, [])
    assert.deepEqual(fixture.writes, [])
    assert.deepEqual(fixture.errors, [])
  } finally {
    await context.close()
  }
}

async function check(width) {
  const mobile = width === 390
  const viewport = { width, height: mobile ? 844 : 960 }
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce',
  })
  const fixture = await installContests(context)
  const { writes, errors } = fixture
  const page = await context.newPage()
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) { window.copiedValue = text } } })
  })
  page.setDefaultTimeout(10000)
  page.on('pageerror', e => errors.push(e))
  page.on('console', msg => { if (/hydration.*(?:mismatch|completed)/i.test(msg.text())) errors.push(msg.text()) })
  const button = name => page.getByRole('button', { name, exact: true })
  const text = label => page.getByText(label, { exact: true })
  const cards = page.locator('.contest-card')
  const choices = page.locator('.ballot-choice')
  const checked = () => choices.evaluateAll(labels => labels.flatMap((l, i) => l.querySelector('input')?.checked ? [i] : []))
  const navigate = target => page.evaluate(path => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path), target)
  const open = async id => {
    await navigate('/vote?id=' + id)
    await text(fixture.data.find(row => row.contest.id === id).contest.title).first().waitFor()
  }
  const capture = async name => {
    await page.mouse.move(1, 1)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(200)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name + ' 页面溢出')
    await page.screenshot({ path: join(output, name + '-' + width + '.png'), animations: 'disabled', fullPage: !mobile })
  }
  const refreshAfter = async (id, action, status = 200) => {
    const response = page.waitForResponse(res => new URL(res.url()).pathname === '/api/v3/contests/' + id && res.request().method() === 'GET')
    await Promise.all([response, action()])
    assert.equal((await response).status(), status)
  }

  try {
    const html = await page.goto(origin + '/vote', { waitUntil: 'domcontentloaded', timeout: 25000 })
    assert.equal(html.status(), 200)
    assert.doesNotMatch(await html.text(), /破浪的小派|六周年纪念勋章|fixture-111/)
    await cards.first().waitFor()
    assert.equal(await page.locator('.contest-nav a[href*="/admin/"]').count(), 0)
    if (manual) {
      console.log('模拟评选已打开，关闭页面结束。')
      await page.waitForEvent('close', { timeout: 0 })
      return
    }
    await capture('hall')
    await button('参与指南').click()
    await page.getByRole('dialog', { name: '参与指南' }).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    if (!mobile) {
      await button('列表视图').click()
      await capture('list')
      await button('双列视图').click()
      await page.locator('.contest-nav a[href="/activity"]').click()
      await page.locator('.contest-link[href="/vote"]').click()
      await cards.first().waitFor()
    }
    await page.getByRole('link', { name: '投票中', exact: true }).click()
    await page.waitForURL(url => url.searchParams.get('phase') === 'VOTING')
    await page.waitForFunction(() => document.querySelectorAll('.contest-card').length === 3)
    await cards.filter({ hasText: '六周年纪念勋章' }).click()
    await button('领取选票').waitFor()
    await capture('detail')
    assert.equal(writes.length, 0)
    await page.locator('.rules summary').click()
    assert.match(await page.locator('.rules').innerText(), /每张选票有 4 项，最多选 2 项/)
    await page.locator('.rules summary').click()
    await refreshAfter('1001', () => button('领取选票').click())
    await choices.nth(3).waitFor()
    assert.deepEqual(writes[0].body, {})
    assert.deepEqual(await checked(), [])
    await capture('ballot')
    await button('复制活动链接').click()
    assert.equal(await page.evaluate(() => window.copiedValue), origin + '/vote?id=1001')
    assert.equal(await page.locator('.contest-event a[href^="/member/"]').count(), 0)
    await page.getByRole('button', { name: /^放大查看/ }).first().click()
    await page.getByRole('dialog').waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    const readMore = page.getByRole('button', { name: /阅读全文/ }).first()
    const reader = page.locator('.work-reader[open]')
    const readerBody = reader.locator('.reader-body')
    await readMore.click()
    await readerBody.waitFor()
    const position = await readerBody.evaluate(body => {
      body.scrollTop = 230
      return body.scrollTop
    })
    assert.equal(position, 230)
    assert.equal(await reader.evaluate(el => el.scrollTop), 0)
    await page.keyboard.press('Escape')
    await reader.waitFor({ state: 'hidden' })
    assert.ok(await readMore.evaluate(el => document.activeElement === el))
    await readMore.click()
    await page.waitForFunction(top => document.querySelector('.work-reader[open] .reader-body')?.scrollTop === top, position)
    assert.ok(await reader.evaluate(el => el.contains(document.activeElement)))
    await reader.getByRole('button', { name: '关闭' }).click()
    await reader.waitFor({ state: 'hidden' })
    assert.ok(await readMore.evaluate(el => document.activeElement === el))
    assert.deepEqual(await checked(), [])
    await choices.nth(0).click()
    assert.equal(await choices.nth(0).locator('input').getAttribute('type'), 'checkbox')
    if (mobile) await page.setViewportSize({ width: 844, height: 390 })
    await choices.nth(3).click()
    assert.deepEqual(await checked(), [0, 3])
    assert.equal(await choices.nth(1).locator('input').isDisabled(), true)
    if (mobile) await page.setViewportSize(viewport)
    fixture.loseNextBallot = true
    await button('提交选票').click()
    await button('重试原操作').waitFor()
    assert.match(await page.locator('.contest-recovery').innerText(), /第 1、4 项/)
    await page.locator('.contest-nav a').first().click()
    await cards.first().waitFor()
    await page.getByRole('link', { name: '回到该活动' }).click()
    await choices.nth(3).waitFor()
    await refreshAfter('1001', () => button('重试原操作').click())
    assert.deepEqual(writes[1], writes[2])
    assert.deepEqual(writes[1].body, { choices: [0, 3], version: 1 })
    await button('更新选票').waitFor()
    await choices.nth(0).click()
    await refreshAfter('1001', () => button('更新选票').click())
    assert.deepEqual(writes.at(-1).body, { choices: [3], version: 2 })
    await button('弃权').click()
    await button('确认弃权').waitFor()
    assert.equal(writes.length, 4)
    await refreshAfter('1001', () => button('确认弃权').click())
    assert.deepEqual(writes.at(-1).body, { choices: [], version: 3 })
    await page.goBack({ waitUntil: 'commit' })
    await cards.first().waitFor()
    assert.equal(new URL(page.url()).searchParams.get('phase'), 'VOTING')

    await open('1003')
    await choices.nth(3).waitFor()
    assert.deepEqual(await checked(), [1])
    await choices.nth(2).click()
    assert.deepEqual(await checked(), [2])
    // 站点控件用缩放隐藏圆点，减少动态效果不能将未选项也显示成实心。
    const dots = await choices.locator('input').evaluateAll(inputs => inputs.map(
      el => new DOMMatrix(getComputedStyle(el, '::after').transform).a > 0,
    ))
    assert.deepEqual(dots, [false, false, true, false])
    await capture('options')
    await refreshAfter('1003', () => button('更新选票').click())
    assert.deepEqual(writes.at(-1).body, { choices: [2], version: 2 })
    await open('1004')
    assert.equal(await choices.count(), 0)
    await page.locator('textarea:visible').fill('请重新核对，这次投票由本人完成。')
    await capture('appeal')
    const beforeAppeal = writes.length
    fixture.failNextDetail = '1004'
    await refreshAfter('1004', () => button('提交申诉').click(), 503)
    await button('重新读取').waitFor()
    assert.deepEqual(writes.at(-1).body, { reason: '请重新核对，这次投票由本人完成。' })
    assert.equal(writes.length, beforeAppeal + 1)
    assert.equal(await button('重试原操作').count(), 0)
    await refreshAfter('1004', () => button('重新读取').click())
    await text('请重新核对，这次投票由本人完成。').waitFor()
    assert.equal(writes.length, beforeAppeal + 1)
    await button('提交申诉').waitFor({ state: 'hidden' })

    const form = page.locator('form.entry-form')
    await open('1002')
    await form.locator('[name=title]').fill('春天的第一条鱼')
    await form.locator('[name=content]').fill('那年春天，我在这里认识了来自远方的朋友。')
    await refreshAfter('1002', () => button('提交审核').click())
    assert.equal(writes.at(-1).body.version, 0)
    await button('修改投稿').click()
    assert.equal(await form.locator('[name=title]').inputValue(), '春天的第一条鱼')
    await form.locator('[name=title]').fill('那年春天')
    const editedContent = '那年春天，大家约好要一起去看海。'
    await form.locator('[name=content]').fill(editedContent)
    const beforeEdit = writes.length
    fixture.reviewNextEdit = true
    await refreshAfter('1002', () => button('保存并重新送审').click())
    await button('用草稿继续编辑').waitFor()
    const conflicted = writes.at(-1)
    assert.equal(conflicted.body.version, 1)
    assert.equal(conflicted.body.title, '那年春天')
    assert.equal(conflicted.body.content, editedContent)
    assert.equal(writes.length, beforeEdit + 1)
    await button('用草稿继续编辑').click()
    assert.equal(await form.locator('[name=title]').inputValue(), '那年春天')
    assert.equal(await form.locator('[name=content]').inputValue(), editedContent)
    assert.equal(writes.length, beforeEdit + 1)
    await refreshAfter('1002', () => button('保存并重新送审').click())
    await text('那年春天').first().waitFor()
    assert.equal(writes.length, beforeEdit + 2)
    assert.deepEqual(writes.at(-1).body, { ...conflicted.body, version: 2 })
    assert.notEqual(writes.at(-1).key, conflicted.key)
    const works = fixture.data.find(row => row.contest.id === '1007').showcase
    works.splice(4, 0, ...Array.from({ length: 6 }, (_, i) => ({ ...works[i % 4], title: '参赛作品 ' + (i + 5) })))
    await open('1007')
    const beforePreview = writes.length
    const showcase = page.getByRole('region', { name: '作品展示' })
    const entries = showcase.getByRole('article')
    const columns = () => entries.evaluateAll(cards => cards.filter(card => card.offsetTop === cards[0].offsetTop).length)
    assert.equal(await entries.count(), 10)
    assert.equal(await columns(), mobile ? 2 : 5)
    if (!mobile) {
      await page.setViewportSize({ ...viewport, width: 900 })
      assert.equal(await columns(), 4)
      await page.setViewportSize(viewport)
    }
    assert.equal(await choices.count(), 0)
    assert.equal(await button('领取选票').count(), 0)
    assert.equal(await showcase.locator('a[href*="/member/"],progress,input').count(), 0)
    await capture('showcase')
    await button('放大查看破浪的小派').click()
    await page.getByRole('dialog').locator('img').waitFor()
    await page.keyboard.press('Escape')
    await button('阅读全文 · 破浪的小派').click()
    await page.getByRole('dialog').locator('p').waitFor()
    await page.keyboard.press('Escape')
    await showcase.getByRole('button', { name: /查看更多作品/ }).click()
    await text('风中的海螺').waitFor()
    assert.equal(await entries.count(), 11)
    assert.equal(await showcase.getByRole('button', { name: /查看更多作品/ }).count(), 0)
    assert.equal(writes.length, beforePreview)
    await page.getByRole('button', { name: /我要投稿/ }).click()
    assert.ok(await page.locator('.submission').evaluate(el => document.activeElement === el))
    await form.locator('[name=title]').fill('寄往春天')
    await form.locator('[name=content]').fill('写给未来的自己。')
    await form.locator('input[type=file]').setInputFiles('public/images/pets/paixiaoyu.webp')
    await text('已上传').waitFor()
    await capture('submission')
    await refreshAfter('1007', () => button('提交审核').click())
    assert.equal(writes.at(-1).body.imageUrl, 'https://file.fishpi.cn/f/2026/12/14/1.webp')

    await open('1005')
    await text('破浪的小派').first().waitFor()
    assert.equal(await choices.count(), 0)
    assert.equal(await page.locator('.result.winner').count(), 2)
    assert.equal(await text('第 1 名').count(), 2)
    assert.equal(await text('75.0%').count(), 2)
    await capture('results')
    if (mobile) {
      assert.ok(await page.locator('.result-note').evaluate(el => {
        const text = document.createRange()
        text.selectNodeContents(el)
        const { x, y } = text.getBoundingClientRect()
        return document.elementFromPoint(x + 2, y + 6) === el
      }), '手机侧边快捷入口不应挡住有效票数')
    }
    await open('1006')
    await button('刷新状态').waitFor()
    assert.equal(await showcase.getByRole('article').count(), 4)
    assert.equal(await button('领取选票').count(), 0)
    const event = fixture.data.find(row => row.contest.id === '1006')
    Object.assign(event.contest, { phase: 'VOTING', voteFrom: Date.now() - 1000, extended: true })
    await refreshAfter('1006', () => button('刷新状态').click())
    await button('领取选票').waitFor()
    assert.equal(await showcase.count(), 0)
    await text('已延期').waitFor()
    event.contest.phase = 'REVIEW'
    const outcome = fixture.data.find(row => row.contest.id === '1005').results
    outcome.ranked = false
    outcome.validBallots = 0
    outcome.items.forEach(item => Object.assign(item, { winner: false, supports: 0, reviews: 0, rank: 0 }))
    await open('1005')
    assert.match(await page.locator('.result-note').innerText(), /0 张有效选票.*不排名/)
    assert.equal(await page.locator('.result.winner, .result progress').count(), 0)
    assert.equal(await page.locator('.result-data strong').first().innerText(), '—')
    await open('1008')
    assert.equal(await button('领取选票').count(), 0)
    await open('1002')
    await text('那年春天').first().waitFor()
    await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').login('222', 'fixture'))
    await text('那年春天').first().waitFor({ state: 'hidden' })
    await form.locator('[name=title]').waitFor()
    assert.equal(await form.locator('[name=title]').inputValue(), '')
    assert.equal(fixture.reads.at(-1).user, '222')
    await page.evaluate(() => localStorage.setItem('fp.appearance', JSON.stringify({ theme: 'classic-dark' })))
    await page.goto(origin + '/vote', { waitUntil: 'domcontentloaded' })
    await cards.first().waitFor()
    await capture('dark')
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'classic-dark')
    if (!mobile) {
      const sample = fixture.data.find(row => row.contest.id === '1006')
      for (let i = 1; i <= 20; i++) {
        fixture.data.push({ ...sample, contest: { ...sample.contest, id: String(2000 + i), title: '本周摄影作品 ' + i } })
      }
      await page.getByRole('link', { name: '待开票', exact: true }).click()
      await button('下一页').waitFor()
      fixture.failRead = true
      await button('下一页').click()
      await button('重新读取').click()
      await text('本周摄影作品 20').waitFor()
      assert.equal(await cards.count(), 1)
      assert.equal(new URL(page.url()).searchParams.get('p'), '2')
      assert.equal(new URL(page.url()).searchParams.get('phase'), 'REVIEW')
      await button('上一页').click()
      await text('本周摄影作品 1').waitFor()
      assert.equal(await cards.count(), 20)
    }
    assert.deepEqual(errors, [])
    console.log('PASS ' + width + 'px 评选大厅、匿名投票、异常恢复、投稿、申诉、揭榜及身份隔离')
  } catch (error) {
    await page.screenshot({ path: join(output, 'failure-' + width + '.png') }).catch(() => {})
    console.error('模拟请求校验', errors, '最近一项操作', writes.at(-1)?.action)
    throw error
  } finally {
    await context.close()
  }
}

try {
  await check(1440)
  if (!manual) {
    await check(390)
    await guest()
  }
  console.log('评选截图目录 ' + output)
} finally {
  await browser.close()
}
