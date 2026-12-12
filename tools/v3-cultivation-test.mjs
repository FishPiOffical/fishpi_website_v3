import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
import { createPinia, defineStore, setActivePinia } from 'pinia'
import { computed, ref } from 'vue'

const moduleURL = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const transport = moduleURL(`
  export class ApiError extends Error {
    constructor(message, status, code) { super(message); this.status = status; this.code = code }
  }
  export const getAuthContextVersion = () => 1
  export const request = (...args) => globalThis.cultivationTest.request(...args)
`)
const { ApiError } = await import(transport)
let id = 0
const useAuthStore = defineStore('test-cultivation-auth', () => {
  const account = ref({ oId: 'first' }), accessToken = ref('test')
  return { account, accessToken, isLoggedIn: computed(() => !!account.value && !!accessToken.value) }
})
globalThis.cultivationTest = { useAuthStore, key: () => 'test-' + ++id }
async function source(file, aliases) {
  let js = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replaceAll('import.meta.env.SSR', 'false')
  for (const [from, to] of Object.entries(aliases)) js = js.replaceAll("'" + from + "'", "'" + to + "'")
  return moduleURL(js)
}
const api = await source('src/api/v3-cultivation.ts', { './http': transport })
const store = await source('src/stores/cultivation.ts', {
  '@/components/cultivation/materialDescription': new URL('../src/components/cultivation/materialDescription.ts', import.meta.url).href,
  pinia: import.meta.resolve('pinia'), vue: import.meta.resolve('vue'),
  '@/api/http': transport, '@/api/v3-cultivation': api,
  '@/api/v3-profile': moduleURL('export const profileOperationKey = globalThis.cultivationTest.key'),
  './auth': moduleURL('export const useAuthStore = globalThis.cultivationTest.useAuthStore'),
})
setActivePinia(createPinia())
const game = (await import(store)).useCultivationStore(), auth = useAuthStore()
const catalog = { gear: { items: [], herb: 12, beast: 8, feeUnits: 4 }, journey: { routes: [], seeds: [], growHours: 8 }, realms: [], grades: [], catalysts: [], pills: [], odds: [],
  hunt: { herb: 4, beast: 2, common: 1, veinChance: 12, veinHerb: 2, veinCommon: 1, foodHours: 8 },
  rubbing: { herb: 48, beast: 24, catalysts: 12, plainFeeUnits: 12, colorFeeUnits: 30 },
  world: { regions: [], themes: [], limits: { normal: 6, elite: 2, explore: 3 }, exploration: [],
    normalFoodChance: 20, eliteCatalystOdds: [55, 33, 10, 2], treasureBeast: 3 } }
const fixture = {
  gear: { points: -3, owned: [], equipped: {weapon:'',robe:'',relic:'',outfit:'',dye:''}, active:'' },
  journey: { partners: [], incoming: [], outgoing:null, pages:[], framed:'', seeds:[], plot:null },
  realm: 0, realmName: '炼气', stage: 1, stageName: '炼气一层', xp: 0, threshold: 100000, daily: 50000,
  bonusUsed: 0, bonusLimit: 3000, stones: 600, hp: 1000, maxHp: 1000, hunting: false, ascended: false,
  inventory: [], materials: [{ realm: 0, herb: 12, beast: 6, legacyMain: 0, catalysts: [4, 0, 0, 0] }],
  food: 0, rubbings: [], previews: [], recent: [], serverNow: 1,
  trial: { base: 100, entryBonus: 0, failBonus: 0, failures: 0, guaranteed: true, chance: 100, opened: false, readyAt: 0, options: [] },
  buffs: { spiritMs: 0, treasureMs: 0, spiritPct: 0, treasurePct: 0 }, autoheal: { grade: 0, threshold: 0 },
  world: { region: 0, x: 2, y: 2, nearby: [], monsters: [], guild: null, guilds: [], collection: [], recent: [],
    daily: { date: '2026-11-27', normal: 1, elite: 0, explore: 2 },
    fusion: { pet: false, garage: false, partners: false }, nextAttackAt: 0, nextExploreAt: 0 },
}
const calls = []
let loseReceipt = true, failRead = false, delayWrite
globalThis.cultivationTest.request = async (path, init) => {
  if (init.method === 'POST') {
    calls.push([path, init.headers['Idempotency-Key'], init.body])
    if (loseReceipt) throw new ApiError('连接中断', 0, 'offline')
    if (delayWrite) await delayWrite.promise
    return { code: 0, data: { action: 'hunt', at: 1, message: '已开始巡猎' } }
  }
  if (failRead) throw new ApiError('读取失败', 503)
  return { code: 0, data: path.endsWith('catalog') ? catalog : fixture }
}
await game.load()
assert.equal(game.state.xp, 0)
assert.equal(game.state.daily, 50000)
assert.equal(game.state.gear.points, -3)
assert.equal(game.state.world.daily.explore, 2)
assert.equal(game.state.materials[0].herb, 12)
await game.submit({ action: 'hunt', active: true })
assert.ok(game.pending)
await game.submit({ action: 'hunt', active: false })
assert.equal(calls.length, 1)
auth.accessToken = 'renewed'
assert.ok(game.pending, '同一身份令牌轮换必须保留原命令')
loseReceipt = false
failRead = true
await game.retry()
assert.deepEqual(calls[0], calls[1])
assert.equal(game.pending, null)
assert.equal(game.state, null)
assert.ok(game.readError)
failRead = false
await game.load()
assert.equal(calls.length, 2, '回执后重新读取失败不得重发写操作')

// A rejected quote must refresh the directory before the player can confirm a different price.
const currentRequest = globalThis.cultivationTest.request
const catalogGate = Promise.withResolvers()
const oldCatalog = game.catalog
globalThis.cultivationTest.request = async (path, init) => {
  if (path.endsWith('catalog')) await catalogGate.promise
  return currentRequest(path, init)
}
const refreshing = game.load({ refreshCatalog: true })
assert.equal(game.catalog, oldCatalog, '重读目录时保留已打开的工作区')
assert.ok(game.loading)
catalogGate.resolve()
await refreshing
assert.notEqual(game.catalog, oldCatalog)
let catalogReads = 0
globalThis.cultivationTest.request = (path, init) => {
  if (init.method === 'POST') throw new ApiError('报价已变更', 409, 'quote_changed')
  if (path.endsWith('catalog')) catalogReads++
  return currentRequest(path, init)
}
failRead = true
await game.load({ refreshCatalog: true })
assert.ok(game.readError)
failRead = false
await game.load()
assert.equal(catalogReads, 2, '强制重读失败后，普通重试必须取得新目录')
assert.equal(game.readError, '')
await game.submit({action:'gear-buy', item:'tide-sword', revision:1, price:512})
assert.equal(game.pending, null)
assert.equal(catalogReads, 3)
assert.equal(game.message, '报价已变更')
globalThis.cultivationTest.request = currentRequest

// 查询失败保留原单。查到历史成交、或明确查无记录后，只通过 GET 刷新当前资产。
const supplies = { coins: 240, realm: 0, date: '2026-12-01', items: [
  { id: 'food', amount: 3, price: 120, remaining: 1 },
  { id: 'heal', amount: 1, price: 180, remaining: 1 },
  { id: 'ward', amount: 1, price: 240, remaining: 1 },
] }
const supplyOrder = offer => ({ action: 'supply-buy', item: offer.id, price: offer.price, date: supplies.date, realm: supplies.realm })
const supplyPurchases = supplies.items.map(offer => {
  const input = supplyOrder(offer)
  return [input, { ...input, paidCoins: offer.price, amount: offer.amount, ...(offer.id === 'food' ? {} : { grade: 0 }),
    at: 1, message: '已购得驿站补给' }]
})
fixture.journey.supplies = supplies
await game.load()
assert.deepEqual(game.state.journey.supplies, supplies)
{
  const [order, receipt] = supplyPurchases[0]
  const before = fixture.food
  let purchases = 0
  globalThis.cultivationTest.request = (path, init) => {
    if (path.endsWith('/supply-buy')) {
      purchases++
      assert.deepEqual(JSON.parse(init.body), { item: order.item, price: order.price, realm: order.realm, date: order.date })
      fixture.food += receipt.amount
      fixture.journey.supplies = { ...supplies, coins: supplies.coins - order.price,
        items: supplies.items.map(item => item.id === order.item ? { ...item, remaining: 0 } : item) }
      return { code: 0, data: receipt }
    }
    return currentRequest(path, init)
  }
  await game.submit(order)
  assert.equal(game.pending, null)
  assert.equal(purchases, 1)
  assert.equal(game.state.food, before + 3)
  assert.equal(game.state.journey.supplies.coins, 120)
  assert.equal(game.state.journey.supplies.items[0].remaining, 0)
  fixture.food = before
  fixture.journey.supplies = supplies
  globalThis.cultivationTest.request = currentRequest
  await game.load()
}
for (const [input, receipt] of [
  [{ action: 'gear-buy', item: 'tide-sword', revision: 1, price: 512 },
    { action: 'gear-buy', item: 'tide-sword', revision: 1, paidPoints: 512, message: '已兑换潮生剑' }],
  [{ action: 'artifact-draw', artifact: 'mirror', price: 256 },
    { action: 'artifact-draw', artifact: 'mirror', won: false, paidPoints: 256, weeklyUsed: 5, message: '未抽中山海留影镜' }],
  [{ action: 'trip-print', source: 'visit-one', edition: 'pair', frame: 'plain', inscription: 'story', signature: true, price: 600 },
    { action: 'trip-print', source: 'visit-one', edition: 'pair', frame: 'plain', inscription: 'story', signature: true,
      work: 'print-one', paidCoins: 600, message: '双份同行画已装裱' }],
  [{ action: 'trip-frame-buy', price: 2400 },
    { action: 'trip-frame-buy', paidCoins: 2400, message: '已解锁青竹画框' }],
  ...supplyPurchases,
]) {
  const endpoint = '/api/v3/me/cultivation/' + input.action
  const writes = [], reads = []
  let storedReceipt = null
  let readFailure
  globalThis.cultivationTest.request = (path, init) => {
    if (path === endpoint) {
      assert.equal(init.method, 'POST')
      writes.push([init.headers['Idempotency-Key'], init.body])
      throw new ApiError('回执断流', 0, 'offline')
    }
    if (path === endpoint + '/receipt') {
      assert.equal(init.method, 'GET')
      assert.equal(init.body, undefined)
      assert.equal(init.cache, 'no-store')
      reads.push(init.headers['Idempotency-Key'])
      if (readFailure) throw readFailure
      return { code: 0, data: storedReceipt ?? { status: 'not_found' } }
    }
    return currentRequest(path, init)
  }
  await game.submit(input)
  assert.ok(game.pending)
  const coinPurchase = 'paidCoins' in receipt
  assert.match(game.message, coinPurchase ? /查询不会扣游园币/ : /查询不会扣分/)
  for (const error of [new ApiError('读取失败', 503, 'offline'), new ApiError('路由不存在', 404, 'not_found')]) {
    readFailure = error
    await game.retry()
    assert.ok(game.pending, '接口不通不能当作未成交')
  }
  readFailure = undefined
  const badReceipts = [
    { status: 'not_found', receipt }, { status: 'unknown' },
    { status: 'completed', receipt: { ...receipt, [coinPurchase ? 'paidCoins' : 'paidPoints']: 1 } },
  ]
  if (input.action === 'supply-buy') {
    for (const changed of [{ item: 'unknown' }, { date: '2026-12-02' }, { price: 1 }, { realm: 1 }, { amount: 2 }, { grade: 1 }]) {
      badReceipts.push({ status: 'completed', receipt: { ...receipt, ...changed } })
    }
  }
  for (const bad of badReceipts) {
    storedReceipt = bad
    await game.retry()
    assert.ok(game.pending, '无效回执不能清除原单或付款')
  }
  storedReceipt = null
  failRead = true
  await game.retry()
  assert.equal(game.pending, null)
  assert.match(game.message, /未查到这次操作的成交记录/)
  assert.ok(game.readError)
  failRead = false
  await game.load()
  await game.retry()
  assert.equal(writes.length, 1, '补积分、跨周恢复额度和点击查询都不会发收费请求')
  assert.ok(writes[0][0])
  assert.deepEqual(reads, Array(badReceipts.length + 3).fill(writes[0][0]))

  // 旧单可能在查询后才到达。只有玩家再次确认相同选项才能发 POST，并沿用原键防止重复成交。
  await game.submit(input)
  assert.deepEqual(writes, Array(2).fill(writes[0]))
  storedReceipt = { status: 'completed', receipt }
  failRead = true
  await game.retry()
  assert.equal(game.pending, null)
  assert.equal(game.message, receipt.message)
  assert.equal(reads.at(-1), writes[0][0])
  failRead = false
  await game.load()
  await game.retry()
  assert.equal(writes.length, 2, '已查到回执后，读取资产失败也不能重复付款')
}
globalThis.cultivationTest.request = currentRequest
// 旧单跨日恢复时只查原购买日。玩家接受新报价后才会创建另一单。
{
  const [order] = supplyPurchases[0]
  const refreshed = { ...supplies, date: '2026-12-02', coins: 1000 }
  const writes = []
  let readKey
  globalThis.cultivationTest.request = (path, init) => {
    if (path.endsWith('/supply-buy')) {
      writes.push({ key: init.headers['Idempotency-Key'], body: JSON.parse(init.body) })
      if (writes.length === 1) throw new ApiError('连接中断', 0, 'offline')
      throw new ApiError('今日库存已售完', 409, 'cultivation_unavailable')
    }
    if (path.endsWith('/supply-buy/receipt')) {
      assert.equal(init.method, 'GET')
      readKey = init.headers['Idempotency-Key']
      return { code: 0, data: { status: 'not_found' } }
    }
    return currentRequest(path, init)
  }
  await game.submit(order)
  fixture.journey.supplies = refreshed
  await game.retry()
  assert.equal(writes.length, 1)
  assert.equal(readKey, writes[0].key)
  assert.equal(game.state.journey.supplies.coins, 1000)
  await game.submit(order)
  assert.equal(writes.length, 1, '拒绝用昨天的确认报价买今天的库存')
  assert.match(game.message, /重新确认/)
  await game.submit({ ...order, date: refreshed.date })
  assert.notEqual(writes[1].key, readKey)
  assert.deepEqual(writes[1].body, { item: order.item, price: order.price, realm: order.realm, date: refreshed.date })
  assert.equal(game.pending, null, '明确拒绝不再恢复扣款')
  globalThis.cultivationTest.request = currentRequest
}
{
  fixture.journey.supplies = supplies
  await game.load()
  const lookup = Promise.withResolvers(), [order, receipt] = supplyPurchases[1]
  globalThis.cultivationTest.request = (path, init) => {
    if (path.endsWith('/supply-buy')) throw new ApiError('连接中断', 0, 'offline')
    if (path.endsWith('/supply-buy/receipt')) return lookup.promise
    return currentRequest(path, init)
  }
  await game.submit(order)
  auth.accessToken = 'refreshed-token'
  assert.deepEqual(game.pending.input, order, '本人令牌轮换保留补给订单')
  const checking = game.retry()
  auth.account = { oId: 'other-supply-buyer' }
  lookup.resolve({ code: 0, data: { status: 'completed', receipt } })
  await checking
  assert.equal(game.state, null)
  assert.equal(game.pending, null)
  assert.equal(game.message, '', '换号后迟到的原单回执不能写回')
  auth.account = { oId: 'first' }
  globalThis.cultivationTest.request = currentRequest
}
delete fixture.journey.supplies
await game.load()
assert.equal(game.state.journey.supplies, undefined, '旧服务端缺少驿站报价时不生成库存')

// 断线后只查询原结果。补料或换宗都不会让未成交的旧操作自动生效。
{
  const id = '972'
  const study = {
    projects: [0, 1, 2].map(theme => ({ theme, count: 0, unlocked: theme === 0 })),
    roster: [{ name: '小竹', realm: 0, me: true, ascended: false, contributions: 0 }],
    pages: [{ theme: 0, realm: 0, at: 1, author: '小竹' }], contributedToday: false,
  }
  catalog.world.guildStudy = { goal: 6, herb: 8, beast: 4, feeUnits: 2 }
  fixture.world.guild = { id, name: '青竹', members: 1, theme: 0, study }
  fixture.world.guilds = [fixture.world.guild]
  await game.load({ refreshCatalog: true })
  assert.deepEqual(game.state.world.guild.study, study)
  assert.equal(game.state.world.guilds[0].study, undefined)
  assert.equal(game.catalog.world.guildStudy.goal, 6)
  for (const [order, extra] of [
    [{ action: 'guild-contribute', guildId: id, theme: 1, realm: 0, date: fixture.world.daily.date }, { count: 1 }],
    [{ action: 'guild-craft', guildId: id, theme: 0, realm: 0 }, { item: { theme: 0, realm: 0 } }],
    [{ action: 'guild-publish', guildId: id }, { added: 1 }],
  ]) {
    const actions = []
    let lookup = null
    globalThis.cultivationTest.request = async (path, init) => {
      if (!path.includes('/' + order.action)) return currentRequest(path, init)
      actions.push([init.method, init.headers['Idempotency-Key']])
      if (init.method === 'POST') throw new ApiError('断线', 0, 'offline')
      assert.ok(path.endsWith('/receipt'))
      return { code: 0, data: lookup ? { status: 'completed', receipt: lookup } : { status: 'not_found' } }
    }
    await game.submit(order)
    const key = game.pending.key
    await game.retry()
    assert.equal(game.pending, null)
    assert.match(game.message, /未查到/)
    await game.submit(order)
    lookup = { ...order, ...extra, guildId: 'other', message: '不属于本次宗门' }
    await game.retry()
    assert.ok(game.pending, '不能确认其他宗门的回执')
    lookup = { ...order, ...extra, message: '已恢复原结果' }
    await game.retry()
    assert.equal(game.message, '已恢复原结果')
    assert.deepEqual(actions, ['POST','GET','POST','GET','GET'].map(method => [method, key]))
    assert.equal(game.pending, null)
  }
  globalThis.cultivationTest.request = currentRequest
  fixture.world.guild = null
  fixture.world.guilds = []
  delete catalog.world.guildStudy
  await game.load({ refreshCatalog: true })
}

// 两人原本都是普通退宗。丢掉拒绝响应后，同一键核对不能升级成解散。
const leaves = []
globalThis.cultivationTest.request = (path, init) => {
  if (init.method !== 'POST') return currentRequest(path, init)
  leaves.push([init.headers['Idempotency-Key'], init.body])
  if (leaves.length === 1) throw new ApiError('连接中断', 0, 'offline')
  throw new ApiError('宗门人数已变化，请重新确认', 409, 'guild_membership_changed')
}
await game.submit({ action: 'guild-leave', guildId: '123', confirmDissolve: false })
assert.ok(game.pending)
failRead = true
await game.retry()
assert.deepEqual(leaves[1], leaves[0])
assert.equal(game.pending, null, '服务端已明确拒绝原退宗，不应再次提交')
assert.ok(game.readError)
failRead = false
await game.load()
assert.equal(leaves.length, 2, '重读失败后只重试读，不再发送退宗')
globalThis.cultivationTest.request = currentRequest

// 两个窗口抢最后一份材料。落败窗口漏收回执，核对时须区分业务拒绝与未确认错误。
for (const input of [
  { action: 'refine', realm: 0, pill: 'qi', grade: 0 },
  { action: 'gear-forge', realm: 0, item: 'bamboo-sword' },
  { action: 'gear-reforge', realm: 1, item: 'f-1' },
  { action: 'gear-engrave', item: 'f-1', mark: 'edge' },
  { action: 'artifact-convert', realm: 0, pill: 'qi', grade: 3 },
]) {
  const attempts = []
  globalThis.cultivationTest.request = (path, init) => {
    if (init.method !== 'POST') return currentRequest(path, init)
    attempts.push([path, init.headers['Idempotency-Key'], init.body])
    if (attempts.length === 1) throw new ApiError('回执中断', 0, 'offline')
    if (attempts.length === 2) throw new ApiError('请求键冲突', 409, 'idempotency_conflict')
    throw new ApiError('材料不足', 409, 'cultivation_unavailable')
  }
  await game.submit(input)
  assert.ok(game.pending)
  assert.match(game.message, /未(?:制成|加工)且材料足够/, '核对前应说明原操作仍可能首次成功')
  await game.retry()
  assert.ok(game.pending, '请求键冲突不能证明是否已制作')
  failRead = true
  await game.retry()
  assert.equal(game.pending, null, input.action + ' 已明确拒绝，应解除锁定')
  assert.equal(game.message, '材料不足')
  assert.ok(game.readError)
  assert.equal(game.refined, null)
  assert.equal(game.forgedItem, '')
  assert.equal(game.converted, null)
  failRead = false
  await game.load()
  await game.retry()
  assert.deepEqual(attempts, Array(3).fill(attempts[0]), '重读库存不会再制作，同一操作始终用原键与原配方')
}
globalThis.cultivationTest.request = currentRequest

// 另一窗口服掉最后一颗丹后，落空的窗口核对同一笔操作，再从最新状态继续巡猎。
{
  const use = { action: 'use', realm: 0, pill: 'qi', grade: 0 }
  const attempts = []
  globalThis.cultivationTest.request = (path, init) => {
    if (!path.endsWith('/use')) return currentRequest(path, init)
    attempts.push([init.headers['Idempotency-Key'], init.body])
    if (attempts.length === 1) throw new ApiError('回执中断', 0, 'offline')
    if (attempts.length === 2) throw new ApiError('请求键冲突', 409, 'idempotency_conflict')
    throw new ApiError('背包中没有这颗丹药', 409, 'cultivation_unavailable')
  }
  await game.submit(use)
  await game.retry()
  assert.ok(game.pending, '未收到最终结果时仍应保留原服丹操作')
  failRead = true
  await game.retry()
  assert.equal(game.pending, null)
  assert.equal(game.message, '背包中没有这颗丹药')
  assert.ok(game.readError, '最终拒绝后读库存失败，应只重读')
  failRead = false
  await game.load()
  await game.retry()
  assert.deepEqual(attempts, Array(3).fill(attempts[0]))
  await game.submit({ action: 'hunt', active: true })
  assert.equal(game.message, '已开始巡猎')
  globalThis.cultivationTest.request = currentRequest
}

// 两窗口同点 95% 渡劫。核对时只允许原轮，并按当前角色实际进度收尾。
{
  const original = { ...fixture, realm: 1, realmName: '筑基', xp: fixture.threshold,
    trial: { ...fixture.trial, base: 85, failures: 1, failBonus: 10, guaranteed: false, opened: true, chance: 95 } }
  const advanced = { ...fixture, realm: 2, realmName: '结丹' }
  const cooled = { ...original, trial: { ...original.trial, failures: 2, readyAt: 4000 } }
  const input = { action: 'breakthrough', realm: 1 }
  const attempts = [], requests = []
  let snapshot = original, reject, readFails = false
  globalThis.cultivationTest.request = async (path, init) => {
    requests.push(init.method || 'GET')
    if (path.endsWith('/breakthrough')) {
      attempts.push([init.headers['Idempotency-Key'], init.body])
      throw reject
    }
    if (readFails) throw new ApiError('洞府读取失败', 503, 'offline')
    return { code: 0, data: path.endsWith('/catalog') ? catalog : snapshot }
  }
  // 另一窗口已通过，服务器明确拒绝，立即重读。即使后续 GET 失败也只重试读。
  await game.load()
  snapshot = advanced
  reject = new ApiError('适用境界已变化，请重新查看', 409, 'cultivation_unavailable')
  readFails = true
  await game.submit(input)
  assert.equal(game.pending, null)
  assert.equal(game.state, null)
  assert.ok(game.readError)
  readFails = false
  await game.load()
  assert.equal(game.state.realm, 2)
  assert.equal(attempts.length, 1)

  for (const current of [advanced, cooled, { ...cooled, serverNow: 5000 },
    { ...original, realm: 8, realmName: '渡劫', ascended: true }]) {
    snapshot = current.ascended ? { ...original, realm: 8, realmName: '渡劫' } : original
    await game.load()
    reject = new ApiError('渡劫回执未到达', 0, 'offline')
    await game.submit({ ...input, realm: snapshot.realm })
    const unknown = game.pending
    assert.ok(unknown)
    assert.match(game.message, /已结束时只显示当前状态.*上次未结算.*按原选择再试/)
    const count = attempts.length
    readFails = true
    await game.retry()
    assert.equal(game.pending.key, unknown.key)
    assert.equal(attempts.length, count, '没有读到当前轮次，不得发送旧操作')
    readFails = false
    snapshot = current
    await game.retry()
    assert.equal(game.pending, null)
    assert.equal(game.noticeAction, undefined, '另一窗口也可能完成本轮，不把结果当作本键的成功回执')
    assert.equal(game.state.trial.failures, current.trial.failures)
    assert.equal(game.state.trial.readyAt, current.trial.readyAt)
    assert.equal(game.state.realm, current.realm)
    assert.equal(game.state.ascended, current.ascended)
    assert.equal(attempts.length, count, '已换轮、调息结束或升境飞升都不能再发旧渡劫')
  }
  snapshot = original
  await game.load()
  await game.submit(input)
  const first = attempts.at(-1)
  reject = new ApiError('幂等请求仍在处理', 409, 'idempotency_conflict')
  await game.retry()
  assert.equal(game.pending.key, first[0])
  assert.deepEqual(attempts.at(-1), first)
  // 核对 GET 仍是原轮，另一个窗口在确认 POST 前先通过。
  reject = new ApiError('适用境界已变化，请重新查看', 409, 'cultivation_unavailable')
  const transportForTrial = globalThis.cultivationTest.request
  globalThis.cultivationTest.request = (path, init) => {
    if (path.endsWith('/breakthrough')) snapshot = advanced
    return transportForTrial(path, init)
  }
  requests.length = 0
  await game.retry()
  assert.deepEqual(requests, ['GET', 'POST', 'GET'])
  assert.deepEqual(attempts.at(-1), first, '仍是原轮时只能用原键和原选择核对')
  assert.equal(game.pending, null)
  assert.equal(game.state.realm, 2)
  globalThis.cultivationTest.request = currentRequest
  await game.load()
}

// 过期的邀请和首领只能核对原目标，不能把操作转给下一封邀请或下一代首领。
const invitation = { ticket: 'first-trip', fromName: '甲', toName: '乙', route: 'foot', region: 0, expiresAt: 5 }
const boss = { target: 'elite', name: '狼王', x: 2, y: 2, generation: 5, hp: 80, maxHp: 480, respawnAt: 0,
  mode: null, countered: false, fed: false, technique: '', hits: 0, counters: 0, charge: 0 }
for (const input of [
  { action: 'trip-accept', ticket: invitation.ticket },
  { action: 'trip-cancel', ticket: invitation.ticket },
  { action: 'boss-join', region: 0, generation: 5, mode: 'reward', feed: false },
  { action: 'attack', region: 0, target: 'elite', generation: 5 },
]) {
  const keys = []
  const trip = 'ticket' in input
  fixture.journey.incoming = input.action === 'trip-accept' ? [invitation] : []
  fixture.journey.outgoing = input.action === 'trip-cancel' ? invitation : null
  fixture.world.monsters = [boss]
  globalThis.cultivationTest.request = (path, init) => {
    if (init.method !== 'POST') return currentRequest(path, init)
    keys.push(init.headers['Idempotency-Key'])
    if (keys.length === 1) throw new ApiError('回执中断', 0, 'offline')
    throw new ApiError('操作条件已变化', 409, trip ? 'cultivation_journey_conflict' : 'cultivation_world_conflict')
  }
  await game.load()
  await game.submit(input)
  await game.retry()
  assert.ok(game.pending, '同一目标仍在，普通冲突本身不能证明操作已结束')
  fixture.journey.incoming = [{ ...invitation, ticket: 'next-trip' }]
  fixture.journey.outgoing = null
  fixture.world.monsters = [{ ...boss, generation: input.action === 'attack' ? 5 : 6, hp: input.action === 'attack' ? 0 : 480 }]
  failRead = true
  await game.retry()
  assert.ok(game.pending, '没有读回权威状态应保留原键')
  failRead = false
  await game.retry()
  assert.equal(game.pending, null, '确认原目标失效后应恢复操作')
  assert.deepEqual(keys, Array(4).fill(keys[0]))
}
fixture.journey.incoming = []
fixture.world.monsters = []
globalThis.cultivationTest.request = currentRequest

const { readCultivationCatalog } = await import(api)
const legacyCatalog = await readCultivationCatalog()
assert.equal(legacyCatalog.synthesisRatio, 4)
assert.equal(legacyCatalog.offlineHours, 24)
for (const [field, minimum] of [['synthesisRatio', 2], ['offlineHours', 1]]) {
  catalog[field] = minimum
  assert.equal((await readCultivationCatalog())[field], minimum)
  for (const invalid of [null, String(minimum), minimum - 1, 2.5, Number.MAX_SAFE_INTEGER + 1]) {
    catalog[field] = invalid
    await assert.rejects(readCultivationCatalog, e => e.code === 'invalid_response')
  }
  delete catalog[field]
}
catalog.journey.seeds = [
  { region: 0, name: '霜竹', dye: 'mist-dye' },
  { region: 2, name: '金蕊', dye: 'ember-dye', swatch: '#B04E54' },
  { region: 3, name: '花种', dye: 'custom-dye' },
]
const seedColors = (await readCultivationCatalog()).journey.seeds.map(seed => seed.swatch)
assert.deepEqual(seedColors, ['#87a9a2', '#B04E54', undefined])
for (const invalidColor of ['#abc', 'red', '#AA0011\n', null]) {
  catalog.journey.seeds[0].swatch = invalidColor
  await assert.rejects(readCultivationCatalog, e => e.code === 'invalid_response')
}
catalog.journey.seeds = []

const { readCultivation } = await import(api)
for (const invalidShop of [
  { ...supplies, date: '2026-02-30' }, { ...supplies, realm: 1 },
  { ...supplies, items: [supplies.items[0], supplies.items[0]] },
  { ...supplies, items: [{ ...supplies.items[0], remaining: 2 }] },
  { ...supplies, items: [{ ...supplies.items[0], amount: 1 }] },
]) {
  fixture.journey.supplies = invalidShop
  await assert.rejects(readCultivation, e => e.code === 'invalid_response')
}
delete fixture.journey.supplies
const liveStateRequest = globalThis.cultivationTest.request
for (const [ascended, reported, expected] of [[false, 500000000, 500000000], [true, 500000000, 0], [true, 0, 0]]) {
  globalThis.cultivationTest.request = async () => ({ code: 0, data: { ...fixture, realm: 8, ascended, daily: reported } })
  assert.equal((await readCultivation()).daily, expected)
}
globalThis.cultivationTest.request = liveStateRequest
assert.equal((await readCultivation()).formation, undefined)
const arrayOffer = { level: 1, realm: 0, percent: 3, cost: 1200, dailyGain: 125, unlocked: true }
catalog.formation = { dailyMs: 7200000, levels: [{ level: 1, realm: 0, percent: 3, cost: 1200 }] }
fixture.formation = { level: 0, mode: 'idle', remainingMs: 0, percent: 0, next: arrayOffer }
assert.deepEqual((await readCultivationCatalog()).formation, catalog.formation)
assert.deepEqual((await readCultivation()).formation.next, { ...arrayOffer, ascended: undefined })
arrayOffer.ascended = false
assert.deepEqual((await readCultivation()).formation, fixture.formation)
fixture.formation.next.cost = -1
await assert.rejects(readCultivation, e => e.code === 'invalid_response')
fixture.formation.next.cost = 1200
await game.load({ refreshCatalog: true })
const arrayPosts = []
globalThis.cultivationTest.request = async (path, init) => {
  if (init.method !== 'POST') return currentRequest(path, init)
  arrayPosts.push([path, init.headers['Idempotency-Key'], JSON.parse(init.body)])
  if (arrayPosts.length === 1) throw new ApiError('回执丢失', 0, 'offline')
  throw new ApiError('等级或定价已经变化', 409, 'cultivation_unavailable')
}
await game.submit({ action:'formation-upgrade', level:1, cost:1200 })
assert.ok(game.pending)
fixture.formation = { level:1, mode:'meditate', remainingMs:7200000, percent:3, next:null }
failRead = true
await game.retry()
assert.ok(game.pending, '核对阵级失败时保留原费用和原键')
failRead = false
await game.retry()
assert.equal(game.pending, null)
assert.equal(game.state.formation.level, 1)
assert.equal(arrayPosts.length, 3)
assert.equal(new Set(arrayPosts.map(call => call[1])).size,1)
assert.deepEqual(arrayPosts[0], arrayPosts[2])
assert.deepEqual(arrayPosts[0][2], { level:1, cost:1200 })
// 新命令同时冻结境界。另一窗口突破后，材料和阵级都没变也须重新确认每日收益。
arrayPosts.length = 0
fixture.formation = { level:0, mode:'idle', remainingMs:0, percent:0, next:arrayOffer }
const originalBalance = fixture.stones
fixture.stones = 4800
await game.load()
await game.submit({ action:'formation-upgrade', level:1, cost:1200, realm:0 })
assert.ok(game.pending)
fixture.realm = 1
fixture.formation.next = { ...arrayOffer, dailyGain:500 }
await game.retry()
assert.equal(game.pending, null)
assert.deepEqual(arrayPosts[0], arrayPosts[1], '核对旧报价必须带原境界和原幂等键')
assert.deepEqual(arrayPosts[1][2], { level:1, cost:1200, realm:0 })
assert.match(game.message, /重新确认/)
assert.equal(game.state.formation.next.dailyGain, 500)
arrayPosts.length = 0
fixture.realm = 8
await game.load()
await game.submit({ action:'formation-upgrade', level:1, cost:1200, realm:8, ascended:false })
fixture.ascended = true
fixture.formation.next = { ...arrayOffer, ascended:true, dailyGain:0 }
await game.retry()
assert.deepEqual(arrayPosts[0], arrayPosts[1])
assert.equal(game.pending, null, '渡劫和飞升在同一境阶，旧收益报价仍应作废')
assert.match(game.message, /重新确认/)
assert.equal(game.state.formation.next.dailyGain, 0)
fixture.ascended = false
fixture.realm = 0
fixture.stones = originalBalance
delete catalog.formation
delete fixture.formation
globalThis.cultivationTest.request = currentRequest
const regional = { id: 'regional', name: '凝露方', herb: 4, beast: 0, feeUnits: 1, reagents: { dew: 2 } }
catalog.pills = [{ id: 'spirit', name: '聚灵丹', unit: '百分比', effects: [0.6,1.2,1.8,2.4], effectLabels: [],
  herb: 8, beast: 3, feeUnits: 2, description: '巡猎中逐步补充修为', variants: [regional] }]
assert.deepEqual((await readCultivationCatalog()).pills[0].variants, [regional])
regional.reagents.dew = -1
await assert.rejects(readCultivationCatalog, e => e.code === 'invalid_response', '无效用量不能被算成免费的炉料')
catalog.pills = []
Object.assign(fixture.materials[0], { reagents: { dew: 2, grit: 1 }, reagentProgressMs: 1800000 })
Object.assign(fixture.buffs, { wardPercent: 30, forageHerb: 4 })
const afterForaging = await readCultivation()
assert.equal(afterForaging.materials[0].reagentProgressMs, 1800000)
assert.deepEqual(afterForaging.materials[0].reagents, { dew: 2, grit: 1 })
assert.equal(afterForaging.buffs.wardPercent, 30)
assert.equal(afterForaging.buffs.forageHerb, 4)
assert.equal((await readCultivation()).buffs.spiritRealmPercent, undefined, '旧服务只返回修炼速度')
assert.equal((await readCultivation()).buffs.spiritDurationMs, undefined)
fixture.buffs.spiritRealmPercent = 0.6
assert.equal((await readCultivation()).buffs.spiritRealmPercent, 0.6, '保留聚灵丹的本境百分数')
for (const hours of [6, 8]) {
  fixture.buffs.spiritDurationMs = hours * 3_600_000
  assert.equal((await readCultivation()).buffs.spiritDurationMs, hours * 3_600_000)
}
delete fixture.buffs.spiritDurationMs
delete fixture.buffs.spiritRealmPercent
assert.equal(legacyCatalog.gear.faceOptions, undefined)
assert.equal(legacyCatalog.gear.customFaceColors, undefined)
catalog.gear.customFaceColors = true
assert.equal((await readCultivationCatalog()).gear.customFaceColors, true)
catalog.gear.customFaceColors = 'yes'
await assert.rejects(readCultivationCatalog, e => e.code === 'invalid_response')
delete catalog.gear.customFaceColors
const faceOptions = {
  shape: ['oval', 'square', 'round', 'heart'], skin: ['wheat', 'fair', 'umber', 'honey', 'rose'],
  hair: ['knot', 'short', 'silver', 'twin', 'braid', 'pony', 'wave'], eyes: ['calm', 'keen', 'apricot', 'smile', 'peach'],
}
catalog.gear.faceOptions = faceOptions
assert.deepEqual((await readCultivationCatalog()).gear.faceOptions, faceOptions)
const look = { robe: true, hat: false, basket: false, sword: false, face: { shape: 'heart', skin: 'rose', hair: 'braid', eyes: 'peach' } }
fixture.gear.paperDoll = look
fixture.world.nearby = [{ name: '同行', x: 0, y: 0, outfit: '', dye: '', paperDoll: look }]
fixture.world.nearby.push({ name: '钓客', x: 1, y: 2, outfit: 'fisher', dye: '', paperDoll: null, face: look.face, portraitVariant: 'female' })
const requestState = globalThis.cultivationTest.request
globalThis.cultivationTest.request = (path, init) => {
  assert.equal(path, '/api/v3/me/cultivation?facePalette=2')
  return requestState(path, init)
}
const portraitState = await readCultivation()
assert.deepEqual(portraitState.gear.paperDoll, look)
assert.deepEqual(portraitState.world.nearby[0].paperDoll, look)
assert.equal(portraitState.world.nearby[0].portraitVariant, undefined)
assert.equal(portraitState.world.nearby[1].portraitVariant, 'female')
assert.ok(!('face' in portraitState.world.nearby[1]), '其他玩家的私有面容不进入地图状态')
globalThis.cultivationTest.request = requestState
look.face.hairColor = '#F53207'
look.face.irisColor = '#01CDBE'
fixture.gear.face = look.face
const colored = await readCultivation()
const expectedFace = { ...look.face, hairColor: '#f53207', irisColor: '#01cdbe' }
for (const face of [colored.gear.face, colored.gear.paperDoll.face, colored.world.nearby[0].paperDoll.face])
  assert.deepEqual(face, expectedFace)
for (const key of ['hairColor', 'irisColor']) {
  for (const invalidColor of ['#abc', 'red', '#AA0011\n', null, 1]) {
    look.face[key] = invalidColor
    await assert.rejects(readCultivation, e => e.code === 'invalid_response')
  }
  delete look.face[key]
}
delete fixture.gear.face

const lookWrites = []
globalThis.cultivationTest.request = (path, init) => {
  if (init.method !== 'POST') return requestState(path, init)
  assert.equal(path, '/api/v3/me/cultivation/gear-look')
  lookWrites.push([init.headers['Idempotency-Key'], JSON.parse(init.body)])
  if (lookWrites.length === 1) throw new ApiError('连接中断', 0, 'offline')
  return { code: 0, data: { action: 'gear-look', message: '已保存纸娃娃装扮' } }
}
const draftFace = { ...look.face, hairColor: '#aa33cc', irisColor: null }
await game.submit({ action: 'gear-look', ...look, face: draftFace })
draftFace.hairColor = '#112233'
await game.retry()
assert.equal(game.pending, null)
assert.equal(lookWrites.length, 2)
assert.deepEqual(lookWrites[0][1], { ...look, face: { ...look.face, hairColor: '#aa33cc', irisColor: null } })
assert.deepEqual(lookWrites[1], lookWrites[0])
globalThis.cultivationTest.request = requestState
catalog.gear.faceOptions = { ...faceOptions, hair: null }
await assert.rejects(readCultivationCatalog, e => e.code === 'invalid_response')
delete catalog.gear.faceOptions
delete fixture.gear.paperDoll
fixture.world.nearby = []
assert.equal((await readCultivation()).journey.outgoingResult, undefined, '兼容旧驿站未提供答复')
fixture.journey.outgoingResult = null
assert.equal((await readCultivation()).journey.outgoingResult, null)
const answeredInvite = { ticket: 'trip-1', toName: '阿云', region: 1, route: 'cart' }
for (const status of ['accepted', 'declined']) {
  fixture.journey.outgoingResult = { ...answeredInvite, status }
  assert.deepEqual((await readCultivation()).journey.outgoingResult, { ...answeredInvite, status })
}
for (const invalid of [{ ...answeredInvite }, { ...answeredInvite, status: 'expired' },
  { ...answeredInvite, status: 'accepted', ticket: null }]) {
  fixture.journey.outgoingResult = invalid
  await assert.rejects(readCultivation, e => e.code === 'invalid_response')
}
delete fixture.journey.outgoingResult
const oldTrip = { region: 0, route: 'cart', story: '青竹谷旧游', pet: 'paixiaoyu', mount: 'paper-plane' }
const reunion = { ...oldTrip, region: 1, story: '云栖山会合', completedAt: 1800000000000,
  travelers: { hostName: '阿青', guestName: '阿云' }, vehicle: { id: 'creek', name: '摸摸獭·溪岸皮卡' } }
const petTrip = { ...oldTrip, region: 2, route: 'pet', mount: '', pet: 'yubingmiao', petName: '杏子' }
fixture.journey.pages = [oldTrip, reunion, petTrip]
const [legacy, joined, withPet] = (await readCultivation()).journey.pages
assert.equal(legacy.pet, 'paixiaoyu')
for (const key of ['completedAt', 'travelers', 'vehicle', 'petName']) assert.equal(legacy[key], undefined)
assert.deepEqual(joined.travelers, reunion.travelers)
assert.deepEqual(joined.vehicle, reunion.vehicle)
assert.equal(joined.completedAt, reunion.completedAt)
assert.equal(joined.petName, undefined, '随车灵宠沿用停车记录里的物种')
assert.equal(withPet.petName, '杏子')
assert.equal(withPet.travelers, undefined)
for (const invalid of [{ completedAt: -1 }, { travelers: { hostName: '阿青' } }, { travelers: null },
  { vehicle: { id: 'creek' } }, { petName: 42 }]) {
  fixture.journey.pages = [{ ...reunion, ...invalid }]
  await assert.rejects(readCultivation, e => e.code === 'invalid_response')
}
fixture.journey.pages = []
const oldWorld = (await readCultivation()).world
assert.equal(legacyCatalog.petSpecialties, undefined, '旧目录未开放灵宠特长')
assert.equal(oldWorld.bossReports, undefined, '旧存档仍可读取，不伪造首领战报')
assert.equal(oldWorld.groveJournal, undefined, '旧版未返回奇遇时继续使用普通探索')
const pet = { id: 'pet-9', name: '小团', species: 'yubingmiao' }
const firstPage = { path: 'scent', title: '竹林深处', story: '足印通向清泉。', at: 1000, companion: { ...pet } }
fixture.world.companion = null
await assert.rejects(readCultivation, e => e.code === 'invalid_response')
fixture.world.groveJournal = [firstPage]
assert.deepEqual((await readCultivation()).world.groveJournal[0].companion, pet, '换宠后旧手记保留同伴')
fixture.world.companion = { ...pet, id: 'new-pet', name: '阿禾' }
assert.equal((await readCultivation()).world.companion.name, '阿禾')
const ordinaryGrowth = { petId: pet.id, petName: pet.name, experience: 1, skillExperience: 0, archived: false }
const encounterGrowth = { ...ordinaryGrowth, skillId: 'knowledge', skillExperience: 1 }
const bossGrowth = { ...ordinaryGrowth, experience: 3, archived: true, skillId: 'vitality', neededHomeExperience: 4 }
const entry = { at: 1000, region: 0, kind: 'battle', message: '青竹谷遇怪', rewarded: true }
fixture.expedition = { region: 0, path: 'footprints', companion: null, feed: false, startedAt: 1, elapsedMs: 1,
  battles: 2, encounters: 1, recent: [{ ...entry, homeGrowth: ordinaryGrowth }, { ...entry, kind: 'encounter', homeGrowth: encounterGrowth },
    { ...entry, at: 1001, rewarded: false }, { ...entry, at: 1002 }] }
fixture.world.bossReports = [{ at: 1003, region: 0, generation: 1, outcome: 'victory', rewarded: true, homeGrowth: bossGrowth }]
const lootRow = { event: '竹影狼', realm: 0, herb: 0, beast: 4, legacyMain: 0, food: 0, catalysts: [1, 0, 0, 0], stones: 100, at: 1000 }
fixture.world.recent = [lootRow, { ...lootRow, homeGrowth: ordinaryGrowth }]
const settled = await readCultivation()
assert.equal(settled.expedition.suppliesOnlyWhenRewarded, undefined)
for (const enabled of [true, false]) {
  fixture.expedition.suppliesOnlyWhenRewarded = enabled
  assert.equal((await readCultivation()).expedition.suppliesOnlyWhenRewarded, enabled)
}
fixture.expedition.suppliesOnlyWhenRewarded = 'false'
await assert.rejects(readCultivation, e => e.code === 'invalid_response')
delete fixture.expedition.suppliesOnlyWhenRewarded
assert.equal(settled.expedition.recent[0].homeGrowth.experience, 1)
assert.equal(settled.expedition.recent[0].homeGrowth.skillId, undefined, '普通遇怪不造技能经验')
assert.equal(settled.expedition.recent[1].homeGrowth.skillExperience, 1, '奇遇不依赖战斗贡献字段')
assert.equal(settled.expedition.recent[2].homeGrowth, undefined)
assert.equal(settled.expedition.recent[3].homeGrowth, undefined, '此前已获奖励的旧记录也不补造经验')
assert.deepEqual(settled.world.bossReports[0].homeGrowth, bossGrowth)
assert.equal(settled.world.bossReports[0].remainingHp, undefined)
const completedBoss = { region: 0, generation: 2, at: 1004, outcome: 'exhausted', rewarded: false,
  remainingHp: 0, maxHp: 1000, monsterRemainingHp: 192, monsterMaxHp: 480 }
fixture.world.bossReports.push(completedBoss)
const [, battle] = (await readCultivation()).world.bossReports
assert.deepEqual([battle.remainingHp, battle.maxHp, battle.monsterRemainingHp, battle.monsterMaxHp], [0, 1000, 192, 480])
assert.equal(settled.world.recent[0].homeGrowth, undefined)
assert.deepEqual(settled.world.recent[1].homeGrowth, settled.expedition.recent[0].homeGrowth)
assert.notEqual(settled.world.bossReports[0].homeGrowth.petId, settled.world.companion.id)
assert.deepEqual((await readCultivation()).expedition.recent, settled.expedition.recent, '重读以服务端原记录替换')
for (const bad of [{ experience: -1 }, { skillExperience: 0.5 }, { archived: undefined },
  { skillId: undefined, skillExperience: 1 }, { neededHomeExperience: 0 }, { skillExperience: 1, neededHomeExperience: 1 }]) {
  fixture.world.bossReports[0].homeGrowth = { ...bossGrowth, ...bad }
  await assert.rejects(readCultivation, e => e.code === 'invalid_response')
}
delete fixture.expedition
delete fixture.world.bossReports
fixture.world.recent = []
assert.equal((await readCultivation()).world.encounterJournal, undefined)
const grovePage = { ...firstPage, region: 0 }
const seaPage = { ...firstPage, region: 6, title: '星罗海的回声' }
fixture.world.encounterJournal = [grovePage, seaPage]
assert.deepEqual((await readCultivation()).world.encounterJournal, [grovePage, seaPage], '同一路线在两张地图分别收藏')
const soloPage = { ...firstPage, path: 'footprints', companion: null }
fixture.world.encounterJournal = [{ ...soloPage, region: 0 }, { ...soloPage, region: 1 }]
assert.deepEqual((await readCultivation()).world.encounterJournal, [...fixture.world.encounterJournal, grovePage],
  '同毫秒的三条路线独立收录，同时补回仅在旧字段返回的青竹谷携宠手记')
fixture.world.encounterJournal = [{ ...grovePage, title: '统一手记原题' }]
assert.deepEqual((await readCultivation()).world.encounterJournal, fixture.world.encounterJournal, '相同地区和路线只保留统一手记的一份')
for (const badPages of [[grovePage, grovePage], [{ ...seaPage, region: 9 }], [firstPage], [{ ...seaPage, companion: null }]]) {
  fixture.world.encounterJournal = badPages
  await assert.rejects(readCultivation, e => e.code === 'invalid_response')
}
delete fixture.world.encounterJournal
delete fixture.world.groveJournal
delete fixture.world.companion

const { readCultivationPetSpar } = await import(api)
const soloStats = { hits: 5, counters: 4, remainingHp: 320000, monsterRemainingHp: 0,
  won: true, totalDamage: 120, damageTaken: 180000 }
const petResult = { species: 'yubingmiao', name: '鱼饼喵', opening: 7, pursuit: 0, armorBreak: 0,
  wave: 0, blocked: 0, convertedBeast: 0, convertedHerb: 0, usedTide: false }
const sparRows = ['solo', 'momota', 'hexiaotun', 'yubingmiao', 'paixiaoyu'].map(species => ({
  ...soloStats, species, ...(species === 'yubingmiao' ? { petReport: petResult } : {}),
}))
const wounded = { region: 0, scenario: 'wounded', target: 'elite', monsterName: '碧鬃狼王',
  monsterHp: 120, monsterMaxHp: 480, reports: sparRows }
let sparData = wounded
globalThis.cultivationTest.request = (path, init) => {
  assert.equal(path, '/api/v3/me/cultivation/spar?region=0&scenario=wounded')
  assert.equal(init.method, undefined, '使用只读试打接口')
  return { code: 0, data: sparData }
}
const compare = () => readCultivationPetSpar(0, 'wounded', new AbortController().signal)
assert.deepEqual((await compare()).reports[3].petReport, petResult)
for (const change of [{ scenario: 'full' }, { region: 1 }, { target: 'normal' }, { reports: sparRows.slice(1) },
  { reports: [...sparRows.slice(0, 4), sparRows[2]] },
  { reports: sparRows.map(r => r.species === 'momota' ? { ...r, petReport: petResult } : r) }]) {
  sparData = { ...wounded, ...change }
  await assert.rejects(compare, e => e.code === 'invalid_response', '不能展示其他地图、场景或物种的对练结果')
}
const growth = { level: 30, combatSkill: 'vitality', combatExperience: 50, fieldSkill: 'knowledge', fieldExperience: 50,
  combatBonus: 4, fieldBonus: 2, encounterOdds: { herbs: 52, ore: 28, healer: 20 }, nextTraining: '已达到当前历练养成上限。' }
const homePet = { ...pet, growth }
const basePetReport = { ...petResult, name: pet.name, opening: 6 }
const trainedPetReport = { ...basePetReport, opening: 7, growthDamage: 1, growthBlocked: 0 }
const mine = { ...wounded, comparison: 'mine', companion: homePet,
  base: { ...soloStats, petReport: basePetReport }, trained: { ...soloStats, petReport: trainedPetReport } }
delete mine.reports
let ownData = mine
globalThis.cultivationTest.request = (path, init) => {
  assert.equal(path, '/api/v3/me/cultivation/spar?region=0&scenario=wounded&comparison=mine')
  assert.equal(init.method, undefined)
  return { code: 0, data: ownData }
}
const { readCultivationMyPetSpar } = await import(api)
const myTrial = () => readCultivationMyPetSpar(0, 'wounded', new AbortController().signal)
const myReport = await myTrial()
assert.deepEqual(myReport.companion, homePet)
assert.deepEqual(myReport.trained.petReport, trainedPetReport)
assert.equal(myReport.base.petReport.growthDamage, undefined, '不把旧战报的养成贡献当成零')
for (const change of [{ comparison: undefined }, { scenario: 'full' }, { region: 1 }, { target: 'normal' },
  { companion: null }, { base: undefined }, { companion: { ...homePet, species: 'momota' } },
  { trained: { ...soloStats, petReport: { ...trainedPetReport, growthDamage: 8 } } },
  { trained: { ...soloStats, petReport: { ...trainedPetReport, growthBlocked: undefined } } }]) {
  ownData = { ...mine, ...change }
  await assert.rejects(myTrial, e => e.code === 'invalid_response')
}
ownData = { ...mine, companion: null, base: undefined, trained: undefined }
assert.equal((await myTrial()).companion, null, '没有家园宠物时不生成模拟养成战报')
globalThis.cultivationTest.request = requestState
fixture.world.companion = homePet
fixture.world.groveJournal = []
assert.deepEqual((await readCultivation()).world.companion.growth, growth)
fixture.world.companion = { ...homePet, growth: { ...growth, combatHomeExperience: 47, fieldHomeExperience: 46 } }
assert.equal((await readCultivation()).world.companion.growth.fieldHomeExperience, 46)
fixture.world.companion.growth.combatHomeExperience = growth.combatExperience + 1
await assert.rejects(readCultivation, e => e.code === 'invalid_response')
delete fixture.world.companion
delete fixture.world.groveJournal

const batch = { action: 'refine', realm: 0, pill: 'spirit', grade: 1 }
const product = { realm: 0, pill: 'spirit', grade: 3, quantity: 1 }
const refineReceipt = { action: 'refine', ...product, cost: { catalystGrade: 1 }, message: '炼成炼气阶·极品聚灵丹' }
const furnaceKeys = []
const furnaceOrders = []
let furnaceReply = () => refineReceipt
globalThis.cultivationTest.request = async (path, init) => {
  if (path !== '/api/v3/me/cultivation/refine') return requestState(path, init)
  furnaceKeys.push(init.headers['Idempotency-Key'])
  furnaceOrders.push(JSON.parse(init.body))
  return { code: 0, data: await furnaceReply() }
}
const late = Promise.withResolvers()
furnaceReply = () => late.promise
const regionalBatch = { ...batch, recipe: 'regional' }
const started = game.submit(regionalBatch)
assert.equal(game.refining, true)
await game.submit(batch)
assert.equal(furnaceKeys.length, 1)
late.reject(new ApiError('回执丢失', 0, 'offline'))
await started
assert.equal(game.refining, false)
assert.equal(game.refined, null)
assert.ok(game.pending)
furnaceReply = () => refineReceipt
failRead = true
await game.retry()
assert.deepEqual(furnaceKeys, Array(2).fill(furnaceKeys[0]))
assert.deepEqual(furnaceOrders, Array(2).fill({ realm: 0, pill: 'spirit', grade: 1, recipe: 'regional' }), '重试同一张地方方，不能以原方重发')
assert.deepEqual(game.refined, product, '展示成品的品质，输入的精制药引是另一种物品')
assert.equal(game.pending, null, '开炉已经确认，库存读取失败不重复扣料')
failRead = false
await game.load()
assert.deepEqual(game.state.inventory, [], '历史回执不写进当前库存')
assert.deepEqual(game.refined, product)

furnaceReply = () => ({ action: 'refine', message: '炼丹完成' })
await game.submit(batch)
assert.equal(game.message, '炼丹完成')
assert.equal(game.refined, null, '旧端只有文字时不借用上一炉的品质')
assert.equal(game.pending, null)
const { writeCultivation, writeCultivationReceipt } = await import(api)
assert.equal(await writeCultivation(batch, 'text'), '炼丹完成')
furnaceReply = () => ({ message: '完成' })
await assert.rejects(() => writeCultivationReceipt(batch, 'no-action'), e => e.code === 'invalid_response')
for (const bad of [{ pill: 'guard' }, { grade: undefined }, { grade: '3' }, { grade: 4 },
  { realm: 1 }, { quantity: 0 }, { quantity: 1.5 }, { action: 'synthesize' }]) {
  furnaceReply = () => ({ ...refineReceipt, ...bad })
  await assert.rejects(() => writeCultivationReceipt(batch, 'bad'), e => e.code === 'invalid_response')
}
furnaceReply = () => ({ ...refineReceipt, grade: null })
await game.submit(batch)
assert.ok(game.pending, '损坏的成品回执保留原键供核对')
assert.equal(game.refined, null)
furnaceReply = () => refineReceipt
await game.retry()
assert.equal(furnaceKeys.at(-1), furnaceKeys.at(-2))
assert.deepEqual(game.refined, product)
globalThis.cultivationTest.request = requestState

const exchange = { action: 'gear-buy', item: 'tide-sword', revision: 1, price: 512 }
const exchangeReceipt = { action: 'gear-buy', item: 'tide-sword', revision: 1, paidPoints: 512, message: '已兑换潮生剑' }
let paymentReceipt = exchangeReceipt
globalThis.cultivationTest.request = () => ({ code: 0, data: paymentReceipt })
assert.equal((await writeCultivationReceipt(exchange, 'confirmed')).message, exchangeReceipt.message)
for (const mismatch of [{ item: 'rain-robe' }, { revision: 2 }, { paidPoints: 128 }, { paidPoints: undefined }]) {
  paymentReceipt = { ...exchangeReceipt, ...mismatch }
  await assert.rejects(() => writeCultivationReceipt(exchange, 'confirmed'), e => e.code === 'invalid_response',
    '不能用另一件商品或另一份报价的回执确认扣分')
}
paymentReceipt = { action: 'artifact-draw', artifact: 'mirror', won: false, weeklyUsed: 0, paidPoints: 256, message: '未抽中' }
await assert.rejects(() => writeCultivationReceipt({ action: 'artifact-draw', artifact: 'mirror', price: 256 }, 'draw'),
  e => e.code === 'invalid_response', '已扣分的抽奖至少占用一次周抽数')
globalThis.cultivationTest.request = requestState

for (const [chosen, nextChoice] of [
  [{ action: 'gear-reforge', realm: 1, item: 'f-1' }, { action: 'gear-reforge', realm: 1, item: 'bamboo-sword' }],
  [{ action: 'gear-engrave', item: 'f-1', mark: 'edge' }, { action: 'gear-engrave', item: 'bamboo-sword', mark: 'edge' }],
  [{ action: 'use', realm: 0, pill: 'qi', grade: 3 }, { action: 'use', realm: 0, pill: 'qi', grade: 0 }],
  [{ action: 'breakthrough', realm: fixture.realm, guard: 'violet', grade: 3 }, { action: 'breakthrough', realm: fixture.realm }],
  [{ action: 'trip-frame', page: '1/cart' }, { action: 'trip-frame', page: '0/foot' }],
  [{ action: 'artifact-convert', realm: 1, pill: 'qi', grade: 2 }, { action: 'artifact-convert', realm: 1, pill: 'qi', grade: 3 }],
  [{ action: 'artifact-designate', region: 0, event: 'ore' }, { action: 'artifact-designate', region: 0, event: 'healer' }],
  [{ action: 'garden-harvest' }, { action: 'garden-harvest' }],
]) {
  const attempts = []
  const { action, ...expectedBody } = chosen
  globalThis.cultivationTest.request = async (path, init) => {
    if (path !== '/api/v3/me/cultivation/' + action) return requestState(path, init)
    attempts.push({ key: init.headers['Idempotency-Key'], input: JSON.parse(init.body) })
    if (attempts.length === 1) throw new ApiError('回执未到达', 0, 'offline')
    const result = action === 'artifact-convert' ? { realm: 1, pill: 'qi', grade: 4, quantity: 1, spentGrade: 2 } : {}
    return { code: 0, data: { action, ...result, message: '已结算' } }
  }
  await game.submit(chosen)
  await game.submit(nextChoice)
  assert.equal(attempts.length, 1, '结果未知时不发起新操作')
  assert.deepEqual(game.pending.input, chosen)
  assert.equal(game.converted, null, '未拿到有效回执前不显示成丹')
  await game.retry()
  assert.ok(attempts[0].key)
  assert.deepEqual(attempts, Array(2).fill({ key: attempts[0].key, input: expectedBody }))
  assert.equal(game.pending, null)
  if (action === 'artifact-convert') {
    assert.deepEqual(game.converted, { realm: 1, pill: 'qi', grade: 4, quantity: 1 })
    assert.deepEqual(game.state.inventory, [], '成丹动画回执不代替行囊重读')
  }
}
globalThis.cultivationTest.request = requestState

delayWrite = Promise.withResolvers()
const old = game.submit({ action: 'hunt', active: true })
auth.account = { oId: 'second' }
assert.equal(game.pending, null)
assert.equal(game.refined, null, '换号清除上个玩家的成品')
assert.equal(game.state, null)
delayWrite.resolve()
await old
assert.equal(game.message, '')
assert.equal(game.state, null, '旧账号的迟到写回执不能恢复私有状态')
globalThis.cultivationTest.request = async () => ({ code: 0, data: { ...fixture, xp: 'unknown' } })
await assert.rejects((await import(api)).readCultivation, e => e.code === 'invalid_response')

// 备料只保存本账号的选方，不是离线命令。覆盖关页、换号、配方下架以及别窗换方。
{
  const records = new Map()
  const browser = new EventTarget()
  let blocked = false
  browser.localStorage = {
    getItem(key) { if (blocked) throw Error('禁用存储'); return records.get(key) ?? null },
    setItem(key, value) { if (blocked) throw Error('禁用存储'); records.set(key, value) },
    removeItem(key) { if (blocked) throw Error('禁用存储'); records.delete(key) },
  }
  globalThis.window = browser
  const key = 'fishpi.cultivation.kiln.v1.first'
  const plan = { realm: 0, pill: 'spirit', grade: 1, recipe: 'regional' }
  const base = { realm: 0, pill: 'spirit', grade: 1 }
  const directory = { ...catalog, realms: [{ id: 0 }], catalysts: ['普通', '精制'],
    pills: [{ id: 'spirit', variants: [{ id: 'regional' }] }] }
  let readsFail = false, writes = 0
  let furnace
  globalThis.cultivationTest.request = async (_path, init) => {
    if (init.method === 'POST') { writes++; if (furnace) await furnace.promise; return { code: 0, data: refineReceipt } }
    if (readsFail) throw new ApiError('暂时读不到存档', 503)
    return { code: 0, data: fixture }
  }
  function newWindow(actor) {
    setActivePinia(createPinia())
    useAuthStore().account = { oId: actor }
    const instance = useGame()
    instance.catalog = directory
    return instance
  }
  const { useCultivationStore: useGame } = await import(store)
  const first = newWindow('first')
  await first.load()
  first.setKilnPlan(plan)
  assert.deepEqual(JSON.parse(records.get(key)), plan)
  first.$dispose()
  const other = newWindow('second')
  await other.load()
  assert.equal(other.kilnPlan, undefined)
  other.$dispose()
  const resumed = newWindow('first')
  readsFail = true
  await resumed.load()
  assert.ok(records.has(key), '读取失败不能删除仍待确认的配方')
  readsFail = false
  await resumed.load()
  assert.deepEqual(resumed.kilnPlan, plan)
  assert.equal(writes, 0, '恢复备料不能自动开炉')
  furnace = Promise.withResolvers()
  const refiningOriginal = resumed.submit({ action: 'refine', ...plan })
  records.set(key, JSON.stringify(base)) // 正等回执时，另一个窗口改为原方。
  furnace.resolve()
  await refiningOriginal
  assert.deepEqual(resumed.kilnPlan, base, '较旧的开炉回执不能清掉新备料单')
  readsFail = true
  await resumed.submit({ action: 'refine', ...base })
  assert.equal(records.has(key), false, '本炉已成交，即使库存暂时读不到也须收起')
  readsFail = false
  for (const stale of ['{', { ...plan, realm: 1 }, { ...plan, grade: 8 }, { ...plan, recipe: 'removed' }]) {
    records.set(key, typeof stale === 'string' ? stale : JSON.stringify(stale))
    await resumed.load()
    assert.equal(resumed.kilnPlan, undefined)
    assert.equal(records.has(key), false)
  }
  blocked = true
  resumed.setKilnPlan(plan)
  await resumed.load()
  assert.deepEqual(resumed.kilnPlan, plan, '存储被禁时，本页仍可返回所选配方')
  resumed.setKilnPlan()
  assert.equal(resumed.kilnPlan, undefined)
  resumed.$dispose()
  delete globalThis.window
}
{
  const { readCultivationPortraitVariant, saveCultivationPortraitVariant } = await import(api)
  const signal = new AbortController().signal
  let stored = 'male'
  globalThis.cultivationTest.request = (path, init) => {
    assert.equal(path, '/api/v3/me/cultivation/portrait-style')
    if (init.method === 'PUT') {
      assert.equal(init.headers['Idempotency-Key'], 'portrait-test')
      assert.deepEqual(JSON.parse(init.body), { variant: 'female' })
      stored = 'female'
    }
    return { code: 0, data: { variant: stored } }
  }
  assert.equal(await readCultivationPortraitVariant(signal), 'male')
  await saveCultivationPortraitVariant('female', 'portrait-test')
  assert.equal(await readCultivationPortraitVariant(signal), 'female')
  stored = 'other'
  await assert.rejects(readCultivationPortraitVariant(signal), /数据格式异常/)
}
console.log('PASS 修仙写回执丢失、幂等恢复、后置读取失败、换号隔离、立绘款式和响应解码')
