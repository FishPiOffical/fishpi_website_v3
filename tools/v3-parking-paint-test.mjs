import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { sep } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'
import { parkingCarArt, parkingCarMotion, parkingPaintSwatch, townCarArt } from '../src/utils/parkingPaint.ts'
import { parkingImageUrls } from '../src/utils/parkingImageUrls.ts'
import { townImage } from '../src/utils/townImageUrls.ts'

const assets = new URL('../public/images/parking/', import.meta.url)
const files = (await readdir(assets, { recursive: true })).filter(file => file.endsWith('.webp')).map(file => file.split(sep).join('/'))
assert.deepEqual(Object.keys(parkingImageUrls).sort(), files.sort())
assert.equal(new Set(Object.values(parkingImageUrls)).size, files.length)
for (const url of Object.values(parkingImageUrls)) {
  assert.equal(new URL(url).origin, 'https://file.fishpi.cn')
  assert.match(url, /\.webp$/)
}
const paints = (await readdir(new URL('paint/', assets))).filter(file => file.endsWith('.webp'))
const originals = (await readdir(assets)).filter(file => file.endsWith('.webp'))
assert.equal(originals.length, 14)
assert.equal(paints.length, 56)
const animated = new Set(['nightray', 'qingluan', 'flamekoi', 'cloudwhale'])
assert.equal(files.filter(file => file.startsWith('motion/')).length, animated.size * 5 * 2)
assert.equal(new URL(townImage('town/garage-bay.webp')).origin, 'https://file.fishpi.cn')
for (const original of originals) {
  const car = original.slice(0, -5)
  const variants = paints.filter(file => file.startsWith(car + '-'))
  assert.equal(variants.length, 4, car + ' 应有四张专属车漆')
  for (const file of variants) {
    const paint = file.slice(car.length + 1, -5)
    assert.ok(parkingPaintSwatch(car, paint))
    assert.equal(parkingCarArt(car, paint), parkingImageUrls['paint/' + file])
  }
  assert.equal(parkingCarArt(car), parkingImageUrls[original])
  assert.equal(parkingCarArt(car, 'unknown-finish'), parkingImageUrls[original])
  assert.equal(parkingCarMotion(car, 'unknown-finish'), undefined)
  for (const paint of ['', ...variants.map(file => file.slice(car.length + 1, -5))]) {
    const name = car + (paint ? '-' + paint : '') + '.webp'
    const path = (paint ? 'paint/' : '') + name
    assert.equal(townCarArt(car, paint), parkingImageUrls[path])
    const still = await readFile(new URL(path, assets))
    assert.equal(still.toString('ascii', 8, 16), 'WEBPVP8X', path)
    assert.ok(still[20] & 0x10, '车身必须保留透明通道：' + path)
    for (const small of [false, true]) {
      const url = parkingCarMotion(car, paint, small)
      assert.equal(townCarArt(car, paint, small ? 'small' : 'full'), url)
      if (!animated.has(car)) {
        assert.equal(url, undefined)
        continue
      }
      const motion = 'motion/' + (small ? 'small/' : '') + name
      assert.ok(url, motion)
      assert.equal(url, parkingImageUrls[motion])
      const bytes = await readFile(new URL(motion, assets))
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', motion)
      assert.equal(bytes[20] & 0x12, 0x12, '应为透明动图：' + motion)
      assert.equal(bytes.readUIntLE(24, 3) + 1, small ? 160 : 480, motion)
      assert.equal(bytes.readUIntLE(27, 3) + 1, small ? 96 : 288, motion)
    }
  }
}
assert.equal(parkingCarArt('unknown-car'), undefined)
assert.equal(parkingCarMotion('unknown-car'), undefined)
assert.equal(parkingCarMotion('qingluan-midnight'), undefined)
assert.notEqual(parkingCarArt('waffle', 'berry'), parkingCarArt('pine', 'berry'))
assert.equal(parkingCarMotion('scarlet', 'glacier'), undefined)
console.log('PASS 14 辆车、56 款车漆、40 张透明动图和车库背景')

setActivePinia(createPinia())
const auth = reactive({ account: { oId: '1' }, accessToken: 'first' })
const select = { car: 'creek', paint: 'koi' }
const offer = { ...select, name: '锦鲤游金', price: 360 }
const input = { action: 'paint-buy', ...select, expectedPrice: 360 }
const snapshot = { catalog: [], owned: ['creek'], coins: 360, spaces: [], next: '', recent: [],
  serverNow: 1, driving: null, occupant: null }
const writes = []
let invalidReceipt = false, available = true, readFails = false
const shop = { catalog: [offer], owned: [], equipped: [] }
globalThis.parkingPaintTest = { auth, request: async (_url, init) => {
  if (init.method === 'POST') {
    writes.push(init.headers['Idempotency-Key'])
    if (invalidReceipt) return { code: 0, data: { action: 'paint-buy', car: 'creek', paint: 'soda', amount: -360 } }
    throw new TypeError('连接已中断')
  }
  if (readFails) throw new TypeError('读取失败')
  return { code: 0, data: { ...snapshot, paintShop: available ? shop : undefined } }
} }
const http = moduleUrl(`export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code }
}
export const getAuthContextVersion = () => 1
export const request = (...args) => globalThis.parkingPaintTest.request(...args)`)
const api = await moduleFrom('src/api/v3-parking.ts', { './http': http })
const store = await moduleFrom('src/stores/parking.ts', { '@/api/v3-parking': api, '@/api/http': http,
  './auth': moduleUrl('export const useAuthStore = () => globalThis.parkingPaintTest.auth'),
  '@/api/v3-profile': moduleUrl('export const profileOperationKey = () => crypto.randomUUID()'),
  '@/api/v3-pets': moduleUrl('export const createGameRiskChallenge = null, verifyPetRiskChallenge = null'),
})
const game = (await import(store)).useParkingStore()

// 车漆扣款的响应丢失，读错、旧服务端缺字段都不能声称失败，也不能重发。
await game.submit(input)
assert.ok(game.pending)
auth.accessToken = 'renewed'
readFails = true
await game.run()
assert.ok(game.pending)
readFails = false; available = false
await game.run()
assert.ok(game.state)
assert.ok(game.pending)
available = true
await game.run()
assert.equal(writes.length, 1)
assert.equal(game.pending, null)
assert.match(game.message, /重新确认/)

// 玩家再次确认同一报价后沿用原键。异色回执不能证明成功，只读车库确认持有。
invalidReceipt = true
await game.submit(input)
assert.equal(writes[0], writes[1])
assert.ok(game.pending)
shop.owned.push(select)
await game.run()
assert.equal(game.pending, null)
assert.equal(writes.length, 2)
assert.match(game.message, /已在车库查到/)

// 待确认的订单或身份内保存的键不会跨账号。
invalidReceipt = false
shop.owned = []
await game.submit(input)
await game.run()
auth.account = { oId: '2' }
assert.equal(game.state, null)
await game.submit(input)
assert.notEqual(writes.at(-1), writes.at(-2))
auth.account = { oId: '3' }
await game.run()
assert.equal(writes.length, 4)
console.log('PASS 旧车库可读、车漆购买断线只查、重新确认同键、回执校验和换号隔离')
