import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

setActivePinia(createPinia())
const auth = reactive({ account: { oId: '1' }, accessToken: 'first' })
const requests = []
globalThis.parkingPages = { auth, request(path) {
  const response = Promise.withResolvers()
  requests.push({ path, ...response })
  return response.promise
} }
const http = moduleUrl(`export class ApiError extends Error {}
export const getAuthContextVersion = () => 1
export const request = globalThis.parkingPages.request`)
const api = await moduleFrom('src/api/v3-parking.ts', { './http': http })
const store = await moduleFrom('src/stores/parking.ts', {
  '@/api/v3-parking': api, '@/api/http': http,
  './auth': moduleUrl('export const useAuthStore = () => globalThis.parkingPages.auth'),
  '@/api/v3-profile': moduleUrl('export const profileOperationKey = () => crypto.randomUUID()'),
  '@/api/v3-pets': moduleUrl('export const createGameRiskChallenge = null, verifyPetRiskChallenge = null'),
})
const game = (await import(store)).useParkingStore()

function batch(last, more = true) {
  const spaces = last ? Array.from({ length: 20 }, (_, i) => ({
    id: String(BigInt(last) - 19n + BigInt(i)), name: '邻居' + i, free: true,
  })) : []
  return { code: 0, data: { spaces, next: more && last ? last : '', catalog: [], owned: [], coins: 0,
    recent: [], serverNow: 1, driving: null, occupant: null } }
}
function take(query) {
  assert.equal(requests.length, 1)
  const request = requests.shift()
  const url = new URL(request.path, 'http://localhost')
  assert.equal(url.pathname, '/api/v3/me/parking')
  assert.deepEqual(Object.fromEntries(url.searchParams), query)
  assert.equal(game.loading, true)
  return request
}
async function check(action, query, page, result) {
  const request = take(query)
  if (result instanceof Error) request.reject(result)
  else request.resolve(result)
  await action
  assert.equal(game.loading, false)
  assert.equal(game.page, page)
  if (result instanceof Error) return assert.ok(game.readError)
  assert.equal(game.readError, '')
  assert.equal(game.state.next, result.data.next)
  assert.deepEqual(game.state.spaces, result.data.spaces)
}

const first = '9007199254740993123', second = '9007199254740993143', third = '9007199254740993163'
await check(game.load(), {}, 1, batch(first))
await game.changePage(0)
await game.changePage(3)
assert.equal(requests.length, 0)
await check(game.changePage(2), { after: first }, 2, batch(second))
auth.accessToken = 'renewed'
await check(game.load(), { after: first }, 2, batch(second))
await check(game.load(), { after: first }, 2, new TypeError('刷新断线'))
await check(game.retry(), { after: first }, 2, batch(second))

// 两次断线都不能推进页码。即使满 20 条，next 为空也是末页。
await check(game.changePage(3), { after: second }, 2, new TypeError('断线'))
await check(game.retry(), { after: second }, 2, new TypeError('再次断线'))
assert.equal(game.state.next, second)
await check(game.retry(), { after: second }, 3, batch(third, false))
await game.changePage(4)
assert.equal(requests.length, 0)
await check(game.changePage(2), { after: first }, 3, new TypeError('回退断线'))
await check(game.retry(), { after: first }, 2, batch(second))
await check(game.changePage(1), {}, 1, batch(first))

// 车位被占后，前页返回的新游标生效，空尾页仍能回退。
const changed = '9007199254740993145'
await check(game.changePage(2), { after: first }, 2, batch(changed))
await check(game.changePage(3), { after: changed }, 3, batch())
await check(game.changePage(2), { after: first }, 2, batch(changed))

const oldScope = game.changePage(3)
const stale = take({ after: changed })
await game.changePage(3)
assert.equal(requests.length, 0)
game.scope = 'following'
await check(game.load(), { scope: 'following' }, 1, batch(first))
stale.reject(new TypeError('旧筛选失败'))
await oldScope
assert.equal(game.readError, '')
await check(game.changePage(2), { scope: 'following', after: first }, 2, batch(second))
game.host = '123'
await check(game.load(), { scope: 'following', host: '123' }, 1, batch())
await game.retry()
assert.equal(requests.length, 0)

game.host = ''
await check(game.load(), { scope: 'following' }, 1, batch(first))
await check(game.changePage(2), { scope: 'following', after: first }, 2, batch(second))
const oldAccount = game.changePage(3)
const late = take({ scope: 'following', after: second })
auth.account = { oId: '2' }
assert.equal(game.state, null)
await check(game.load(), {}, 1, batch())
late.resolve(batch(third, false))
await oldAccount
assert.equal(game.page, 1)
assert.deepEqual(game.state.spaces, [])
assert.equal(requests.length, 0)
console.log('PASS 抢车位前后翻页、刷新保位、原页重试、空尾页回退、筛选和账号隔离')
