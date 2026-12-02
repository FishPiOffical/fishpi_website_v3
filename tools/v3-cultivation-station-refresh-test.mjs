import assert from 'node:assert/strict'
import { installWorkspaceDialog, moduleFrom, moduleUrl, trialPanelModule } from './helpers/cultivation-ui-fixture.mjs'
import { mock } from 'node:test'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<div id="app"></div>', { pretendToBeVisual: true })
installWorkspaceDialog(window)
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, nextTick, reactive } = await import('vue')
const { createPinia } = await import('pinia')
const fixtures = globalThis.stationTest = {
  auth: reactive({ account: { oId: 'traveler' }, accessToken: 'fixture', initialized: true, isLoggedIn: true }),
}
const api = moduleUrl(`
  export class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status }
  }
  export const getAuthContextVersion = () => 1
  export const useAuthStore = () => globalThis.stationTest.auth
  export const readCultivation = () => globalThis.stationTest.read()
  export const readCultivationCatalog = () => globalThis.stationTest.catalog
  export const readCultivationPaymentReceipt = (input, key) => globalThis.stationTest.lookup(input, key)
  export const writeCultivationReceipt = async () => ({ message: await globalThis.stationTest.write(), refined: null })
  export const profileOperationKey = () => 'test-key'
  export const usePageSeo = () => {}
`)
const { ApiError } = await import(api)
const storeModule = await moduleFrom('src/stores/cultivation.ts', {
  './auth': api, '@/api/http': api, '@/api/v3-cultivation': api, '@/api/v3-profile': api,
})
const { useCultivationStore } = await import(storeModule)
const time = new URL('../src/utils/time.ts', import.meta.url).href
const journeyPanel = await moduleFrom('src/components/cultivation/JourneyPanel.vue', {
  '@/utils/time': time,
  './journeyPageDisplay': await moduleFrom('src/components/cultivation/journeyPageDisplay.ts', {
    '@/components/pets/species': await moduleFrom('src/components/pets/species.ts'), '@/utils/time': time,
  }),
  './JourneyInvitations.vue': await moduleFrom('src/components/cultivation/JourneyInvitations.vue', { '@/utils/time': time }),
})
const alchemyPanel = await moduleFrom('src/components/cultivation/AlchemyPanel.vue', {
  './inventoryPill': await moduleFrom('src/components/cultivation/inventoryPill.ts'),
  './materialDescription': new URL('../src/components/cultivation/materialDescription.ts', import.meta.url).href,
  './MaterialCost.vue': await moduleFrom('src/components/cultivation/MaterialCost.vue', {
    './materialDescription': new URL('../src/components/cultivation/materialDescription.ts', import.meta.url).href,
  }),
})
const { default: View } = await import(await moduleFrom('src/views/CultivationView.vue', {
  '@/composables/useCultivationPortraitVariant': moduleUrl(`import {ref} from '${import.meta.resolve('vue')}'; export const provideCultivationPortraitVariant=()=>({variant:ref('female')})`),
  '@/components/cultivation/paperDoll': await moduleFrom('src/components/cultivation/paperDoll.ts'),
  '@/composables/useDialog': new URL('../src/composables/useDialog.ts', import.meta.url).href,
  '@/components/cultivation/CultivationFeedback.vue': await moduleFrom('src/components/cultivation/CultivationFeedback.vue', { '@/stores/cultivation': storeModule }),
  '@/stores/cultivation': storeModule, '@/stores/auth': api, '@/composables/usePageSeo': api,
  '@/components/cultivation/JourneyPanel.vue': journeyPanel,
  '@/components/cultivation/AlchemyPanel.vue': alchemyPanel,
  '@/components/cultivation/TrialPanel.vue': await trialPanelModule(),
}))

const start = 1800000000000
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: start })
let calls = 0, writes = 0, gate, failStatus = 0, hidden = false
let incoming = []
fixtures.catalog = {
  realms: [{ id: 1, name: '筑基', threshold: 1600000, stages: 12, base: 85 }],
  world: { regions: [{ id: 1, name: '云栖山' }] },
  gear: { items: [] }, journey: {
    routes: [{ id: 'foot', name: '古道步行' }, { id: 'cart', name: '驿车巡游' }], seeds: [], growHours: 8,
  },
}
const firstPage = { region: 1, route: 'foot', story: '最初的见闻', pet: '', mount: '' }
let trip = { outgoing: null, pages: [firstPage] }
Object.defineProperty(document, 'hidden', { get: () => hidden })
fixtures.read = async () => {
  calls++
  if (gate) await gate.promise
  if (failStatus) throw new ApiError('驿站读取失败', failStatus)
  return {
    serverNow: Date.now(), stones: 10, hp: 10, maxHp: 10, xp: 0, threshold: 100, daily: 1,
    realm: 1, inventory: [], gear: { equipped: {}, owned: [] }, world: { region: 1, monsters: [], fusion: {} }, trial: {}, recent: [],
    journey: { plot: null, framed: '', partners: [], seeds: [], incoming: incoming.filter(i => i.expiresAt > Date.now()), ...trip },
  }
}
fixtures.write = () => { writes++; throw new ApiError('回执未知', 503) }
const app = createApp(View), pinia = createPinia()
app.component('RouterLink', { render: () => null })
app.use(pinia)
const game = useCultivationStore(pinia)
async function flush() {
  await new Promise(resolve => setImmediate(resolve))
  await nextTick()
}
async function advance(ms) {
  mock.timers.tick(ms)
  await flush()
}
async function visible(on) {
  hidden = !on
  document.dispatchEvent(new window.Event('visibilitychange'))
  await flush()
}
async function choose(tab) {
  if (document.querySelector('dialog[open]')) { document.querySelector('.workspace-head button').click(); await flush() }
  if (tab === '洞府') return
  const button = [...document.querySelectorAll('.cult-nav button')].find(b => b.textContent === tab)
  assert.ok(button, '缺少标签 ' + tab)
  button.click()
  await flush()
}
const view = app.mount('#app')
try {
  assert.equal(view.canRecoverOffline, false, '首次本人状态到达前仍走全站离线路由')
  await flush()
  assert.equal(view.canRecoverOffline, true)
  await choose('山海驿站')
  let previous = calls
  incoming = [{ ticket: 'guest', fromName: '林舟', toName: '阿云', region: 1, route: 'foot', expiresAt: Date.now() + 18000 }]
  await advance(14000)
  assert.equal(calls, previous, '无邀请时也应等待正常的轮询间隔')
  await advance(2000)
  assert.equal(calls, ++previous)
  assert.equal(game.state.journey.incoming.length, 1, '已有页面无需操作即可发现新邀请')
  assert.match(document.querySelector('[aria-label="收到的同行邀请"]').textContent, /林舟/)
  assert.ok(document.querySelector('.travel-plan'), '留在出游画面也能直接看见新邀请')

  await advance(2500)
  assert.equal(calls, ++previous, '靠近到期时优先按到期时间读取')
  assert.equal(game.state.journey.incoming.length, 0)
  await advance(13000)
  assert.equal(calls, previous, '提前核对过期后不得留下原周期的定时器')

  gate = Promise.withResolvers()
  await advance(3000)
  assert.equal(calls, ++previous)
  await advance(60000)
  assert.equal(calls, previous, '读取慢于轮询间隔时不可重叠读取')
  gate.resolve()
  gate = undefined
  await flush()

  await visible(false)
  await advance(60000)
  assert.equal(calls, previous)
  await visible(true)
  assert.equal(calls, ++previous, '回到可见状态立即核对')
  await choose('行囊')
  await advance(60000)
  assert.equal(calls, previous, '离开驿站应停止轮询')

  await choose('山海驿站')
  previous = calls
  failStatus = 503
  await advance(16000)
  assert.equal(calls, ++previous)
  assert.match(document.querySelector('[role=alert]').textContent, /驿站读取失败/)
  assert.ok(game.state, '短暂读错保留驿站快照和表单')
  await game.submit({ action: 'trip-cancel', ticket: 'stale' })
  assert.equal(writes, 0, '快照待核对时不能据此写入')
  failStatus = 0
  await advance(14000)
  assert.equal(calls, previous, '短暂读错也要等待完整轮询间隔')
  await advance(2000)
  assert.equal(calls, ++previous, '暂时读错后能自动恢复')
  assert.ok(game.state)
  assert.equal(game.readError, '')

  await game.submit({ action: 'trip-cancel', ticket: 'uncertain' })
  assert.ok(game.pending)
  await visible(false)
  await visible(true)
  await advance(60000)
  assert.equal(calls, previous, '未确认写等待原键核对，自动唤醒不应另起读取')
  assert.equal(writes, 1, '轮询不得重放写操作')
  const original = game.pending
  await visible(false)
  window.dispatchEvent(new window.Event('online'))
  await flush()
  assert.equal(calls, previous, '后台恢复联网后，等页面可见再读取')
  await visible(true)
  assert.equal(calls, ++previous)
  assert.equal(game.pending, original)
  assert.equal(writes, 1, '恢复网络只能重读，原键写入由玩家核对')
  fixtures.write = () => { writes++; return '原操作已确认' }
  await game.retry()
  await flush()
  assert.equal(game.pending, null)
  assert.equal(calls, ++previous)

  failStatus = 403
  await advance(16000)
  assert.equal(calls, ++previous)
  assert.equal(game.state, null, '失去权限必须清理旧邀请与本人状态')
  assert.equal(view.canRecoverOffline, false, '没有本人快照时须撤销本页离线恢复资格')
  await advance(60000)
  assert.equal(calls, previous, '权限错误不自动重试')
  failStatus = 0
  document.querySelector('[role=alert] button').click()
  await flush()
  assert.ok(game.state)

  const stationStatus = () => document.querySelector('[aria-label="驿站邀请答复"]').textContent.trim()
  const response = { ticket: 'revisit-1', toName: '望潮', region: 1, route: 'foot' }
  const invitation = { ...response, fromName: '泊舟', expiresAt: Date.now() + 86400000 }
  async function pollTrip(outgoing, outgoingResult, pages = [firstPage]) {
    trip = { outgoing, pages }
    if (outgoingResult !== undefined) trip.outgoingResult = outgoingResult
    await advance(16000)
  }
  await pollTrip(invitation, null)
  await pollTrip(null, { ...response, status: 'accepted' })
  assert.match(stationStatus(), /望潮接受了你的同行邀请（云栖山 · 古道步行）/)
  assert.doesNotMatch(stationStatus(), /新画页|已结束/)
  await choose('行囊')
  await choose('山海驿站')
  assert.match(stationStatus(), /望潮接受了你的同行邀请/, '重进驿站仍能看见上次应邀')

  const nextInvite = { ...invitation, ticket: 'revisit-2' }
  await pollTrip(nextInvite, { ...response, status: 'accepted' })
  assert.doesNotMatch(stationStatus(), /接受了|婉拒了/, '新邀请待回应时不能沿用上一张票的答复')
  const waiting = document.querySelector('[aria-label="已发邀请"]')
  assert.match(waiting.textContent, /望潮/)
  assert.match(waiting.textContent, /等待|待.*答复/)
  await pollTrip(null, { ...response, ticket: nextInvite.ticket, status: 'declined' })
  assert.match(stationStatus(), /望潮婉拒了你的同行邀请（云栖山 · 古道步行）/)
  assert.doesNotMatch(stationStatus(), /接受了|新画页|已结束/)

  const oldReply = { ...response, ticket: nextInvite.ticket, status: 'declined' }
  await pollTrip({ ...invitation, ticket: 'expired-after-revisit', toName: '溪云' }, oldReply)
  await pollTrip(null, oldReply)
  assert.match(stationStatus(), /溪云.*已结束/, '新票撤回或到期后，回复仍指向此前的旧票')
  assert.doesNotMatch(stationStatus(), /溪云.*接受了|溪云.*婉拒了|望潮婉拒了/)

  await pollTrip({ ...invitation, ticket: 'older-tab' }, oldReply)
  await pollTrip(null, { ...response, ticket: 'newer-tab', toName: '叶青', status: 'accepted' })
  assert.match(stationStatus(), /叶青接受了你的同行邀请/, '两次轮询之间从另一窗口发出的邀请，以最新的实际答复为准')
  assert.doesNotMatch(stationStatus(), /已结束/)

  await pollTrip({ ...invitation, ticket: 'legacy' }, undefined)
  await pollTrip(null, undefined)
  assert.match(stationStatus(), /同行邀请已结束/, '旧服务没有答复字段，只能确认结束')
  assert.doesNotMatch(stationStatus(), /接受了|婉拒了/)
  const newRoute = { ticket: 'first-cart', route: 'cart' }
  await pollTrip({ ...invitation, ...newRoute }, null)
  await pollTrip(null, { ...response, ...newRoute, status: 'accepted' }, [firstPage, { ...firstPage, route: 'cart', story: '驿车初游' }])
  assert.match(stationStatus(), /接受了你的同行邀请.*已收录新画页/s, '首次应邀也提示新画页')

  const previousAccountRead = Promise.withResolvers()
  const readCurrent = fixtures.read
  fixtures.read = async () => {
    const actor = fixtures.auth.account.oId
    const snapshot = await readCurrent()
    if (actor === 'traveler') await previousAccountRead.promise
    return snapshot
  }
  const late = game.load({ background: true })
  trip = { outgoing: null, outgoingResult: null, pages: [] }
  fixtures.auth.account = { oId: 'another-traveler' }
  await flush()
  await choose('山海驿站')
  previousAccountRead.resolve()
  await late
  await flush()
  assert.doesNotMatch(document.querySelector('.station-workspace').textContent, /望潮|最初的见闻|驿车初游/,
    '换人后，上一位的迟到读取也不能恢复邀请答复或收藏')
  assert.equal(game.state.journey.pages.length, 0)
  fixtures.read = readCurrent

  // 带上真实的丹房和用料组件，开炉资格必须由读回的材料变化驱动。
  const hour = 3_600_000
  const huntStart = Date.now()
  let hunting = true
  fixtures.catalog = { ...fixtures.catalog,
    realms: [{ ...fixtures.catalog.realms[0], stoneRate: 100, herbName: '灵植', beastName: '兽材' }],
    pills: ['qi', 'entry'].map(id => ({ id, name: id === 'qi' ? '聚气丹' : '引境丹', herb: 8, beast: 4, feeUnits: 2, effectLabels: [] })),
    grades: ['下品','中品','上品','极品'], catalysts: ['普通','精制','珍稀','极品'],
    odds: [[80,18,2,0]], synthesisRatio: 4, hunt: { herb: 4, beast: 2, common: 1 },
  }
  const readStation = fixtures.read
  fixtures.read = async () => {
    const snapshot = await readStation()
    const hours = Math.floor((Date.now() - huntStart) / hour)
    return { ...snapshot, hunting, xp: hours * 100, threshold: 10_000, stones: hours * 100,
      materials: [{ realm: 1, herb: hours * 4, beast: hours * 2, catalysts: [hours,0,0,0], legacyMain: 0 }] }
  }
  await game.load({ refreshCatalog: true })
  await choose('洞府')
  previous = calls
  await advance(55_000)
  assert.equal(calls, previous, '巡猎不需要每十五秒读取')
  await advance(hour - 55_000)
  assert.equal(calls, ++previous)
  assert.equal(document.querySelector('#cult-xp').value, 100, '停在洞府也能看见最新巡猎修为')
  await choose('丹房')
  const trialFamily = [...document.querySelectorAll('.recipe-families button')].find(el => el.textContent === '渡劫')
  trialFamily.click()
  await nextTick()
  const recipe = document.querySelector('.recipe-shelf input[value=entry]')
  recipe.click()
  await nextTick()
  recipe.focus()
  const furnace = () => document.querySelector('.alchemy .cult-primary')
  assert.ok(furnace().disabled)
  failStatus = 503
  await advance(61_000)
  assert.equal(calls, ++previous)
  assert.equal(game.readError, '驿站读取失败')
  assert.equal(document.activeElement, recipe, '短时断网保留正在选择的丹方')
  failStatus = 0
  await advance(hour - 61_000)
  assert.equal(calls, ++previous)
  assert.equal(game.readError, '')
  assert.equal(furnace().disabled, false, '停在丹房获得第二小时材料后，开炉自动解锁')
  assert.equal(document.activeElement, recipe)
  assert.equal(recipe.checked, true)
  await visible(false)
  await advance(5 * hour)
  assert.equal(calls, previous)
  await visible(true)
  assert.equal(calls, ++previous)
  assert.equal(game.state.xp, 700, '后台恢复只按最新服务端快照追平')
  assert.equal(writes, 2, '展示巡猎进展不能触发炼丹或重放原命令')
  hunting = false
  await advance(61_000)
  assert.equal(calls, ++previous)
  await advance(hour)
  assert.equal(calls, previous, '巡猎停止后也停止为丹房读库存')
  await visible(false)
  failStatus = 503
  await visible(true)
  assert.equal(calls, ++previous)
  assert.equal(document.querySelector('.recipe-shelf input[value=entry]'), recipe, '停猎时短暂断网也应保留丹方和弹窗')
  assert.ok(recipe.checked && furnace().disabled)
  failStatus = 0
  document.querySelector('.cult-feedback [role=alert] button').click()
  await flush()
  assert.equal(calls, ++previous)
  assert.ok(recipe.checked && !furnace().disabled)
  assert.equal(writes, 2)
  await choose('行囊')
  const beforeRecovery = fixtures.read
  const clockSkew = 900_000
  let readyAt = Date.now() + clockSkew + 4_000
  fixtures.read = async () => {
    const snapshot = await beforeRecovery()
    return { ...snapshot, xp: snapshot.threshold, serverNow: snapshot.serverNow + clockSkew,
      trial: { readyAt, opened: true, failures: 1, failBonus: 10, entryBonus: 0, base: 85, chance: 95, guaranteed: false, options: [] },
      buffs: { spiritMs: 0, treasureMs: 0 }, autoheal: { grade: 0, threshold: 0 } }
  }
  await game.load()
  await flush()
  previous = calls
  await advance(3_900)
  assert.equal(calls, previous)
  await advance(300)
  assert.equal(calls, ++previous, '停猎时行囊也应在调息结束后更新服药资格')
  await advance(60_000)
  assert.equal(calls, previous, '已到期的调息不应增设轮询')

  // 本地经过了调息截止时间，页面仍须等真实玩家状态读回。
  await choose('洞府')
  readyAt = Date.now() + clockSkew + 4_000
  await game.load()
  await flush()
  const trialButton = [...document.querySelectorAll('.abode-links button')].find(b => b.textContent.trim() === '渡劫调息')
  trialButton.click()
  await flush()
  const remaining = () => document.querySelector('[aria-label="剩余调息时间"]')?.textContent
  const confirm = () => [...document.querySelectorAll('dialog button')].find(b => b.textContent.includes('确认渡劫'))
  assert.equal(remaining(), '00:00:04')
  previous = calls
  await advance(2_000)
  assert.equal(remaining(), '00:00:02', '倒计时随时间变化')
  assert.equal(calls, previous, '倒计时只刷新显示')
  gate = Promise.withResolvers()
  await advance(2_200)
  assert.equal(calls, ++previous, '即使电脑和服务器时间有偏差，到点也只核对一次')
  assert.equal(remaining(), '00:00:00')
  assert.match(document.querySelector('#cultivation-trial').textContent, /等待核对/)
  assert.ok(!confirm() || confirm().disabled, '服务端尚未答复，不能渡劫')
  gate.resolve()
  gate = undefined
  await flush()
  assert.equal(remaining(), undefined)
  document.querySelector('dialog button[data-guard-key=none]').click()
  await flush()
  assert.equal(confirm().disabled, false, '服务端确认调息完毕后才能提交')
  assert.equal(writes, 2, '调息结束和选择无丹都不自动渡劫')
  readyAt = Date.now() + clockSkew + 11_000
  await game.load()
  await flush()
  await advance(1_000)
  assert.equal(remaining(), '00:00:10', '前一次已到零的显示时钟会随新快照恢复')
  // 模拟服归元丹后的本人快照先到，目录另需三秒。保留本人快照自己的时间基准。
  const directory = fixtures.catalog
  const slowCatalog = Promise.withResolvers()
  fixtures.catalog = slowCatalog.promise
  const recoverySnapshotAt = Date.now()
  readyAt = recoverySnapshotAt + clockSkew + 5_000
  const loadingRecovery = game.load({ refreshCatalog: true })
  await flush()
  previous = calls
  await advance(3_000)
  fixtures.catalog = directory
  slowCatalog.resolve(directory)
  await loadingRecovery
  await flush()
  assert.equal(game.receivedAt, recoverySnapshotAt, '到时核对与倒计时都以本人快照的接收时间为准')
  assert.equal(remaining(), '00:00:02', '目录加载的三秒已经过去，不能加回调息')
  await advance(1_000)
  assert.equal(remaining(), '00:00:01')
  await advance(1_200)
  assert.equal(calls, ++previous, '缩短后的到期时间只发起一次本人读取')
  assert.equal(remaining(), undefined)
  await advance(5_000)
  assert.equal(calls, previous, '旧截止时间不会再触发核对')
  assert.equal(writes, 2, '新截止时间不会自动渡劫')
  // 模拟可见窗口从休眠恢复，墙钟前进，但原先两小时的 setTimeout 没有提前到期。
  const wallNow = Date.now
  let skipped = 0
  const wallClock = mock.method(Date, 'now', () => wallNow() + skipped)
  readyAt = Date.now() + clockSkew + 2 * hour
  await game.load()
  await flush()
  previous = calls
  skipped = 2 * hour - 2_000
  await advance(1_000)
  assert.equal(remaining(), '00:00:01')
  assert.equal(calls, previous)
  failStatus = 503
  await advance(1_000)
  assert.equal(remaining(), '00:00:00')
  assert.equal(calls, ++previous, '可见倒计时跨零会主动核对，不再等原来的两小时定时器')
  assert.ok(confirm().disabled)
  await advance(9_000)
  assert.equal(calls, previous, '一次核对失败后不会每秒重读')
  failStatus = 0
  document.querySelector('.cult-feedback [role=alert] button').click()
  await flush()
  assert.equal(calls, ++previous)
  assert.equal(remaining(), undefined)
  assert.equal(writes, 2)
  wallClock.mock.restore()
  await choose('洞府')
  fixtures.read = beforeRecovery
  hunting = true
  await visible(true)
  assert.equal(calls, ++previous)
  const cnMidnight = Date.UTC(2026, 10, 28, 16)
  const testStarted = Date.now()
  let fullRealm = true
  fixtures.catalog.formation = { dailyMs: 7200000, levels: [] }
  fixtures.read = async () => {
    calls++
    const serverNow = cnMidnight - 3_000 + (Date.now() - testStarted)
    const remainingMs = fullRealm ? (serverNow < cnMidnight ? 200 : 7200000) : Math.max(0, cnMidnight + 8_000 - serverNow)
    return { ...game.state, hunting: false, xp: fullRealm ? 100 : 10, threshold: 100, trial: {}, serverNow,
      formation: { level: 1, mode:'meditate', remainingMs, percent: 3, next: null } }
  }
  await game.load({ refreshCatalog:true })
  await flush()
  previous = calls
  await advance(1_100)
  assert.equal(calls, previous, '满境冻结剩下200毫秒阵时，不能每半秒读取')
  await advance(2_100)
  assert.equal(calls, ++previous, '北京时间跨日仅触发一次核对，包括满境的打坐角色')
  assert.equal(game.state.formation.remainingMs, 7200000)
  fullRealm = false
  await game.load()
  await flush()
  previous = calls
  await advance(7_400)
  assert.equal(calls, previous, '打坐剩余时间未走完，等待服务端到期时间')
  await advance(600)
  assert.equal(calls, ++previous, '当日阵时用尽后自动读取')
  assert.equal(game.state.formation.remainingMs, 0)

  await choose('大地图')
  const notification = '已开始后台历练'
  fixtures.write = () => { writes++; return notification }
  await game.submit({ action: 'hunt', active: true })
  await flush()
  function feedback(inDialog) {
    const boxes = document.querySelectorAll('.cult-feedback')
    assert.equal(boxes.length, 1, '全游戏只显示一个操作提示')
    assert.equal(!!boxes[0].closest('dialog[open]'), inDialog, '提示应跟随当前操作面板')
    return boxes[0]
  }
  const notice = feedback(true)
  assert.equal(notice.querySelector('[role="status"]').textContent, notification)
  await advance(2_000)
  await choose('洞府')
  assert.equal(feedback(false), notice)
  await choose('行囊')
  assert.equal(feedback(true), notice)
  await advance(3_000)
  assert.equal(document.querySelector('.cult-feedback'), null, '切换玩法不能重置成功提示的显示时间')
  await choose('洞府')
  await choose('大地图')
  assert.equal(document.querySelector('.cult-feedback'), null, '重新打开地图不重播已消失的提示')

  fixtures.write = () => { writes++; throw new ApiError('回执中断', 503) }
  await game.submit({ action: 'artifact-draw', artifact: 'mirror', price: 256 })
  await flush()
  const originalDraw = game.pending
  assert.ok(originalDraw)
  const atDisconnect = writes
  const lookups = []
  fixtures.lookup = (input, key) => { lookups.push({ input, key }); return null }
  await advance(12_000)
  assert.match(feedback(true).textContent, /查询上次结果/)
  await choose('洞府')
  assert.match(feedback(false).textContent, /查询上次结果/)
  await choose('行囊')
  const lookup = [...feedback(true).querySelectorAll('button')].find(button => button.textContent.trim() === '查询上次结果')
  assert.ok(lookup && !lookup.disabled)
  lookup.click()
  await flush()
  assert.deepEqual(lookups, [{ input: originalDraw.input, key: originalDraw.key }])
  assert.equal(game.pending, null)
  assert.equal(writes, atDisconnect, '恢复只查原回执')
} finally {
  app.unmount()
  const atUnmount = calls
  try {
    await visible(true)
    await advance(120000)
    assert.equal(calls, atUnmount, '卸载后清除计时器和可见性监听')
  } finally {
    mock.timers.reset()
    window.close()
    delete globalThis.stationTest
  }
}
console.log('PASS 驿站邀请、换号隔离、丹房更新、调息倒计时、到期核对与统一操作提示')
