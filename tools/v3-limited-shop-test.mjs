import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { createPinia, defineStore, setActivePinia } from 'pinia'
import { computed, ref } from 'vue'

const moduleURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
async function compile(path, links = {}) {
  const source = await fs.readFile(path, 'utf8')
  let code = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  } }).outputText.replaceAll('import.meta.env.SSR', 'false')
  for (const [spec, target] of Object.entries({ vue: import.meta.resolve('vue'), pinia: import.meta.resolve('pinia'), ...links })) {
    code = code.replaceAll("from '" + spec + "'", "from '" + target + "'")
  }
  return moduleURL(code)
}

const pinia = createPinia()
setActivePinia(pinia)
const fixture = globalThis.limitedShopFixture = {
  context: 0,
  key: 0,
  requests: [],
  responses: [],
  authStore: defineStore('auth', () => {
    const account = ref({ oId: '11' }), accessToken = ref('login')
    const isLoggedIn = computed(() => !!account.value && !!accessToken.value)
    return { account, accessToken, isLoggedIn, reloadAccount: async () => {
      if (fixture.reloadFails) throw Error('账户暂不可用')
    } }
  }),
}
const http = moduleURL(`
const fixture = globalThis.limitedShopFixture
export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code }
}
export function getAuthContextVersion() { return fixture.context }
export async function request(path, init) {
  fixture.requests.push({ path, ...init })
  const next = fixture.responses.shift()
  if (next === undefined) throw Error('Unexpected request ' + path)
  if (next instanceof Error) throw next
  return { code: 0, data: await next }
}`)
const { ApiError } = await import(http)
const api = await compile('src/api/v3-limited-shop.ts', { './http': http })
const { readLimitedShop, decodeLighthouse, executeLimitedShop } = await import(api)
const store = await compile('src/stores/limitedShop.ts', {
  '@/api/http': http,
  '@/api/v3-limited-shop': api,
  '@/api/v3-profile': moduleURL("export function profileOperationKey() { return 'test-' + (++globalThis.limitedShopFixture.key) }"),
  './auth': moduleURL('export const useAuthStore = globalThis.limitedShopFixture.authStore'),
})
const { pendingWriteReason } = await import(await compile('src/updates/pendingWrites.ts'))
const { useLimitedShopStore } = await import(store)
const auth = fixture.authStore(), shop = useLimitedShopStore()
const serverNow = 1780000000000, end = serverNow + 7 * 86400000
const base = {
  list: [['night-voyage', '夜航', 10000, 90], ['aquarium', '海底藏馆', 20000, 90],
    ['moonrise', '月下鲸跃', 50000, 0], ['lighthouse', '灯塔互助专场', 100000, 7]]
    .map(([productId, name, price, days]) => ({ productId, name, price, days, expiresAt: 0, revision: 1, owned: false, equipped: false })),
  serverNow, balance: 100000, lighthouse: null,
}
const inventory = (overrides = {}, products = {}) => ({
  ...base, ...overrides, list: base.list.map(p => ({ ...p, ...products[p.productId] })),
})
const queue = (...responses) => fixture.responses.push(...responses)
const tick = async () => { await new Promise(resolve => setImmediate(resolve)) }
const writes = () => fixture.requests.filter(r => r.method)
const show = async (id, state = inventory()) => { queue(state); shop.show(id); await tick(); assert.equal(shop.error, '') }
const anonymous = { userId: '', userName: '', userNickname: '', expiresAt: end }
const moonrise = { id: '901', productId: 'moonrise', paidPoints: 50000, expiresAt: 0 }
assert.equal(fixture.requests.length, 0)
assert.equal(decodeLighthouse(null), null)
assert.deepEqual(decodeLighthouse({ ...anonymous, extra: 'private' }), anonymous)
assert.throws(() => decodeLighthouse({ ...anonymous, userNickname: 'partial' }))
queue({ ...base, secret: true })
assert.deepEqual(await readLimitedShop(new AbortController().signal), base)
assert.equal(fixture.requests[0].path, '/api/v3/me/limited-shop')
assert.equal(fixture.requests[0].cache, 'no-store')
for (const bad of [
  inventory({ balance: '900' }), inventory({ serverNow: null }),
  inventory({}, { moonrise: { productId: 'aquarium' } }), inventory({}, { aquarium: { revision: 0 } }),
  inventory({}, { lighthouse: { price: -1 } }), inventory({}, { moonrise: { days: 7 } }),
  inventory({}, { aquarium: { owned: true } }), inventory({ lighthouse: { ...anonymous, expiresAt: serverNow } }),
  inventory({}, { 'night-voyage': { equipped: true } }), { ...base, list: base.list.slice(0, 3) },
  { ...base, list: [...base.list.slice(0, 3), base.list[0]] },
]) {
  queue(bad)
  await assert.rejects(readLimitedShop(new AbortController().signal), e => e.code === 'invalid_response')
}
console.log('PASS limited 1 owner-only catalog, anonymous seat, complete projection and invalid data rejection')

await show('lighthouse', inventory({ lighthouse: anonymous }))
shop.ask()
await shop.wear()
assert.equal(shop.confirming, null)
assert.equal(writes().length, 0)
await show('night-voyage', inventory({ balance: 9999 }))
shop.ask()
assert.equal(shop.confirming, null)
await show('moonrise')
shop.ask()
assert.ok(pendingWriteReason(pinia))
assert.ok(Object.isFrozen(shop.confirming))
auth.accessToken = 'rotation'
assert.equal(shop.confirming.price, 50000)
queue(new ApiError('network', 0))
const first = shop.confirm()
await Promise.all([shop.confirm(), shop.retry(), shop.wear(), first])
assert.equal(writes().length, 1)
assert.equal(writes()[0].path, '/api/v3/me/limited-purchases')
assert.equal(writes()[0].method, 'POST')
assert.deepEqual(JSON.parse(writes()[0].body), { productId: 'moonrise', revision: 1 })
const command = shop.pending
assert.ok(Object.isFrozen(command))
assert.match(pendingWriteReason(pinia), /核对/)
assert.equal(writes()[0].headers['Idempotency-Key'], command.key)
shop.close()
shop.show('aquarium')
assert.equal(shop.selected, 'moonrise')
queue(new ApiError('owned', 409, 'already_owned'))
await shop.retry()
assert.deepEqual(shop.pending, command)
assert.equal(shop.completed, null)
fixture.reloadFails = true
queue(moonrise, new ApiError('stale catalog', 503))
await shop.retry()
assert.equal(shop.pending, null)
assert.equal(shop.completed.kind, 'buy')
assert.equal(shop.inventory, null)
assert.equal(shop.error, 'stale catalog')
assert.match(shop.notice, /余额刷新失败/)
assert.equal(pendingWriteReason(pinia), null)
assert.equal(writes().length, 3)
assert.ok(writes().every(r => r.body === writes()[0].body && r.headers['Idempotency-Key'] === command.key))
const owned = inventory({ balance: 50000 }, { moonrise: { owned: true, equipped: true } })
queue(owned)
await shop.load()
shop.ask()
await shop.confirm()
assert.equal(writes().length, 3)
assert.equal(shop.canBuy(shop.product), false)
console.log('PASS limited 2 no purchase without funds or during occupied slot, one key across re-entry, 409 on recovery, no re-charge after read failures')

queue({ productId: 'moonrise', equipped: true })
await shop.wear()
assert.ok(shop.pending)
const wear = writes().at(-1)
assert.equal(wear.method, 'PUT')
assert.equal(wear.path, '/api/v3/me/limited-equipment')
assert.deepEqual(JSON.parse(wear.body), { productId: 'moonrise', equipped: false })
queue({ productId: 'moonrise', equipped: false }, inventory({}, { moonrise: { owned: true, equipped: false } }))
await shop.retry()
assert.equal(writes().at(-1).headers['Idempotency-Key'], wear.headers['Idempotency-Key'])
assert.equal(shop.product.equipped, false)
assert.deepEqual(shop.completed, { kind: 'wear', productId: 'moonrise', version: 2 })
await show('aquarium', inventory({}, { aquarium: { expiresAt: end, owned: true } }))
shop.ask()
queue(new ApiError('changed', 409, 'quote_changed'), inventory({}, { aquarium: { revision: 2 } }))
await shop.confirm()
assert.equal(shop.pending, null)
assert.match(shop.writeError, /报价已更新/)
assert.equal(shop.product.revision, 2)
console.log('PASS limited 3 hidden/visible receipt validation and quote refresh on definitive initial rejection')

fixture.reloadFails = false
let finishRead
queue(new Promise(resolve => { finishRead = resolve }))
const loading = shop.load()
fixture.context++
auth.account = { oId: '22' }
assert.equal(shop.open, false)
finishRead(base)
await loading
assert.equal(shop.inventory, null)
await show('lighthouse')
shop.ask()
fixture.context++
auth.accessToken = 'new-account'
const before = writes().length
await shop.confirm()
assert.equal(writes().length, before)
await show('lighthouse')
shop.ask()
let finishWrite
queue(new Promise(resolve => { finishWrite = resolve }))
const buying = shop.confirm()
auth.accessToken = null
finishWrite({ id: '911', productId: 'lighthouse', paidPoints: 100000, expiresAt: end })
await buying
assert.equal(shop.pending, null)
assert.equal(shop.completed, null)
assert.equal(shop.inventory, null)
assert.equal(shop.busy, false)
await shop.retry()
assert.equal(writes().length, before + 1)
queue({ ...moonrise, paidPoints: 10 })
await assert.rejects(executeLimitedShop(command), e => e.code === 'invalid_response')
assert.equal(fixture.responses.length, 0)
shop.$dispose()
console.log('PASS limited 4 actor/context isolation of confirmation, delayed read and delayed purchase, matching amount required')
