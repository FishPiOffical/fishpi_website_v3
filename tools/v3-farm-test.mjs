import assert from 'node:assert/strict'
import { reactive, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const auth = globalThis.farmAuth = reactive({ account: { oId: '1' }, accessToken: 'one', revision: 1 })
const http = moduleUrl(`
  export const getAuthContextVersion = () => globalThis.farmAuth.revision
  export class ApiError extends Error {
    constructor(message, status, code){ super(message); this.status = status; this.code = code }
  }
  export const request = (...args) => globalThis.farmTransport(...args)
`)
const { ApiError } = await import(http)
const common = await moduleFrom('src/api/town-game.ts', { './http': http })
const api = await moduleFrom('src/api/v3-farm.ts', { './town-game': common })
const { cropIds, decodeFarm, getFarmFriends } = await import(api)
const storeBase = await moduleFrom('src/stores/townGame.ts', {
  '@/api/http': http, '@/api/town-game': common,
  '@/api/v3-profile': moduleUrl('export const profileOperationKey = () => crypto.randomUUID()'),
  './auth': moduleUrl('export const useAuthStore = () => globalThis.farmAuth'),
  '@/composables/useDialog': moduleUrl('export const fpConfirm = ({signal}) => globalThis.ask(signal)'),
})
const { useFarmStore } = await import(await moduleFrom('src/stores/farm.ts', {
  './townGame': storeBase, '@/api/v3-farm': api,
}))
const { tasks, stage } = await import(await moduleFrom('src/components/farm/farm.ts'))
setActivePinia(createPinia())
const store = useFarmStore()
const now = Date.now()
const farm = {
  serverNow: now, nextDay: now + 3600000, revision: 2, balance: 5, level: 1, xp: 0, startXp: 0, nextXp: 32,
  sales: 0, salesLimit: 360, waterPercent: 10, boostPercent: 20, fertilizer: 6, helpCount: 0,
  henReady: false, visitable: false, relief: false, season: '春', weather: 'rain', tomorrow: 'sun',
  beds: [{ crop: 'scallion', plantedAt: now, readyAt: now + 600000, xp: 5, watered: false, weeded: false, fertilized: false },
    null, null, null, null, null],
  crops: cropIds.map(id => ({ id, name: id, minutes: 10, buy: 1, sell: 2, xp: 5, inSeason: true, plots: 6, seeds: 6, stock: 0 })),
  tiers: [6,9,12,16,20,24].map(plots => ({ plots, level: 1, capacity: 96, price: 60, benefit: '水井' })),
}
const decoded = decodeFarm(farm)
for (const invalid of [{ balance: null }, { revision: -1 }, { beds: [] }, { crops: farm.crops.slice(1) },
  { beds: [{ ...farm.beds[0], readyAt: now-1 }, null, null, null, null, null] }, { sales: 400 }, { visitable: 0 },
  { crops: [farm.crops[1], ...farm.crops.slice(1)] }, { weather: 'wrong' }, { nextDay: 0 }]) {
  assert.throws(() => decodeFarm({ ...farm, ...invalid }), ApiError)
}
assert.equal(stage(decoded.beds[0], now), 'seed')
assert.equal(stage(decoded.beds[0], now + 200000), 'sprout')
assert.equal(stage(decoded.beds[0], now + 500000), 'growing')
assert.equal(stage(decoded.beds[0], now + 600000), 'ripe')
assert.equal(tasks(decoded, now + 600000).harvest, 1)
assert.equal(tasks(decoded, now + 600000).water, 0)
const answer = data => ({ code: 0, data })
const writes = []
let read = () => answer(farm)
let write = () => { throw new ApiError('模拟断线', 0) }
globalThis.farmTransport = (path, init) => {
  assert.equal(init.cache, 'no-store')
  if (init.method !== 'POST') return read()
  const { body, headers } = init
  writes.push({ path, body, key: headers['Idempotency-Key'] })
  return write()
}
await assert.rejects(() => getFarmFriends(-1))
await store.enter()
assert.equal(store.state.balance, 5)
await store.submit('sow', { plot: 2, crop: 'scallion' })
assert.equal(store.pending.action, 'sow')
auth.accessToken = 'rotated'
store.leave()
await store.enter()
await store.submit('open')
assert.equal(writes.length, 1)
write = () => { throw new ApiError('未确认', 409) }
await store.recover()
assert.ok(store.pending)
write = () => answer({ action: 'sow', message: '已种下' })
read = () => { throw new Error('读取失败') }
await store.recover()
assert.deepEqual(writes[0], writes[1])
assert.deepEqual(writes[1], writes[2])
assert.equal(JSON.parse(writes[0].body).revision, 2)
assert.equal(store.pending, null)
assert.equal(store.stale, true)
assert.equal(store.notice, '已种下')
read = () => answer({ ...farm, revision: 3 })
await store.reload()
assert.equal(writes.length, 3)
assert.equal(store.state.revision, 3)
globalThis.ask = signal => new Promise(resolve => signal.addEventListener('abort', () => resolve(false)))
const confirm = store.submit('sell', { crop: 'rice', price: 25, count: 1 }, { title: '卖出', message: '确认' })
assert.equal(store.confirming, true)
store.leave()
await confirm
assert.equal(writes.length, 3)
await store.enter()
let finish
write = () => new Promise(resolve => { finish = resolve })
const late = store.submit('open')
const oldRead = Promise.withResolvers()
read = () => oldRead.promise
auth.account = { oId: '2' }
assert.equal(store.state, null)
assert.equal(store.pending, null)
finish(answer({ action: 'open', message: '旧账号' }))
await late
assert.equal(store.notice, '')
auth.revision++
auth.accessToken = null
oldRead.resolve(answer(farm))
await nextTick()
assert.equal(store.state, null)
assert.equal(store.blocked, true)
console.log('农场目录、成长、断线核单、切页和换号验证通过')
