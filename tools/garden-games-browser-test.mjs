// 在隔离的 Chrome 上运行，业务、会话与 WebSocket 全部拦截，图片只读本地资源。
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parkingImageUrls } from '../src/utils/parkingImageUrls.ts'
import { townImage } from '../src/utils/townImageUrls.ts'
import { gameScene } from '../src/utils/parkGameArt.ts'

const origin = 'http://127.0.0.1:5173'
const out = process.env.GARDEN_OUTPUT || '/tmp/fp-garden'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
mkdirSync(out, { recursive: true })
const assets = new Map(Object.entries(parkingImageUrls).map(([file, url]) => [url, 'public/images/parking/' + file]))
assets.set(townImage('town/garage-bay.webp'), 'public/images/town/garage-bay.webp')
assets.set(gameScene('stall'), 'public/images/partners/night-market/stall.webp')

const hour = 3600000
const now = Date.parse('2026-12-15T18:00:00+08:00')
const parking = '/api/v3/me/parking'
const partners = '/api/v3/me/partners'
const profile = { id: '111', userName: 'gardener', userNickname: '小满', userAvatarURL: '', userPoint: 10, needBindPhone: false }
const names = ['芋圆', '茶水间摸鱼专员', '小山竹', '今天也在等下班', '慢半拍', '金桔柠檬', '夏天的风', '一个非常长的鱼友昵称用来测试换行']
const catalog = [
  ['punch','派小鱼·打卡号',600,24], ['creek','摸摸獭·溪岸皮卡',600,24], ['lotus','荷小豚·荷塘慢车',600,24],
  ['waffle','鱼饼喵·午后餐车',1200,32], ['tide','青潮',1800,42], ['nightbus','夜班末车',2400,50],
  ['pine','松岭',3000,60], ['moon','清风明月·望月跑车',4200,75], ['fin','橙鳍',6000,90],
  ['scarlet','绯红八六',6000,90], ['nightray','夜鳐 GT',18888,105],
  ['qingluan','青鸾 S',18888,105], ['flamekoi','焰鲤 RS',18888,105], ['cloudwhale','云鲸 V',18888,105],
].map(([id, name, price, rate], i) => ({ id, name, price, rate, enabled: true, starter: i < 3 }))
const paintShop = { owned: [], equipped: [], catalog: [['koi','锦鲤游金'],['celadon','青瓷听雨'],['nightfin','夜港飞鱼'],['soda','橘子汽水']]
  .map(([paint, name]) => ({ car: 'creek', paint, name, price: 360 })) }
const spaces = Array.from({ length: 23 }, (_, i) => ({ id: String(201+i), free: true, name: i < 8 ? names[i] : '摸鱼号 ' + (201+i) }))
const recent = [192, 82, 78, 96, 190].map((paid, i) => ({ oId: String(501+i), car: 'creek', paid,
  endedAt: now-(i+1)*10*hour, ending: i%2 ? 'ticket' : 'collect' }))
const session = { id: '612', car: 'creek', paint: '', startedAt: now - 3.5 * hour, earned: 84, rate: 24,
  otherName: names[0], note: '', mountStyle: '', passengerSpecies: null, pardoned: false }
const empty = { peer: '', today: 0, rate: 0, usedMs: 0 }
const browser = await chromium.launch({ channel: 'chrome' })
async function run(width) {
  const mobile = width < 600
  const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 960 }, serviceWorkers: 'block',
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' })
  let coins = 4680
  const lot = { serverNow: now, catalog, paintShop, owned: ['creek', 'moon'], availablePet: { id: '434', speciesId: 'momota' },
    driving: null, occupant: null, recent: [...recent] }
  const cards = names.map((name, i) => ({ id: String(301+i), name, userName: 'fish' + i, avatar: '',
    following: i < 2, mine: false, full: false, price: i%2 ? 120 : 100, rate: i%2 ? 42 : 40, rateVersion: 2,
    revision: 6+i, displayValue: i === 7 ? '98765432101234567890' : String(100 + i*20000) }))
  const hall = { joined: true, revision: 4, holderName: '梧桐鱼', today: 4, displayValue: '2546500', stallAvailable: true,
    slots: [{ ...empty }, { ...empty }] }
  const errors = [], writes = []
  let settled = 0
  const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,OPTIONS', 'access-control-allow-headers': 'authorization,content-type,idempotency-key' }
  await ctx.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname, query = url.searchParams
    const ok = data => route.fulfill({ headers, json: { code: 0, data } })
    try {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (!path.startsWith('/api/v3/')) {
        if (req.method() !== 'GET') assert.fail('未预期的非接口写入 ' + path)
        if (req.resourceType() === 'image' && assets.has(url.href)) return route.fulfill({ path: assets.get(url.href) })
        if (url.origin === origin && (req.isNavigationRequest() ? ['/parking','/partners','/garden'].includes(path)
          : /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\/|^\/logo(-data\.json|\.png)$/.test(path))) return route.continue()
        return route.abort()
      }
      if (path === '/api/v3/auth/refresh') return ok({ accessToken: 'games-fixture' })
      if (path === '/api/v3/me') return ok(profile)
      if (path === '/api/v3/auth/session') return ok({ linked: true, revision: null, userId: profile.id })
      if (![parking,partners,'/api/v3/me/garden/'].some(prefix => path.startsWith(prefix))) {
        return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
      }
      assert.equal(req.headers().authorization, 'Bearer games-fixture')
      if (req.method() === 'GET') {
        if (path === parking) {
          if (query.has('after')) assert.equal(query.get('after'), '220')
          const offset = query.has('after') ? 20 : 0
          return ok({ ...lot, coins, spaces: spaces.slice(offset, offset+20), next: offset ? '' : '220' })
        }
        if (path === partners) {
          assert.equal(query.get('sort'), 'following')
          const peer = query.get('peer'), later = query.has('after')
          if (later) assert.equal(query.get('after'), '0:308')
          if (settled) {
            hall.slots[0].today += settled
            hall.slots[0].usedMs += settled * hour / 40
            hall.today += settled
            coins += settled
            settled = 0
          }
          const list = peer ? cards.filter(c => c.id === peer) : later ? [{ ...cards[3], id: '309', name: '半夏' }] : cards
          return ok({ ...hall, coins, list, next: later || peer ? '' : '0:308' })
        }
        if (path === partners + '/activity') return ok({ next: '', list: [{ oId: '754', createdAt: now - hour,
          amount: 4, operation: 'partner-income', summary: '搭班营业结算', price: 0 }] })
        if (path === partners + '/stall') return ok({ coins, joined: true, lanternOwned: false, lanternPrice: 600,
          theme: 'plain', peers: [{ id: '388', name: hall.holderName, relation: '401' }], active: null, last: null, recipes: [] })
        if (path === '/api/v3/me/garden/wallet') return ok({ balance: coins, serverNow: now,
          page: 1, pageCount: 1, petRemaining: 600, weekIncome: 192, weekStart: '2026-12-14', bonusPaid: 0, bonusAvailable: 57,
          days: Array.from({ length: 7 }, (_, i) => ({ income: i === 6 ? 192 : 0, expense: 0, date: '2026-12-' + String(i+9).padStart(2, '0') })),
          ledger: [{ id:'412', operation:'parking-income', amount:192, createdAt: now }], sources:[{ operation:'parking-income', amount:192 }] })
        assert.fail('未覆盖的读取 ' + path)
      }
      assert.equal(req.method(), 'POST')
      const key = req.headers()['idempotency-key'], body = req.postDataJSON()
      assert.ok(key && !writes.some(w => w.key === key))
      const action = path.split('/').at(-1)
      writes.push({ action, key })
      if (path === parking + '/park') {
        assert.deepEqual(body, { hostId: '201', car: 'creek' })
        lot.driving = session
        lot.occupant = { ...session, id: '701', car: 'punch', otherName: names[7], note: 'coffee' }
        return ok({ action, amount: 0, sessionId: session.id })
      }
      if (path === parking + '/collect') {
        assert.deepEqual(body, { sessionId: session.id })
        lot.driving = null
        lot.recent = [{ oId: session.id, car: session.car, ending: 'collect', endedAt: now, paid: 192 }, ...recent.slice(0,4)]
        coins += 192
        return ok({ action, amount: 192, sessionId: session.id })
      }
      if (path === partners + '/hire') {
        assert.deepEqual(body, { peer: '301', revision: 6, rateVersion: 2 })
        coins -= 100
        hall.slots[0] = { ...empty, peer: '301', name: names[0], rate: 40 }
        cards[0].mine = true
        hall.revision++
        return ok({ action })
      }
      if (path === partners + '/release') {
        assert.deepEqual(body, { peer: '301', revision: hall.revision })
        coins += 100
        Object.assign(hall.slots[0], { peer: '', name: '', rate: 0 })
        cards[0].mine = false
        hall.revision++
        return ok({ action })
      }
      assert.fail('未覆盖的写入 ' + path)
    } catch (error) { errors.push(error); return route.abort() }
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(7000)
  page.on('pageerror', err => errors.push(err))
  page.on('console', msg => { if (/hydration.*(completed|mismatch)/i.test(msg.text())) errors.push(msg.text()) })
  const button = name => page.getByRole('button', { name, exact: true }).first()
  const wallet = page.getByRole('link', { name: '查看游园币收支', exact: true })
  async function open(path) {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' })
    await wallet.waitFor()
  }
  async function capture(label) {
    await page.evaluate(async () => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      await document.fonts.ready
      await Promise.all(Array.from(document.querySelectorAll('main img'), img => {
        img.loading = 'eager'
        return img.decode().catch(() => {})
      }))
    })
    await page.screenshot({ path: join(out, label + '-' + width + '.png'), fullPage: true, animations: 'disabled' })
    const content = await page.evaluate(() => document.documentElement.scrollWidth)
    if (content > width) errors.push(label + ' 页面宽度 ' + content + ' > ' + width)
  }
  try {
    const refresh = async path => {
      const response = page.waitForResponse(r => new URL(r.url()).pathname === path && r.request().method() === 'GET')
      await button('刷新').click()
      await response
    }
    const assertCoins = async () => {
      const label = coins.toLocaleString('zh-CN')
      await wallet.filter({ hasText: label }).waitFor()
    }
    const visitWallet = async () => {
      await assertCoins()
      await wallet.click()
      await page.getByRole('heading', { name: '近七天收支' }).waitFor()
      assert.equal(new URL(page.url()).pathname, '/garden')
    }
    const approve = async (name, confirmation) => {
      const count = writes.length
      await button(name).click()
      const dialog = page.getByRole('dialog')
      await dialog.waitFor()
      assert.equal(writes.length, count)
      await dialog.getByRole('button', { name: confirmation, exact: true }).click()
    }
    const inView = async selector => {
      await page.waitForFunction(css => {
        const rect = document.querySelector(css)?.getBoundingClientRect()
        return rect && rect.top < window.innerHeight && rect.bottom > 0
      }, selector)
    }
    await open('/parking')
    await button('停在这里').waitFor()
    await capture('parking')
    assert.equal(await page.locator('.settlements li').count(), 3)
    await button('展开全部').click()
    assert.equal(await page.locator('.settlements li').count(), 5)
    await button('收起').click()
    await button('我的车').click()
    assert.equal(await page.locator('.cars article').count(), 2)
    await button('未入库').click()
    assert.equal(await page.locator('.cars article').count(), catalog.length - 2)
    await button('全部车型').click()
    await button(/找车位/).click()
    await inView('.space-head')
    await button('下一页').click()
    await page.getByText('第 2 页', { exact: true }).waitFor()
    await refresh(parking)
    await page.getByText('摸鱼号 221').waitFor()
    await button('上一页').click()
    await page.getByText('第 1 页', { exact: true }).waitFor()
    await button('停在这里').click()
    await button('收车结算').waitFor()
    const billing = page.getByRole('progressbar', { name: '停车计费进度' })
    const progress = await billing.evaluate(el => el.position)
    assert.ok(progress >= 3.5 / 8 && progress < 3.6 / 8)
    await capture('driving')
    lot.driving = { ...session, startedAt: now - 9 * hour, earned: 192 }
    await refresh(parking)
    await page.getByText('已满 8 小时').first().waitFor()
    assert.equal(await billing.evaluate(el => el.position), 1)
    await button('收车结算').click()
    await button('停在这里').waitFor()
    await visitWallet()

    await open('/partners')
    await button('找搭子').waitFor()
    await capture('partners')
    await button('找搭子').click()
    await inView('.market')
    await button('已关注').click()
    assert.equal(await page.locator('.directory li').count(), 2)
    await button('全部').click()
    await button('下一页').click()
    await page.getByText('半夏', { exact: true }).waitFor()
    await refresh(partners)
    await button('上一页').click()
    await approve('请 TA · 100 币', '确认 · 100 币')
    await button('放手 · 退 100 币').waitFor()
    await assertCoins()
    settled = 140
    await refresh(partners)
    await page.locator('.slots').getByText('140 币').waitFor()
    const shift = page.getByRole('progressbar', { name: '搭子位 1 今日已用时长' })
    assert.equal(await shift.evaluate(el => el.position), 3.5/8)
    await capture('hired')
    await button('本页可请').click()
    assert.equal(await page.locator('.directory li').count(), cards.length - 1)
    await button('查看收支').click()
    await page.getByText('营业收入', { exact: true }).waitFor()
    await approve('放手 · 退 100 币', '放手 · 退 100 币')
    await page.locator('.slots .vacant').nth(1).waitFor()
    await visitWallet()
    await open('/partners?peer=302')
    await page.getByRole('heading', { name: '鱼友名片' }).waitFor()
    await inView('.market')
    assert.equal(await page.locator('.directory li').count(), 1)
    await open('/partners?tab=stall')
    await button('接力开摊').waitFor()
    await inView('.stall')
    assert.deepEqual(writes.map(w => w.action), ['park','collect','hire','release'])
    assert.deepEqual(errors, [])
    console.log('PASS', 'V3', width)
  } catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(0, 900))
    throw error
  } finally { await ctx.close() }
}
try {
  for (const width of [1440, 390, 1024, 768, 320]) await run(width)
} finally { await browser.close() }
