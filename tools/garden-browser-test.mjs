// 固定本地开发服务器。所有业务请求和 WS 在浏览器内拦截，不发送真实交易。
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const origin = 'http://127.0.0.1:5173'
const out = process.env.GARDEN_OUTPUT || '/tmp/fp-garden'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = '/api/v3/me/garden/'
const created = 'a'.repeat(32), friend = 'b'.repeat(32), expired = 'c'.repeat(32)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
async function run(width) {
  const mobile = width < 600
  const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 960 }, serviceWorkers: 'block',
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' })
  const now = new Date('2026-12-15T18:00:00+08:00').getTime()
  const wallet = {
    balance: 4680, serverNow: now, page: 1, pageCount: 2,
    days: [365, 0, 650, 490, 1650, 290, 560].map((income, i) => ({
      date: '2026-12-' + String(9+i).padStart(2,'0'), income, expense: [120,300,20,50,600,1100,240][i],
    })),
    sources: [{ operation: 'parking-income', amount: 2000 }, { operation: 'partner-income', amount: 1285 }, { operation: 'pet-work', amount: 720 }],
    ledger: ['parking-income','market-buy','partner-income','pet-work','trip-print','supply-buy','parking-paint'].map((operation,i) =>
      ({ id: String(i), operation, amount: [320,-240,120,120,-360,-120,-360][i], createdAt: now-i*19200000 })),
    petRemaining: 480, weekStart: '2026-12-14', weekIncome: 850, bonusPaid: 0, bonusAvailable: 185,
  }
  const materials = [
    { id: 'reed', name: '芦苇', min: 20, max: 60, quantity: 6, place: '荷塘采集', fee: 100 },
    { id: 'forest-seed', name: '森林种子', min: 30, max: 120, quantity: 8, place: '森林寻种', fee: 200 },
    { id: 'sea-shell', name: '海贝', min: 30, max: 120, quantity: 0, place: '潮汐拾贝', fee: 200 },
  ]
  const orders = materials.map((m, i) => ({ id: String(31+i), itemId: m.id, price: m.fee, quantity: 2, payout: m.fee * .8, mine: false,
    assigned: false, state: 'open', expiresAt: 0, ready: false }))
  const commission = { materials, orders: [...orders], hasPet: true, mine: [], doneToday: 0, earnedWeek: 0, page: 1, pageCount: 1 }
  const market = { materials, orders: orders.map(o => ({ ...o, payout: o.price*.9 })), hasPet: true, mine: [], page: 1, pageCount: 1 }
  const packet = { id: created, kind: 'normal', amount: 100, fee: 10, count: 5, remainingCount: 5, remainingAmount: 100,
    expiresAt: now + 86400000, mine: true, received: 0, returned: false }
  const packets = [packet, { ...packet, id: friend, kind: 'lucky', mine: false }, { ...packet, id: expired, expiresAt: now-1 }]
  const envelope = { serverNow: now, hasSect: true, claimedToday: 0, list: [packets[2]], detail: null }
  const sect = {
    guild: { id: '234', name: '无量剑派', theme: 1, members: 24 }, total: 89900, mine: 4200, title: '筑殿巧匠',
    projects: [['gate','云阶山门',10000],['hall','问道大殿',30000],['plaque','鎏金门匾',50000],
      ['realm','云海秘境',100000],['aura','星河护阵',200000]].map(([id,name,price]) => ({ id, name, price })),
  }
  const garage = {
    joined: true, owned: ['legend','harbor','comet'], equipped: { car: 'legend', backdrop: 'harbor', trail: 'comet' }, plate: '',
    catalog: [['neon','流光车牌',3888,'plate'],['custom','专属车牌',6666,'plate'],['harbor','暮色港湾',8888,'backdrop'],
      ['comet','彗星尾焰',12888,'trail'],['racing','赤霞 R',28888,'car'],['legend','星潮 X',58888,'car']]
      .map(([id,name,price,slot]) => ({ id, name, price, slot })),
  }
  const errors = [], writes = [], chat = []
  const linkToPacket = 'https://new.fishpi.cn/garden?tab=envelope&id=' + created
  const message = '游园币红包\n\n[查看游园红包](' + linkToPacket + ')'
  const gift = 'd'.repeat(32)
  const another = 'e'.repeat(32)
  const denied = 'f'.repeat(32)
  const chatPacket = { ...packet, id: gift, mine: false }
  packets.push(chatPacket, { ...chatPacket, id: another, expiresAt: now - 1 })
  const timeline = [message, linkToPacket.replace(created, gift), message.replace(created, another),
    message.replace(created, denied), message.replace(created, friend)].map((content, i) => ({
      id: String(872 + i), createdAt: now + i, type: 'text', content, contentHtml: '<p>游戏分享</p>', reactionsUnavailable: true,
      appearance: { version: 1, bubbleId: i % 2 ? 'candy' : 'night-sakura', frameId: 'none' },
      client: 'Web/PC网页端', author: { id: '234', userName: 'salmon', userNickname: '小鱼', userAvatarURL: '' },
    }))
  timeline.push({ ...timeline[1], id: '877', createdAt: now + 5, type: 'redPacket',
    card: { type: 'average', message: '传统积分红包', money: 40, count: 4, got: 1 } })
  let giftReads = 0, walletReads = 0, interrupt = true, failDetail = false
  let loseClaim = true, failRefresh = false
  const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,OPTIONS', 'access-control-allow-headers': 'authorization,content-type,idempotency-key' }
  await ctx.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname, query = url.searchParams
    const ok = data => route.fulfill({ headers, json: { code: 0, data } })
    const fail = () => route.fulfill({ headers, status: 503, json: { code: 'temporarily_unavailable', msg: '模拟断线' } })
    try {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (!path.startsWith('/api/v3/')) {
        if (req.method() !== 'GET') assert.fail('未预期的非接口写入 ' + path)
        if (url.origin === origin && (req.isNavigationRequest() ? ['/garden', '/cr'].includes(path)
          : /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\/|^\/logo(-data\.json|\.png)$/.test(path))) return route.continue()
        return route.abort()
      }
      if (path === '/api/v3/auth/refresh') return ok({ accessToken: 'garden-fixture' })
      if (path === '/api/v3/me') return ok({ id: '111', userName: 'gardener', userNickname: '小满', userAvatarURL: '', userPoint: 10, needBindPhone: false })
      if (path === '/api/v3/auth/session') return ok({ linked: true, revision: null, userId: '111' })
      if (path === '/api/v3/me/messages/unread-count') return ok({ count: 0 })
      if (path === '/api/v3/chat/messages' && req.method() === 'GET') return ok({
        list: timeline, nextBefore: timeline[0].id, nextAfter: timeline.at(-1).id, hasMore: false,
      })
      if (path === '/api/v3/chat/topic') return ok({ text: '一起摸鱼' })
      if (path === '/api/v3/chat/messages' && req.method() === 'POST') {
        assert.ok(req.headers()['idempotency-key'])
        assert.equal(req.headers().authorization, 'Bearer garden-fixture')
        assert.deepEqual(req.postDataJSON(), { client: 'Web/PC网页端', content: message })
        chat.push(req.postDataJSON().content)
        return ok({ id: '872', createdAt: now })
      }
      if (path === '/api/v3/chat/messages/872') return ok({ id: '872', createdAt: now, type: 'text',
        content: message, contentHtml: '', client: 'Web/PC网页端', author: { id: '111', userName: 'gardener', userNickname: '小满', userAvatarURL: '' } })
      if (!path.startsWith(base)) return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
      assert.equal(req.headers().authorization, 'Bearer garden-fixture')
      const action = path.slice(base.length)
      if (req.method() === 'GET') {
        if (failRefresh && action === 'wallet') { failRefresh = false; return fail() }
        const id = query.get('id')
        if (action === 'wallet') walletReads++
        if (action === 'envelope' && id === denied)
          return route.fulfill({ status: 403, headers, json: { code: 'guild_only', msg: '仅限同门' } })
        if (action === 'envelope' && id === gift) {
          giftReads++
          if (failDetail) { failDetail = false; return fail() }
        }
        if (action === 'envelope') return ok({ ...envelope, detail: packets.find(p => p.id === id) ?? null })
        if (action === 'wallet' && query.get('p') === '2') return ok({ ...wallet, page: 2, ledger: [wallet.ledger.at(-1)] })
        assert.ok(['wallet','commission','market','sect','garage'].includes(action))
        return ok({ wallet, commission, market, sect, garage }[action])
      }
      assert.equal(req.method(), 'POST')
      const key = req.headers()['idempotency-key'], body = req.postDataJSON()
      assert.ok(key)
      writes.push({ action, key, body })
      if (action === 'sect-donate') {
        assert.deepEqual(body, { guildId: '234', project: 'plaque', amount: 100 })
        sect.total += body.amount
        sect.mine += body.amount
        wallet.balance -= body.amount
        return ok({ action, id: body.guildId })
      }
      if (action === 'garage-buy') {
        assert.deepEqual(body, { item: 'neon', price: 3888 })
        garage.owned.push(body.item)
        wallet.balance -= body.price
        return ok({ action, id: body.item })
      }
      if (action === 'garage-equip') {
        assert.deepEqual(body, { item: 'neon', enabled: true })
        garage.equipped.plate = body.item
        return ok({ action, id: body.item })
      }
      if (action === 'wallet-claim') {
        if (loseClaim) { loseClaim = false; return fail() }
        wallet.bonusAvailable = 0; wallet.bonusPaid = 185; wallet.balance += 185
      }
      if (action === 'commission-accept') {
        const accepted = commission.orders.shift()
        commission.mine.unshift({ ...accepted, assigned: true, state: 'accepted', expiresAt: now + 7200000, ready: true })
      }
      if (action === 'commission-deliver') {
        commission.mine[0].state = 'done'; commission.mine[0].ready = false
      }
      if (action === 'market-buy') failRefresh = true
      if (action === 'envelope-send') envelope.list.unshift(packet)
      if (action === 'envelope-claim' && body.id === gift) {
        if (interrupt) { interrupt = false; return fail() }
        Object.assign(chatPacket, { received: 20, remainingCount: 4, remainingAmount: 80 })
        failDetail = true
      } else if (action === 'envelope-claim') Object.assign(packets[1], { received: 23, remainingCount: 4, remainingAmount: 77 })
      if (action === 'envelope-refund') Object.assign(packets[2], { returned: true, remainingCount: 0, remainingAmount: 0 })
      return ok({ action, id: body.id || (action === 'envelope-send' ? created : '789') })
    } catch (error) { errors.push(error); return route.abort() }
  })
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    window.copies = []
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) {
      window.copies.push(text)
    } } })
  })
  page.setDefaultTimeout(7500)
  page.on('pageerror', err => errors.push(err))
  page.on('console', msg => { if (/hydration.*(completed|mismatch)/i.test(msg.text())) errors.push(msg.text()) })
  const button = name => page.getByRole('button', { name, exact: true })
  const link = name => page.getByRole('link', { name, exact: true })
  const phrase = name => page.getByText(name, { exact: true }).first()
  const heading = name => page.getByRole('heading', { name, exact: true }).first()
  const commit = async (buttonName, action, confirmation = buttonName) => {
    const before = writes.length
    await button(buttonName).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    assert.equal(writes.length, before)
    const res = page.waitForResponse(resp => new URL(resp.url()).pathname === base + action && resp.request().method() === 'POST')
    await Promise.all([res, dialog.getByRole('button', { name: confirmation, exact: true }).click()])
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(writes.length, before + 1)
  }
  const capture = async name => {
    await page.evaluate(() => { window.scrollTo({ top: 0, behavior: 'instant' }) })
    await page.mouse.move(1, 1)
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name + ' 横向溢出')
    await page.screenshot({ path: join(out, name + '-' + width + '.png'), fullPage: true, animations: 'disabled' })
  }
  try {
    const response = await page.goto(origin + '/garden', { waitUntil: 'domcontentloaded', timeout: 30000 })
    assert.doesNotMatch(await response.text(), /garden-fixture|gardener|4,680/)
    await button('领取 185 游园币').waitFor()
    await capture('wallet')
    await button('下一页').click()
    await phrase('第 2 页 / 共 2 页').waitFor()
    await page.waitForFunction(() => document.querySelector('#garden-ledger')?.getBoundingClientRect().top < innerHeight)
    await button('上一页').click()
    await button('领取 185 游园币').click()
    await page.getByRole('dialog').getByRole('button', { name: '领取奖励' }).click()
    await button('核对原操作').waitFor()
    await link('游园集市').click()
    await heading('出售材料').waitFor()
    assert.ok(await button('上架材料').isDisabled())
    await button('核对原操作').click()
    await phrase('原操作已确认').waitFor()
    assert.deepEqual(writes[0], writes[1])
    await capture('market')
    if (mobile) {
      await button('去出售材料 ↓').click()
      assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'SELECT')
    }
    await page.getByLabel('数量（件）').fill('3')
    await page.getByLabel('单价（20～60 币）').fill('21')
    await phrase('56 币').waitFor()
    await commit('上架材料', 'market-post')
    assert.deepEqual(writes.at(-1).body, { itemId: 'reed', quantity: 3, unitPrice: 21 })
    await commit('购买材料', 'market-buy')
    await button('重新读取').click()
    await heading('出售材料').waitFor()
    assert.equal(writes.filter(w => w.action === 'market-buy').length, 1)
    await link('委托大厅').click()
    await heading('发布委托').waitFor()
    await capture('commission')
    await commit('发布委托', 'commission-post')
    await commit('接取委托', 'commission-accept')
    await commit('交付材料', 'commission-deliver')
    await link('游园红包').click()
    await heading('发游园红包').waitFor()
    await page.getByLabel('总额（10～2,000 币）').fill('111')
    assert.ok(await button('发出红包').isDisabled())
    await page.getByLabel('总额（10～2,000 币）').fill('100')
    await commit('发出红包', 'envelope-send')
    await button('分享到聊天室').waitFor()
    assert.deepEqual(writes.at(-1).body, { kind: 'normal', amount: 100, count: 5, fee: 10 })
    assert.equal(new URL(page.url()).searchParams.get('id'), created)
    await capture('envelope')
    await button('复制链接').click()
    assert.deepEqual(await page.evaluate(() => window.copies), [linkToPacket])
    await button('分享到聊天室').click()
    const sharing = page.getByRole('dialog', { name: '分享到聊天室' })
    await sharing.waitFor()
    assert.equal(chat.length, 0)
    await sharing.getByRole('button', { name: '确认发送' }).click()
    await sharing.getByText('已分享到聊天室').waitFor()
    await sharing.getByRole('button', { name: '完成' }).click()
    await sharing.waitFor({ state: 'hidden' })
    assert.deepEqual(chat, [message])
    assert.equal(writes.filter(w => w.action === 'envelope-send').length, 1)
    await link('去退款').click()
    await commit('退回余额', 'envelope-refund')
    await page.goto(origin + '/garden?tab=envelope&id=' + friend, { waitUntil: 'domcontentloaded' })
    await commit('领取红包', 'envelope-claim')
    await phrase('23 游园币').waitFor()
    await page.goto(origin + '/garden?tab=envelope&id=bad', { waitUntil: 'domcontentloaded' })
    await link('查看我的红包').waitFor()
    await link('宗门建设').click()
    await heading('宗门营造').waitFor()
    await capture('sect')
    await page.locator('.sect-quick button').first().click()
    await commit('捐献游园币', 'sect-donate', '确认捐献')
    await page.getByRole('progressbar', { name: '云海秘境' }).waitFor()
    await link('豪华车库').click()
    await phrase('流光车牌').click()
    await commit('解锁 · 3,888 游园币', 'garage-buy', '确认解锁')
    await button('免费装配').click()
    await phrase('当前陈列').waitFor()
    await page.locator('.garage-plate.neon').waitFor()
    await capture('garage')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.locator('.garage-plate.neon').waitFor()
    assert.deepEqual(writes.slice(-3).map(w => w.action), ['sect-donate','garage-buy','garage-equip'])
    // 浮窗查看自己发出的红包，不能把当前游园页切走。
    const before = page.url()
    await button('打开聊天').click()
    const drawer = page.locator('.whisper-panel')
    await drawer.waitFor()
    if (await drawer.locator('.chatroom-pinned').isVisible()) await drawer.locator('.chatroom-pinned').click()
    const cards = page.locator('button.garden-packet-card')
    await cards.first().waitFor()
    assert.equal(await cards.count(), 5)
    async function checkCovers(root, label) {
      const points = root.locator('.hongbao__item')
      await points.waitFor()
      const wraps = root.locator('.message-envelope')
      assert.equal(await wraps.count(), 6)
      assert.equal(await root.locator('[data-bubble="candy"] .message-envelope').count(), 3)
      assert.equal(await root.locator('[data-bubble="night-sakura"] .message-envelope').count(), 3)
      assert.equal(await root.locator('.fp-bubble :is(.hongbao__item, .garden-packet-card)').count(), 0)
      const bare = await wraps.evaluateAll(elements => elements.every(el => {
        const css = getComputedStyle(el)
        return el.closest('.fp-msg')?.querySelector('time') && css.backgroundImage === 'none'
          && css.backgroundColor === 'rgba(0, 0, 0, 0)' && css.padding === '0px' && css.borderWidth === '0px'
          && css.boxShadow === 'none' && ['::before', '::after'].every(part => getComputedStyle(el, part).content === 'none')
      }))
      assert.ok(bare, label + ' 红包保留时间且不附加气泡')
      assert.match(await cards.first().evaluate(el => getComputedStyle(el).backgroundImage), /rgb\(23, 123, 104\)/)
      await points.scrollIntoViewIfNeeded()
      await root.screenshot({ path: join(out, 'chat-' + label + '-' + width + '.png'), animations: 'disabled' })
    }
    await checkCovers(drawer, 'drawer')
    assert.equal(giftReads, 0)
    const popup = page.getByRole('dialog', { name: '游园币红包', exact: true })
    const closePopup = async () => {
      await popup.getByRole('button', { name: '关闭' }).click()
      await popup.waitFor({ state: 'hidden' })
    }
    await cards.first().click()
    await popup.getByText(/不能自己领取/).waitFor()
    await closePopup()
    assert.equal(page.url(), before)
    await page.locator('.garage-plate.neon').waitFor()
    await page.goto(origin + '/cr', { waitUntil: 'domcontentloaded' })
    await cards.first().waitFor()
    await checkCovers(page, 'room')
    const walletBefore = walletReads
    assert.equal(giftReads, 0)
    await page.locator('#chatroom874 button.garden-packet-card').click()
    await popup.getByText('红包已过期').waitFor()
    await closePopup()
    await page.locator('#chatroom875 button.garden-packet-card').click()
    await popup.getByText('仅指定宗门的成员可领取').waitFor()
    await closePopup()
    await page.locator('#chatroom876 button.garden-packet-card').click()
    await popup.getByText('已领取 23 游园币').waitFor()
    await closePopup()
    await page.locator('#chatroom873 button.garden-packet-card').click()
    await popup.getByRole('button', { name: '领取游园币红包' }).waitFor()
    await page.screenshot({ path: join(out, 'chat-envelope-open-' + width + '.png'), animations: 'disabled' })
    await popup.getByRole('button', { name: '领取游园币红包' }).click()
    await popup.getByRole('button', { name: '核对原操作' }).waitFor()
    await closePopup()
    await page.locator('#chatroom873 button.garden-packet-card').click()
    await popup.getByRole('button', { name: '核对原操作' }).click()
    await popup.getByText(/领取已确认，暂时读不到/).waitFor()
    await popup.getByRole('button', { name: '重新读取' }).click()
    await popup.getByText('已领取 20 游园币').waitFor()
    await page.screenshot({ path: join(out, 'chat-envelope-' + width + '.png'), animations: 'disabled' })
    await closePopup()
    await page.locator('#chatroom873 button.garden-packet-card').screenshot({ path: join(out, 'chat-envelope-card-' + width + '.png') })
    const claims = writes.filter(w => w.action === 'envelope-claim' && w.body.id === gift)
    assert.equal(claims.length, 2)
    assert.deepEqual(claims[0], claims[1])
    assert.equal(walletReads, walletBefore)
    assert.equal(new URL(page.url()).pathname, '/cr')
    assert.deepEqual(errors, [])
    console.log('PASS V3', width, '钱包翻页、原键恢复、集市报价、重读失败、委托、分享确认、聊天抽屉和主页面内领取、退款、宗门捐献与车库装配')
  } catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(0, 700))
    throw error
  } finally { await ctx.close() }
}
try {
  await run(1440)
  await run(390)
} finally { await browser.close() }
