import assert from 'node:assert/strict'
import { reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const share = await import(await moduleFrom('src/utils/chatShare.ts'))
const packet = share.gardenEnvelopeCard('a'.repeat(32))
const message = share.shareMessage(packet)
const copiedLink = 'https://new.fishpi.cn' + packet.path
assert.deepEqual(share.parseChatShare(message), packet)
assert.deepEqual(share.parseChatShare(copiedLink), packet)
for (const invalid of [copiedLink + '\n', copiedLink + '!', '> ' + copiedLink, copiedLink + '#extra',
  copiedLink + '&redirect=1', copiedLink.replace('tab=envelope', 'tab=market')]) {
  assert.equal(share.parseChatShare(invalid), undefined)
}
for (const bad of ['http://new.fishpi.cn', 'https://fishpi.cn', 'https://new.fishpi.cn.evil.example',
  'https://new.fishpi.cn@evil.example', 'https://new.fishpi.cn:8080', 'https://new.fishpi.cn#']) {
  assert.equal(share.parseChatShare(message.replace('https://new.fishpi.cn', bad)), undefined)
  assert.equal(share.parseChatShare(copiedLink.replace('https://new.fishpi.cn', bad)), undefined)
}
assert.equal(share.parseChatShare(message + '\n'), undefined)
assert.equal(share.parseChatShare(message.replace('查看游园红包', '领取奖励')), undefined)
assert.deepEqual(share.parseChatShare(share.shareMessage(share.reservationCard)), share.reservationCard)
assert.throws(() => share.gardenEnvelopeCard('../invalid'))
for (const spoof of [message + '!', '引用：' + message, message.replace('new.fishpi.cn', 'example.org'),
  message.replace('tab=envelope', 'tab=market'), message.replace('&id=', '&id=0')]) {
  assert.equal(share.parseChatShare(spoof), undefined)
}

const auth = globalThis.gardenAuth = reactive({ account: { oId: '1' }, accessToken: 'one', revision: 1 })
const http = moduleUrl(`
  export const getAuthContextVersion = () => globalThis.gardenAuth.revision
  export class ApiError extends Error {
    constructor(message,status,code){ super(message); this.status = status; this.code = code }
  }
  export const request = (...args) => globalThis.gardenTransport(...args)
`)
const { ApiError } = await import(http)
const api = await moduleFrom('src/api/v3-garden.ts', {
  './http': http,
  './garden-showcase': await moduleFrom('src/api/garden-showcase.ts', { './http': http }),
  './garden-trade': await moduleFrom('src/api/garden-trade.ts', { './http': http }),
})
const { getGarden } = await import(api)
const { useGardenStore } = await import(await moduleFrom('src/stores/garden.ts', {
  '@/api/http': http,
  '@/api/v3-garden': api,
  '@/api/v3-profile': moduleUrl('export const profileOperationKey = () => crypto.randomUUID()'),
  './auth': moduleUrl('export const useAuthStore = () => globalThis.gardenAuth'),
}))
setActivePinia(createPinia())
const store = useGardenStore()
const snapshot = { balance: 123, days: Array.from({length: 7}, (_, i) => ({
  date: '2026-12-' + (10 + i), income: 1, expense: 0 })), sources: [], page: 1, pageCount: 1,
  ledger: [{ id: 'm1234', operation: 'pet-migration', amount: 123, createdAt: 1 }],
  serverNow: Date.now(), bonusPaid: 0, bonusAvailable: 30, weekIncome: 100, weekStart: '2026-12-14', petRemaining: 100 }
const data = value => ({ code: 0, data: value })
let read = () => data(snapshot)
let write = () => { throw new Error('断流') }
const requests = []
globalThis.gardenTransport = (url, init) => {
  assert.equal(init.cache, 'no-store')
  if (init.method !== 'POST') return read()
  requests.push({ url, key: init.headers['Idempotency-Key'], body: init.body })
  return write()
}
await store.load('wallet')
assert.equal(store.wallet.balance, 123)
read = () => data({ ...snapshot, days: [] })
await assert.rejects(() => getGarden('wallet'))
read = () => data({ ...snapshot, page: 2 })
await assert.rejects(() => getGarden('wallet', 1))
const input = { weekStart: snapshot.weekStart, amount: 30 }
await store.submit('wallet-claim', input)
input.amount = 40
const key = store.pending.key
assert.equal(await store.claimInChat(packet.gardenId), null)
assert.equal(await store.claimInChat(packet.gardenId, true), null)
assert.equal(store.pending.key, key)
store.leave()
auth.accessToken = 'rotated'
assert.equal(store.pending.key, key)
assert.equal(store.wallet, null)
await store.submit('wallet-claim', input)
assert.equal(requests.length, 1)
write = () => { throw new ApiError('状态不明', 409) }
await store.recover()
assert.equal(store.pending.key, key)
read = () => { throw new Error('读失败') }
await store.load('wallet')
write = () => data({ action: 'wallet-claim', id: snapshot.weekStart })
assert.ok(await store.recover())
assert.equal(store.error, '读失败')
assert.equal(store.pending, null)
await store.recover()
assert.equal(requests.length, 3)
assert.ok(requests.every(r => r.key === key && r.body === requests[0].body))
assert.equal(JSON.parse(requests[0].body).amount, 30)

// 请求在旧账号发出，后到的数据及回执都不能改变新账号。
const staleRead = Promise.withResolvers()
read = () => staleRead.promise
const oldRead = store.load('wallet')
auth.account = { oId: '2' }
staleRead.resolve(data(snapshot))
await oldRead
assert.equal(store.wallet, null)
const staleWrite = Promise.withResolvers()
write = () => staleWrite.promise
const oldWrite = store.submit('wallet-claim', input)
auth.revision++
write = () => { throw new Error('断流') }
await store.submit('wallet-claim', input)
const nextKey = store.pending.key
staleWrite.resolve(data({ action: 'wallet-claim', id: snapshot.weekStart }))
assert.equal(await oldWrite, null)
assert.equal(store.pending.key, nextKey)
auth.accessToken = null
assert.equal(store.pending, null)
assert.equal(store.wallet, null)
assert.equal(await store.submit('wallet-claim', input), null)
assert.equal(await store.claimInChat(packet.gardenId), null)
assert.equal(requests.length, 5)
auth.accessToken = 'new'
const interrupted = Promise.withResolvers()
write = () => interrupted.promise
const oldClaim = store.claimInChat(packet.gardenId)
assert.equal(await store.claimInChat(packet.gardenId), null)
assert.equal(requests.length, 6)
auth.account = { oId: '3' }
interrupted.resolve(data({ id: packet.gardenId, action: 'envelope-claim' }))
assert.equal(await oldClaim, null)
assert.equal(store.chatConfirmed, '')
read = () => data(snapshot)
await store.load('wallet')
write = () => { throw Error('断流') }
await store.claimInChat(packet.gardenId)
const original = store.pending.key
assert.equal(await store.claimInChat('b'.repeat(32), true), null)
assert.equal(store.pending.key, original)
assert.equal(store.error, '')
assert.equal(store.chatError, '断流')
write = () => data({ id: packet.gardenId, action: 'envelope-claim' })
const refreshed = Promise.withResolvers()
read = () => refreshed.promise
await store.claimInChat(packet.gardenId, true)
assert.equal(store.wallet.balance, 123)
assert.equal(store.loading, false)
assert.equal(store.pending, null)
assert.equal(store.chatConfirmed, packet.gardenId)
assert.deepEqual(requests.at(-1), requests.at(-2))
assert.equal(await store.claimInChat(packet.gardenId), null)
store.leave()
refreshed.resolve(data({ ...snapshot, balance: 140 }))
await new Promise(resolve => setImmediate(resolve))
assert.equal(store.wallet, null)
console.log('PASS 游园分享卡、钱包校验、同键恢复、回执后读取失败和身份隔离')
