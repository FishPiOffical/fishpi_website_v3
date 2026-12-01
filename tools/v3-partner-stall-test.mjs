import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

setActivePinia(createPinia())
const auth = reactive({ account: { oId: '101' }, accessToken: 'test' })
const calls = []
const hall = { joined:true, revision:4, coins:800, today:0, holderName:'', next:'',slots:[], list:[], stallAvailable:true }
const stall = { joined:true, coins:800, lanternOwned:false, theme:'plain', lanternPrice:360,
  peers:[{id:'102', name:'同伴', relation:'102/15'}], active:null, last:null, recipes:[] }
let completed = false, drop = true, delayed
globalThis.stallFixture = { auth, async request(path,init) {
  calls.push({path, method:init.method ?? 'GET', key:init.headers?.['Idempotency-Key']})
  if (path.endsWith('stall/receipt')) {
    if (delayed) return delayed.promise
    return {code:0,data:completed ? { status:'completed',receipt:{action:'stall-decor-buy',paidCoins:360} } : {status:'not_found'}}
  }
  if (init.method === 'POST') {
    if (drop) throw new Error('本地夹具中断')
    return {code:0,data:{action:'stall-decor-buy',paidCoins:360}}
  }
  if (path.endsWith('/stall')) return {code:0,data:structuredClone(stall)}
  return {code:0,data:structuredClone(hall)}
} }
const http = moduleUrl(`export class ApiError extends Error {
  constructor(message,status,code){super(message); this.status=status; this.code=code}
}
export const getAuthContextVersion=()=>1
export const request=(...args)=>globalThis.stallFixture.request(...args)`)
const api = await moduleFrom('src/api/v3-partners.ts', {'./http':http})
const store = await moduleFrom('src/stores/partners.ts', {'@/api/v3-partners':api, '@/api/http':http,
  './auth':moduleUrl('export const useAuthStore=()=>globalThis.stallFixture.auth'),
  '@/api/v3-profile':moduleUrl('export const profileOperationKey=()=>crypto.randomUUID()')})
const game = (await import(store)).usePartnersStore()
await game.load()
await game.loadStall()
assert.equal(game.stall.peers[0].name,'同伴')
const order = {action:'stall-decor-buy',price:360}
await game.submit(order)
const first = calls.at(-1)
assert.equal(first.method,'POST')
assert.ok(game.pending)
auth.accessToken = 'renewed'
await game.run()
assert.equal(calls.filter(c=>c.method==='POST').length,1,'未成交的只读查单不能扣款')
assert.match(game.message,/重新确认/)
assert.equal(game.pending,null)
await game.submit(order)
assert.equal(calls.at(-1).key,first.key,'玩家重新确认后，原键保护迟到的首次请求')
completed = true
stall.coins = hall.coins = 440
stall.lanternOwned = true
await game.run()
assert.equal(game.pending,null)
assert.equal(game.stall.lanternOwned,true)
assert.equal(game.stall.coins,440)
assert.equal(calls.filter(c=>c.path.endsWith('stall/receipt')).length,2)
await game.submit(order)
assert.ok(game.pending)
delayed = Promise.withResolvers()
const prev = game.run()
auth.account = {oId:'103'}
delayed.resolve({code:0,data:{status:'completed',receipt:{action:'stall-decor-buy',paidCoins:360}}})
await prev
assert.equal(game.stall,null)
assert.equal(game.pending,null)
assert.equal(game.message,'','换账号后不展示另一个人的回执')
hall.stallAvailable = undefined
await game.load()
const count = calls.length
await game.loadStall()
assert.equal(calls.length,count,'旧服务端不访问夜市资源')
console.log('PASS 搭子夜市状态、旧版兼容、鱼灯消费只读恢复、原键与换号隔离')
