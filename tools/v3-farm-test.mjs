import assert from 'node:assert/strict'
import { h, reactive, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { JSDOM } from 'jsdom'
import { createPinia, setActivePinia } from 'pinia'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'
import { checkNursery, checkNurseryCommands } from './helpers/farm-nursery.mjs'
import { checkPlanting } from './helpers/farm-planting.mjs'
import { checkTrial } from './helpers/farm-trial.mjs'
import { checkShop } from './helpers/farm-shop.mjs'
import { checkSeedFair } from './helpers/farm-seed-fair.mjs'
import { checkPuzzles } from './helpers/farm-puzzles.mjs'
import { checkTables } from './helpers/harvest-tables.mjs'
import { checkLights } from './helpers/pond-lights.mjs'
import { checkGuide } from './helpers/town-guide.mjs'
import { checkHost } from './helpers/town-host.mjs'
import { checkExhibit } from './helpers/town-exhibit.mjs'
import { checkShift } from './helpers/town-shift.mjs'
import { checkPost } from './helpers/town-post.mjs'
import { checkWindow } from './helpers/town-window.mjs'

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
const mixApi = await moduleFrom('src/api/v3-farm-mix.ts', { './town-game': common })
const trialApi = await moduleFrom('src/api/v3-farm-trial.ts', { './town-game': common })
const puzzleApi = await moduleFrom('src/api/v3-farm-puzzles.ts', { './town-game': common, './v3-farm-mix': mixApi })
const fairApi = await moduleFrom('src/api/v3-farm-seed-fair.ts', {
  './town-game': common, './v3-farm-mix': mixApi, './v3-farm-trial': trialApi,
})
const shopApi = await moduleFrom('src/api/v3-farm-shop.ts', {
  './town-game': common, './v3-farm-mix': mixApi, './v3-farm-trial': trialApi,
})
const tablesApi = await moduleFrom('src/api/v3-harvest-tables.ts', { './town-game': common, './v3-farm-mix': mixApi })
const nurseryApi = await moduleFrom('src/api/v3-farm-nursery.ts', {
  './town-game': common, './v3-farm-mix': mixApi, './v3-farm-trial': trialApi,
})
const api = await moduleFrom('src/api/v3-farm.ts', {
  './v3-farm-nursery': nurseryApi,
  './v3-farm-shop': shopApi,
  './v3-farm-seed-fair': fairApi,
  './v3-harvest-tables': tablesApi,
  './town-game': common, './v3-farm-mix': mixApi, './v3-farm-trial': trialApi, './v3-farm-puzzles': puzzleApi,
})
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
const nurseryUtils = await moduleFrom('src/components/farm/nursery/nursery.ts')
const farmUtils = await moduleFrom('src/components/farm/farm.ts')
const { tasks, stage, fieldLayout, harvestXp } = await import(farmUtils)
const trialUtils = await moduleFrom('src/components/farm/trial.ts', { '@/api/v3-farm-trial': trialApi })
const { default: FarmField } = await import(await moduleFrom('src/components/farm/FarmField.vue', {
  './farm': farmUtils, './trial': trialUtils, './nursery/nursery': nurseryUtils, '@/api/v3-farm-nursery': nurseryApi,
}))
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
await checkPlanting(farm, decodeFarm, mixApi, ApiError)
await checkPuzzles({ farm, decodeFarm, mixApi, puzzleApi, ApiError })
checkShop({ farm, decodeFarm, ApiError }, await import(shopApi))
checkSeedFair({ farm, decodeFarm, fairApi: await import(fairApi), ApiError })
for (const invalid of [{ balance: null }, { revision: -1 }, { beds: [] }, { crops: farm.crops.slice(1) },
  { beds: [{ ...farm.beds[0], readyAt: now-1 }, null, null, null, null, null] }, { sales: 400 }, { visitable: 0 },
  { crops: [farm.crops[1], ...farm.crops.slice(1)] }, { weather: 'wrong' }, { nextDay: 0 }]) {
  assert.throws(() => decodeFarm({ ...farm, ...invalid }), ApiError)
}
assert.equal(harvestXp({ level: 48, xp: 19583, nextXp: 19584 }, 19), 19)
assert.equal(harvestXp({ level: 49, xp: 20380, nextXp: 20384 }, 19), 4)
assert.equal(harvestXp({ level: 50, xp: 20384, nextXp: null }, 19), 0)
assert.equal(stage(decoded.beds[0], now), 'seed')
assert.equal(stage(decoded.beds[0], now + 200000), 'sprout')
assert.equal(stage(decoded.beds[0], now + 500000), 'growing')
assert.equal(stage(decoded.beds[0], now + 600000), 'ripe')
assert.equal(tasks(decoded, now + 600000).harvest, 1)
assert.equal(tasks(decoded, now + 600000).water, 0)

// 全景预留的草地不进存档、空地数或批量操作。扩建后原田块的编号和位置不变。
const slots = fieldLayout(6, null)
assert.equal(new Set(slots.map(({ style }) => style.left + ':' + style.top)).size, 24)
for (const { plots } of decoded.tiers) {
  assert.deepEqual(fieldLayout(plots, null), slots)
  const expected = Array.from({ length: plots }, (_, i) => i + 1)
  const pages = plots <= 9 ? 1 : Math.ceil(plots / 6)
  const closeUp = Array.from({ length: pages }, (_, p) => fieldLayout(plots, p)).flat()
  assert.deepEqual(closeUp.map(slot => slot.id).filter(id => id <= plots), expected)
  const state = decodeFarm({ ...farm, balance: 60, beds: Array(plots).fill(null) })
  const view = JSDOM.fragment(await renderToString(h(FarmField, { farm: state, now, selected: 0 })))
  assert.equal(view.querySelectorAll('.farm-wild').length, 24 - plots)
  assert.equal(view.querySelectorAll('.farm-sign.ready').length, plots === 24 ? 0 : 1)
  assert.equal(view.querySelectorAll('.farm-wild[tabindex="0"]').length, plots === 24 ? 0 : 1)
  assert.deepEqual([...view.querySelectorAll('.farm-hit')].map(el => el.getAttribute('aria-label')),
    expected.map(id => '第 ' + id + ' 块地，空地'))
  assert.equal(tasks(state, now).empty, plots)
}
const preview = decodeFarm({ ...farm, revision: 0, balance: null, beds: Array(6).fill(null),
  tiers: farm.tiers.map((t, i) => ({ ...t, level: [1, 5, 10, 20, 30, 50][i] })) })
const field = JSDOM.fragment(await renderToString(h(FarmField, { farm: preview, now, selected: 0 })))
assert.equal(field.querySelectorAll('.farm-hit:disabled').length, 6)
assert.equal(field.querySelectorAll('.farm-cell.upcoming').length, 3)
assert.equal(field.querySelector('.farm-sign').textContent.trim(), '5 级')
assert.match(field.querySelector('.farm-wild[tabindex="0"]').getAttribute('aria-label'), /60 游园币扩建到 9 块田/)
assert.equal(field.querySelectorAll('.farm-overview').length, 0)
const short = JSDOM.fragment(await renderToString(h(FarmField, { farm: decoded, now, selected: 0 })))
assert.equal(short.querySelector('.farm-sign').textContent.trim(), '60 币')
assert.equal(short.querySelector('.farm-sign.ready'), null)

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
// 弹窗和断线期间继续编辑草稿，也不能改变同一操作编号的请求体。
const seedDraft = reactive({ rice: 3, lettuce: 1 })
const choice = Promise.withResolvers()
globalThis.ask = () => choice.promise
write = () => { throw new ApiError('模拟断线', 0) }
const mixedSubmit = store.submit('mix', { counts: seedDraft }, { title: '混种', message: '确认' })
seedDraft.rice = 1
choice.resolve(true)
await mixedSubmit
assert.equal(store.pending.action, 'mix')
assert.ok(Object.isFrozen(store.pending.input.counts))
seedDraft.lettuce = 4
store.leave()
await store.enter()
write = () => answer({ action: 'mix', message: '混种成功' })
await store.recover()
const attempts = writes.slice(3)
assert.equal(attempts.length, 2)
assert.deepEqual(attempts[0], attempts[1])
assert.deepEqual(JSON.parse(attempts[0].body), { counts: { rice: 3, lettuce: 1 }, revision: 3 })
assert.equal(store.pending, null)
globalThis.ask = signal => new Promise(resolve => signal.addEventListener('abort', () => resolve(false)))
const confirm = store.submit('sell', { crop: 'rice', price: 25, count: 1 }, { title: '卖出', message: '确认' })
assert.equal(store.confirming, true)
store.leave()
await confirm
assert.equal(writes.length, 5)
await store.enter()
// 接题未送达时好友收回，原键重试明确失效且成功读回后应可换袋。不影响任何真实田地写入。
write = () => { throw new ApiError('连接中断', 503) }
await store.submit('seed-join', { seedSource: 'friend', ownerId: '2', issue: 'db892ea0-c15d-4cf9-b57e-8edad00adca5' })
const originalSeed = store.pending
assert.ok(originalSeed)
write = () => { throw new ApiError('结果待核对', 409, 'operation_outcome_unknown') }
await store.recover()
assert.equal(store.pending, originalSeed)
write = () => { throw new ApiError('已收回', 409, 'farm_changed') }
read = () => { throw new Error('读取失败') }
await store.recover()
assert.equal(store.pending, originalSeed)
read = () => answer({ ...farm, revision: 3 })
assert.equal(await store.recover(), false)
assert.equal(store.pending, null)
assert.equal(store.blocked, false)
assert.ok(writes.slice(-4).every(w => w.key === originalSeed.key))
// 老铺的两样招牌须保留为数组，不能跟随改动中的草稿变形。非结算命令只在明确冲突并重读后解锁。
const pair = ['scallion', 'lettuce']
write = () => { throw new ApiError('结果未确认', 503) }
await store.submit('shop-start', { kinds: 3, total: 11, pair })
const pendingOrder = store.pending
pair[0] = 'rice'
auth.accessToken = 'rotated-again'
store.leave()
await store.enter()
assert.equal(store.pending, pendingOrder)
assert.deepEqual(JSON.parse(writes.at(-1).body).pair, ['scallion', 'lettuce'])
write = () => { throw new ApiError('版本已变化', 409, 'farm_changed') }
read = () => { throw new Error('暂时无法读取') }
await store.recover()
assert.equal(store.pending, pendingOrder)
read = () => answer({ ...farm, revision: 4 })
await store.recover()
assert.equal(store.pending, null)
assert.ok(writes.slice(-3).every(w => w.key === pendingOrder.key && w.body === writes.at(-1).body))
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

const harvestApi = await moduleFrom('src/api/v3-town-harvest.ts', { './town-game': common, './v3-harvest-tables': tablesApi })
const { nextGuest, flavors } = await import(harvestApi)
const townCatalog = await moduleFrom('src/api/town-catalog.ts')
const lightsApi = await moduleFrom('src/api/v3-pond-lights.ts', { './town-game': common })
const trailApi = await moduleFrom('src/api/v3-town-trail.ts', { './town-game': common })
const pondApi = await moduleFrom('src/api/v3-town-pond.ts', {
  './v3-farm-nursery': nurseryApi,
  './town-game': common, './v3-farm-mix': mixApi, './v3-town-trail': trailApi, './v3-pond-lights': lightsApi,
})
const albumApi = await moduleFrom('src/api/v3-town-album.ts', {
  './town-catalog': townCatalog, './v3-town-harvest': harvestApi, './v3-town-pond': pondApi, './town-game': common,
})
const windowApi = await moduleFrom('src/api/v3-town-window.ts', {
  './town-catalog': townCatalog, './town-game': common, './v3-town-trail': trailApi, './v3-harvest-tables': tablesApi,
})
const roads = await moduleFrom('src/api/town-road.ts')
const postApi = await moduleFrom('src/api/v3-town-post.ts', {
  './town-game': common, './town-road': roads, './v3-farm-trial': trialApi,
})
const shiftApi = await moduleFrom('src/api/v3-town-shift.ts', {
  './town-game': common, './town-catalog': townCatalog, './v3-town-harvest': harvestApi, './v3-farm-trial': trialApi,
})
const guideApi = await moduleFrom('src/api/v3-town-guide.ts', {
  './town-game': common, './town-catalog': townCatalog, './v3-farm-trial': trialApi,
})
const hostApi = await moduleFrom('src/api/v3-town-host.ts', {
  './town-game': common, './town-catalog': townCatalog, './v3-town-harvest': harvestApi, './v3-farm-trial': trialApi,
})
const exhibitApi = await moduleFrom('src/api/v3-town-exhibit.ts', {
  './town-game': common, './town-catalog': townCatalog, './v3-farm-trial': trialApi,
})
const flowerApi = await moduleFrom('src/api/v3-town-fair.ts', {
  './town-game': common, './v3-farm-mix': mixApi, './v3-farm-trial': trialApi, './v3-farm-nursery': nurseryApi,
  './town-catalog': townCatalog, './v3-town-shift': shiftApi,
})
const townApi = await moduleFrom('src/api/v3-town.ts', {
  './v3-farm-mix': mixApi, './v3-farm-nursery': nurseryApi, './v3-town-fair': flowerApi,
  './v3-town-host': hostApi, './v3-town-exhibit': exhibitApi,
  './v3-town-guide': guideApi,
  './v3-town-shift': shiftApi,
  './v3-town-post': postApi,
  './v3-town-window': windowApi,
  './town-catalog': townCatalog, './v3-town-album': albumApi,
  './v3-town-harvest': harvestApi, './v3-farm-trial': trialApi,
  './town-game': common, './v3-farm': api, './v3-cultivation': await moduleFrom('src/api/v3-cultivation.ts', { './http': http }),
})
const { decodeTown, townStop, townStops } = await import(townApi)
const townStoreModule = await moduleFrom('src/stores/town.ts', { './townGame': storeBase, '@/api/v3-town': townApi })
const { useTownStore } = await import(townStoreModule)
const { useAlbumDraft } = await import(await moduleFrom('src/components/town/album/draft.ts', {
  '@/stores/town': townStoreModule,
}))
const townUtils = await moduleFrom('src/components/town/town.ts', { '@/components/farm/farm': farmUtils, '@/api/v3-town-harvest': harvestApi })
const { nextTask, canHang, panelName, townTrail, farmNote, petCanSearch, petNote, tripNote, dayNotes } = await import(townUtils)
const empty = {
  revision: 0, serverNow: now, day: '2026-12-21', nextDay: now + 3600000, balance: null, season: '冬', weather: 'sun',
  pinwheel: false, tune: '', souvenirs: [], recipes: [], pet: null, parking: null, mountain: null, farm: null, delivery: null,
  market: { joined: false, partners: 0, recipes: [], order: '', lantern: false },
  sentToday: false, exchangedToday: false, searchedToday: false, boxSize: 3, riceCost: 2, seeds: 2, walkMinutes: 20, carMinutes: 5,
}
const home = decodeTown({
  ...empty, balance: 7, revision: 4,
  mountain: { dye: true, hasSeed: false, inValley: true, plot: null,
    pages: [{ route: 'cart', story: '溪边', completedAt: null, carName: '皮卡', petName: '', guestName: '', hostName: '' }] },
  pet: { id: '100', name: '小禾', species: 'hexiaotun', activity: 'work', endsAt: now, food: 3,
    placed: ['shell-frame'], pose: 'idle', rain: false, forestChime: true },
  parking: { id: 'creek', name: '皮卡', paint: '', parkedUntil: now },
  farm: { revision: 2, level: 1, plots: 6, space: 20, remaining: 353, bonus: 1, dates: [now, now+1],
    goods: cropIds.slice(0, 6).map(id => ({ id, name: id, stock: 3, total: 8 })) },
})
const shopSummary = shopOrders => decodeTown({ ...home, farm: { ...home.farm, shopOrders } }).farm.shopOrders
const shopNote = { total: 487, completed: 23, stage: 'second' }
assert.equal(shopSummary(undefined), undefined)
assert.deepEqual(shopSummary({ ...shopNote, pages: [] }), shopNote)
for (const invalid of [null, { ...shopNote, completed: 488 }, { ...shopNote, total: 0 }, { ...shopNote, stage: 'closed' }])
  assert.throws(() => shopSummary(invalid), ApiError)
checkWindow({ empty, home, decodeTown, panelName, ApiError })
checkPost({ empty, home, decodeTown, panelName, ApiError }, await import(roads), await import(postApi),
  await import(await moduleFrom('src/components/town/post/letters.ts')))
const trial = await checkTrial({ farm, home, decodeFarm, decodeTown, trialUtils, trialApi, ApiError, FarmField })
assert.equal(panelName('constructor'), 'home')
assert.equal(panelName(['pet']), 'home')
assert.equal(panelName('delivery'), 'delivery')
assert.equal(panelName('pond'), 'pond')
assert.equal(panelName('walk'), 'walk')
assert.equal(panelName('harvest'), 'harvest')
assert.equal(panelName('album'), 'album')
const { albumRecipes, bindInput, lampKinds } = await import(albumApi)
const album = {
  edition: 1, day: home.day, snow: 'bird', seat: 'window', note: 'friends', stamp: { stop: 'pond', day: home.day },
  spring: { route: 'cart', day: null }, summer: { lamp: 'sun-host', at: now, wish: 'wind' },
  autumn: { recipe: 'joint-clear-cup', stars: 2, day: null, guest: '' },
}
const checkedAlbum = data => decodeTown({ ...home, album: data }).album
assert.equal(home.album, undefined)
assert.equal(checkedAlbum(null), null)
assert.deepEqual(checkedAlbum({ ...album, username: 'private', autumn: { ...album.autumn, runnerName: 'private' } }), album)
const command = bindInput(album)
assert.deepEqual(command, { snow: 'bird', seat: 'window', note: 'friends', route: 'cart',
  lamp: 'sun-host', lampAt: now, recipe: 'joint-clear-cup', seal: 'pond' })
const onlySnow = checkedAlbum({ ...album, spring: null, summer: null, autumn: null, stamp: null })
assert.deepEqual(bindInput(onlySnow), { ...command, route: '', lamp: '', lampAt: 0, recipe: '', seal: '' })
assert.equal(new Set(albumRecipes.map(r => r.id)).size, 18)
for (const r of albumRecipes) {
  const page = { recipe: r.id, guest: r.type === 'harvest' ? 'boat' : '', day: r.type === 'harvest' ? home.day : null,
    stars: r.type === 'joint' ? 1 : 0 }
  assert.deepEqual(checkedAlbum({ ...album, autumn: page }).autumn, page)
}
for (const lamp of lampKinds) {
  const page = { lamp, at: now, wish: /host|guest/.test(lamp) ? 'dream' : '' }
  assert.deepEqual(checkedAlbum({ ...album, summer: page }).summer, page)
}
for (const bad of [{ edition: 0 }, { edition: home.revision + 1 }, { day: '2026-02-29' }, { snow: 'dog' }, { note: '<b>' },
  { seat: '__proto__' }, { spring: undefined }, { spring: { route: 'boat', day: null } }, { summer: { ...album.summer, at: now + 1 } },
  { summer: { ...album.summer, wish: '' } }, { summer: { ...album.summer, lamp: 'moon-foot' } },
  { autumn: { ...album.autumn, stars: 0 } }, { autumn: { ...album.autumn, guest: 'boat' } },
  { autumn: { recipe: 'soup-rice', day: album.day, guest: 'boat', stars: 0 } },
  { autumn: { recipe: 'cake', day: null, guest: 'boat', stars: 0 } }, { stamp: { stop: 'market', day: '2026-02-30' } }])
  assert.throws(() => checkedAlbum({ ...album, ...bad }), ApiError)
assert.equal(home.harvest, undefined)
assert.deepEqual(Object.values(flavors).flat().filter(Boolean).sort(), [...cropIds].sort())
const handcart = { rounds: 0, pages: [], banner: '', banners: [], shift: null, cartMs: 60000, carMs: 30000 }
const readMarket = harvest => decodeTown({ ...empty, harvest }).harvest
assert.deepEqual(readMarket(handcart), handcart)
const menu = await moduleFrom('src/components/town/harvest/menu.ts', { '@/api/v3-town-harvest': harvestApi })
const shiftBook = checkShift({ home, empty, decodeTown, panelName, ApiError }, await import(shiftApi),
  await import(await moduleFrom('src/components/town/shift/counter.ts', {
    '@/api/v3-town': townApi, '@/api/v3-town-harvest': harvestApi, '../harvest/menu': menu,
    '../town': townUtils,
  })))
const tableUtils = await moduleFrom('src/components/town/harvest/tables.ts', { './menu': menu })
await checkTables({ tablesApi, tableUtils, farm, home, handcart, decodeTown, decodeFarm, ApiError })
const orders = [
  { guest: 'boat', dish: 'soup', crop: '', readyAt: now },
  { guest: 'post', dish: 'bread', crop: null, readyAt: now + 60000 },
  { guest: 'herb', dish: 'cake', crop: null, readyAt: now + 120000 },
]
const firstDish = { guest: 'boat', dish: 'soup', crop: '', day: home.day }
const shift = { openedAt: now, car: '', orders }
const served = { ...handcart, pages: [firstDish], banner: 'boat', banners: ['boat'], shift }
assert.deepEqual(readMarket(served), served)
assert.equal(nextGuest(readMarket(served)).guest, 'post')
const hungry = { ...home, harvest: readMarket(served) }
assert.equal(nextTask(hungry, now + 59999).panel, 'market')
assert.equal(nextTask(hungry, now + 60000).panel, 'harvest')
const { source, plate, recipes } = await import(menu)
assert.equal(new Set(recipes.map(p => p.name)).size, 12)
assert.equal(new Set(recipes.map(p => p.row * 4 + p.col)).size, 12)
assert.equal(source(empty, plate('soup')), 'house')
assert.equal(source(empty, plate('bread', 'scallion')), 'locked')
assert.equal(source(home, plate('bread', 'scallion')), 'stock')
assert.equal(source(home, plate('cake', 'apple')), 'locked')
const specialty = readMarket({ ...served, pages: [{ ...firstDish, crop: 'lettuce' }],
  shift: { ...shift, orders: [{ ...orders[0], crop: 'lettuce' }, ...orders.slice(1)] } })
const soldOut = { ...home.farm, goods: home.farm.goods.map(g => ({ ...g, stock: 0 })) }
assert.equal(source({ ...home, farm: soldOut, harvest: specialty }, plate('soup', 'lettuce')), 'book')
assert.equal(source({ ...home, farm: soldOut, harvest: specialty }, plate('soup', 'tomato')), 'locked')
for (const broken of [
  null, {}, { ...served, banner: 'koi' }, { ...served, banners: ['boat', 'koi'] }, { ...served, rounds: 1 },
  { ...served, pages: [{ ...firstDish, day: '2026-02-29' }] }, { ...served, pages: [firstDish, firstDish] },
  { ...served, shift: { ...shift, car: 'creek' } }, { ...served, shift: { ...shift, orders: orders.slice(1) } },
  ...[{ crop: 'berry' }, { guest: 'post' }, { dish: 'cake' }, { crop: null }, { readyAt: now + 1 }].map(change =>
    ({ ...served, shift: { ...shift, orders: [{ ...orders[0], ...change }, ...orders.slice(1)] } })),
  { ...served, shift: { ...shift, orders: [...orders.slice(0, 2), { ...orders[2], crop: '' }] } },
]) assert.throws(() => readMarket(broken), ApiError)
for (const invalid of ['constructor', '__proto__', '//example.com', ['home'], null, undefined])
  assert.equal(townStop(invalid), undefined)
assert.equal(home.stamps, undefined)
const stamps = townStops.map(stop => ({ stop, day: '2026-12-21' }))
const look = { robe: true, hat: false, basket: false, sword: false, face: { shape: 'oval', skin: 'wheat', hair: 'short', eyes: 'calm' } }
const walker = decodeTown({ ...home, stamps, mountain: { ...home.mountain, look: { ...look, private: true }, wornDye: 'mist-dye' } })
assert.deepEqual(walker.stamps, stamps)
assert.deepEqual(walker.mountain.look, look)
assert.equal(walker.mountain.wornDye, 'mist-dye')
assert.throws(() => decodeTown({ ...home, mountain: { ...home.mountain, look: { ...look, hat: 0 } } }), ApiError)
for (const value of [null, {}, [null], [stamps[1], stamps[1]], [...stamps, stamps[2]],
  [{ stop: 'other', day: home.day }], [{ stop: 'farm', day: '2026-02-29' }], [{ stop: 'farm', day: '2026-99-31' }]])
  assert.throws(() => decodeTown({ ...home, stamps: value }), ApiError)

// 每个门口都能互通，逐段采样检查过河只走石桥。任意路边起步也不能穿过房屋或河面。
const walkPaths = await moduleFrom('src/components/town/walk/paths.ts')
const walkSites = await moduleFrom('src/components/town/walk/guide.ts', {
  '@/api/v3-town': townApi, '@/api/v3-town-harvest': harvestApi, '../town': townUtils, './paths': walkPaths,
})
checkHost({ home, empty, decodeTown, ApiError, panelName }, await import(hostApi))
checkExhibit({ home, empty, decodeTown, ApiError, panelName }, await import(exhibitApi),
  await import(await moduleFrom('src/components/town/exhibit/riddle.ts', { '@/api/town-catalog': townCatalog })),
  await import(await moduleFrom('src/components/town/exhibit/story.ts')))
checkGuide({ home, empty, decodeTown, ApiError, panelName }, await import(walkPaths),
  await import(await moduleFrom('src/components/town/guide/itinerary.ts', {
    '@/api/town-catalog': townCatalog, '../walk/paths': walkPaths, '../walk/guide': walkSites,
  })))
const { onPath, pathTo, doors, square, point, distance, along } = await import(walkPaths)
assert.deepEqual(Object.keys(doors), townStops)
const points = [square, ...Object.values(doors)]
for (const p of points) assert.deepEqual(onPath(p), p)
assert.ok(distance(onPath(point(900, 504)), point(900, 504)) > 100)
assert.ok(onPath(point(1536, 605)).x <= 1496)
assert.ok(distance(onPath(point(1175, 158)), point(1175, 158)) > 80)
for (const from of [...points, onPath(point(207, 418)), onPath(point(1510, 580)), onPath(point(490, 475))]) {
  for (const target of points) {
    let previous = from
    for (const p of pathTo(from, target)) {
      const length = distance(previous, p)
      for (let i = 0; i < length; i += 4) {
        const step = along(previous, p, i / length)
        assert.ok(distance(onPath(step), step) < 0.001)
        if (step.x > 833 && step.x < 944)
          assert.ok((step.y > 282 && step.y < 353) || (step.y > 688 && step.y < 752))
      }
      previous = p
    }
    assert.deepEqual(previous, target)
  }
}
assert.ok(pathTo(doors.farm, doors.delivery).some(p => p.x > 830 && p.y < 350))
assert.ok(pathTo(doors.home, doors.market).some(p => p.x > 830 && p.y > 700))
const plant = { crop: 'scallion', plantedAt: now - 1000, readyAt: now, watered: true }
const withBeds = preview => decodeTown({ ...home, farm: { ...home.farm, preview } }).farm
assert.equal(home.farm.preview, undefined)
assert.deepEqual(withBeds([null, plant, null]).preview, [null, plant, null])
for (const preview of [[plant], [null, null, null, null], [null, { ...plant, readyAt: now + 2 }, null],
  [null, { ...plant, crop: 'unknown' }, null], [{ ...plant, watered: 1 }, null, null]]) {
  assert.throws(() => withBeds(preview), ApiError)
}
assert.equal(townTrail('cart'), 'cart')
assert.equal(townTrail('__proto__'), undefined)
assert.equal(nextTask(decodeTown(empty), now).panel, 'valley')
assert.equal(nextTask(home, now).panel, 'market')
assert.equal(home.mountain.pages[0].completedAt, null)
assert.equal(farmNote(home.farm, now), '1 块可收')
assert.equal(petNote(home.pet, now), '可以领取成果')
assert.equal(petCanSearch(home.pet, now), false)
assert.equal(petCanSearch({ ...home.pet, activity: 'rest' }, now-1), false)
assert.equal(petCanSearch({ ...home.pet, activity: 'rest' }, now), true)
assert.equal(tripNote(home, now), '停车收益已满')
assert.equal(canHang(home, 'cart'), false)
const solo = decodeTown({ ...home, recipes: ['clear-cup'] })
assert.equal(canHang(solo, 'cart'), true)
assert.equal(canHang(solo, 'foot'), false)
const shared = decodeTown({ ...home, market: { ...home.market, recipes: [
  { dish: 'kelp-pot', runnerName: '小满', cookName: '小禾', stars: 3 },
] } })
assert.equal(canHang(shared, 'cart'), true)
assert.equal(nextTask(shared, now).panel, 'book')
const growing = { ...solo, mountain: { ...solo.mountain, dye: false, plot: { region: 0, readyAt: now } } }
assert.equal(nextTask(growing, now).text, '收取青竹霜')
const box = { crop: 'scallion', name: '小葱', count: 3, total: 8, car: 'creek', readyAt: now }
assert.equal(nextTask(decodeTown({ ...growing, delivery: box }), now).panel, 'delivery')
const completed = decodeTown({ ...solo, tune: 'cart', souvenirs: ['cart'] })
assert.equal(nextTask(completed, now).panel, 'farm')
assert.equal(nextTask({ ...completed, farm: { ...home.farm, space: 0 } }, now).text, '去农场整理仓库')
assert.equal(nextTask({ ...completed, delivery: box }, now).text, '去驿站收款')
const idle = { ...completed, farm: { ...home.farm, dates: [] } }
assert.equal(nextTask(idle, now).panel, 'pet')
const limited = { ...idle, pet: null, delivery: box, farm: { ...idle.farm, remaining: 7 } }
assert.equal(tripNote(limited, now), '送达，待额度恢复')
assert.notEqual(nextTask(limited, now).text, '去驿站收款')
assert.equal(dayNotes(idle, now).filter(row => row.ready).length, 2)
assert.equal(nextTask({ ...idle, parking: null, pet: null }, now).panel, 'book')
for (const patch of [{ balance: null }, { day: 4 }, { revision: -1 }, { tune: 'cart' }, { souvenirs: ['cart','cart'] },
  { mountain: { ...home.mountain, pages: [...home.mountain.pages, ...home.mountain.pages] } },
  { farm: { ...home.farm, goods: [] } }, { delivery: { ...box, total: 0 } }, { farm: null, delivery: box },
  { pet: { ...home.pet, endsAt: 0 } }, { market: { ...empty.market, order: 'unknown' } }]) {
  assert.throws(() => decodeTown({ ...home, ...patch }), ApiError)
}

store.leave()
auth.accessToken = 'second'
const town = useTownStore()
// 选车后断网，再核对时车已停出。只有原键冲突且读到当前状态后才能改走石桥。
read = () => answer({ ...home, post: { letters: [], active: null, idleCar: { id: 'creek', name: '皮卡', paint: '' } },
  parking: { ...home.parking, parkedUntil: 0 } })
await town.enter()
write = () => { throw new ApiError('出发回执中断', 503) }
await town.submit('post-start', { letter: 'lantern', car: 'creek' })
const departure = writes.at(-1)
assert.equal(departure.path, '/api/v3/me/town/post-start')
assert.deepEqual(JSON.parse(departure.body), { revision: 4, letter: 'lantern', car: 'creek' })
town.leave()
auth.accessToken = 'updated-post'
await town.enter()
assert.equal(await town.submit('post-start', { letter: 'song', car: '' }), false)
write = () => { throw new ApiError('结果仍不确定', 409, 'operation_outcome_unknown') }
await town.recover()
assert.equal(town.pending.key, departure.key)
write = () => { throw new ApiError('车已停出', 409, 'town_changed') }
read = () => { throw new Error('重读中断') }
await town.recover()
assert.equal(town.pending.key, departure.key)
assert.equal(town.blocked, true)
read = () => answer({ ...home, post: { letters: [], active: null, idleCar: null } })
await town.recover()
assert.equal(town.pending, null)
assert.equal(town.blocked, false)
assert.equal(town.state.parking.parkedUntil, now)
for (const w of writes.slice(-4)) assert.deepEqual(w, departure)

// 双人结单在另一个窗口被换掉。读失败时保留开摊原键，重读成功才能选新菜单。
read = () => answer({ ...home, shift: shiftBook })
await town.reload()
write = () => { throw new ApiError('开摊回执中断', 503) }
await town.submit('shift-start', { lead: 'listen', pick: 'boat', ticket: '552' })
const order = writes.at(-1)
assert.equal(order.path, '/api/v3/me/town/shift-start')
assert.deepEqual(JSON.parse(order.body), { lead: 'listen', pick: 'boat', ticket: '552', revision: 4 })
town.leave()
auth.accessToken = 'shift-token'
await town.enter()
write = () => { throw new ApiError('客单已变化', 409, 'town_changed') }
read = () => { throw new Error('重读中断') }
await town.recover()
assert.equal(town.pending.key, order.key)
read = () => answer({ ...home, shift: { ...shiftBook, offers: [] } })
await town.recover()
assert.equal(town.pending, null)
assert.deepEqual(town.state.shift.offers, [])
assert.equal(town.state.shift.pages.length, 1)
for (const w of writes.slice(-3)) assert.deepEqual(w, order)

// 借样本出发的回执丢失时，用原三站和原键核实。本人新画页生效且确认冲突后才能换题。
const tourBook = { active: null, done: [], pages: [] }
read = () => answer({ ...empty, guide: tourBook })
await town.reload()
const itinerary = ['market', 'farm', 'home']
write = () => { throw new ApiError('带路回执中断', 503) }
await town.submit('guide-start', { stops: itinerary, page: 'foot', borrowed: true })
const tour = writes.at(-1)
itinerary.reverse()
assert.equal(tour.path, '/api/v3/me/town/guide-start')
assert.deepEqual(JSON.parse(tour.body), { revision: empty.revision, stops: ['market', 'farm', 'home'], page: 'foot', borrowed: true })
town.leave()
auth.accessToken = 'guide-token'
await town.enter()
write = () => { throw new ApiError('待核对', 409, 'operation_outcome_unknown') }
await town.recover()
assert.equal(town.pending.key, tour.key)
write = () => { throw new ApiError('画页已变化', 409, 'town_changed') }
read = () => { throw new Error('重读中断') }
await town.recover()
assert.equal(town.pending.key, tour.key)
read = () => answer({ ...home, guide: tourBook })
await town.recover()
assert.equal(town.pending, null)
assert.equal(town.state.mountain.pages[0].route, 'cart')
for (const w of writes.slice(-4)) assert.deepEqual(w, tour)

// 菜单、上菜顺序和小展摆件都要冻结。换页、换令牌、原操作冲突和重读失败不能换掉还未核实的内容。
const supperDraft = { group: 'street', menu: null, order: null }
const fallMenu = ['soup', 'pepper-skewer', 'cake']
const snowDraft = { piece: 'stamp-pond', day: home.day, stop: 'pond', revisited: true }
const kitchen = { known: [], active: supperDraft, pages: [] }
const show = { choices: [], active: snowDraft, edition: null }
for (const [action, body, current] of [
  ['host-menu', { menu: [...fallMenu] }, { host: kitchen }],
  ['host-serve', { order: ['boat', 'herb', 'post'] }, { host: { ...kitchen, active: { ...supperDraft, menu: fallMenu } } }],
  ['exhibit-bind', { cover: 'lamp', question: ['boat', 'basket', 'mail'] }, { exhibit: show }],
]) {
  read = () => answer({ ...home, ...current })
  await town.reload()
  const original = structuredClone(body)
  write = () => { throw new ApiError('回执中断', 503) }
  await town.submit(action, body)
  const sent = writes.at(-1)
  Object.values(body).find(Array.isArray).reverse()
  assert.deepEqual(JSON.parse(sent.body), { revision: home.revision, ...original })
  assert.equal(sent.path, '/api/v3/me/town/' + action)
  town.leave()
  auth.accessToken = action + '-refreshed'
  await town.enter()
  write = () => { throw new ApiError('还未核实', 409, 'operation_outcome_unknown') }
  await town.recover()
  assert.equal(town.pending.key, sent.key)
  write = () => { throw new ApiError('另一页有变化', 409, 'town_changed') }
  read = () => { throw new Error('重读中断') }
  await town.recover()
  assert.equal(town.pending.key, sent.key)
  read = () => answer({ ...empty, host: { ...kitchen, active: null }, exhibit: { ...show, active: null } })
  await town.recover()
  assert.equal(town.pending, null)
  assert.equal(town.state.exhibit.active, null)
  assert.equal(town.state.host.active, null)
  for (const w of writes.slice(-4)) assert.deepEqual(w, sent)
}
console.log('一日东家和三年小展有序选择、原键重试、冲突重读验证通过')

// 旧账号在途中离开。迟到的回信和写回执都不能覆盖新账号。
const oldLetter = { letter: 'reed', car: 'creek', day: home.day }
const oldOffice = { ...home, host: kitchen, exhibit: show, post: { letters: [oldLetter], active: null, idleCar: null } }
read = () => answer(oldOffice)
await town.reload()
assert.deepEqual(town.state.post.letters, [oldLetter])
const latePost = Promise.withResolvers()
write = () => latePost.promise
const sending = town.submit('post-start', { letter: 'patch', car: '' })
assert.equal(town.pending.action, 'post-start')
const nextOffice = { ...empty, post: { letters: [], active: null, idleCar: null } }
read = () => answer(nextOffice)
auth.account = { oId: '3' }
assert.equal(town.pending, null)
assert.equal(town.state, null)
await town.reload()
latePost.resolve(answer({ action: 'post-start', message: '旧账号已出发' }))
assert.equal(await sending, false)
assert.equal(town.state.host, undefined)
assert.equal(town.state.exhibit, undefined)
assert.equal(town.notice, '')
assert.deepEqual(town.state.post.letters, [])
const lateBook = Promise.withResolvers()
read = () => lateBook.promise
const reading = town.reload()
read = () => answer(nextOffice)
auth.account = { oId: '2' }
await town.reload()
lateBook.resolve(answer(oldOffice))
await reading
assert.deepEqual(town.state.post.letters, [])
assert.equal(town.state.revision, 0)

// 切页时不能把一次未确认的发货变成卖菜。已核实后只重读，换号时要解除两边的限制。
read = () => answer({ ...home, stamps: [] })
await town.reload()
write = () => { throw new ApiError('回执未确认', 503) }
await town.submit('stamp', { stop: 'pond' })
const stampWrite = writes.at(-1)
assert.equal(stampWrite.path, '/api/v3/me/town/stamp')
assert.deepEqual(JSON.parse(stampWrite.body), { revision: 4, stop: 'pond' })
assert.equal(await town.submit('stamp', { stop: 'farm' }), false)
town.leave()
auth.accessToken = 'updated'
await town.enter()
write = () => answer({ action: 'stamp', message: '已盖章' })
read = () => { throw new ApiError('重读中断', 503) }
await town.recover()
assert.deepEqual(writes.at(-1), stampWrite)
assert.equal(town.pending, null)
assert.equal(town.stale, true)
assert.deepEqual(town.state.stamps, [])
const writeCount = writes.length
read = () => answer({ ...home, revision: 5, stamps: [stamps[3]] })
await town.reload()
assert.deepEqual(town.state.stamps, [stamps[3]])
assert.equal(writes.length, writeCount)

// 未确认装订跨页保留原键，回执不是当前相册。重读失败后不能重新装订。
const draft = useAlbumDraft()
draft.open(null)
draft.page = 'seal'
draft.layout.snow = 'bird'
write = () => { throw new ApiError('装订回执中断', 503) }
await town.submit('album-bind', command)
const binding = writes.at(-1)
assert.equal(binding.path, '/api/v3/me/town/album-bind')
assert.deepEqual(JSON.parse(binding.body), { revision: 5, ...command })
assert.equal(store.crossPending, false)
town.leave()
auth.accessToken = 'renewed-album'
await town.enter()
assert.equal(draft.page, 'seal')
assert.equal(draft.layout.snow, 'bird')
assert.equal(await town.submit('album-bind', bindInput(onlySnow)), false)
write = () => answer({ action: 'album-bind', album: onlySnow, message: '已装订' })
read = () => { throw new ApiError('重读中断', 503) }
await town.recover()
assert.deepEqual(writes.at(-1), binding)
assert.equal(town.pending, null)
assert.equal(town.stale, true)
assert.equal(town.state.album, undefined)
assert.equal(await town.recover(), false)
const afterBinding = writes.length
read = () => answer({ ...home, revision: 6, album })
await town.reload()
assert.equal(writes.length, afterBinding)
assert.deepEqual(town.state.album, album)
draft.open(town.state.album, true)
draft.layout.note = 'bloom'
assert.equal(town.state.album.note, 'friends')
town.leave()
auth.revision++
assert.equal(draft.editing, false)
assert.equal(draft.edition, undefined)
assert.equal(draft.page, 'winter')
assert.equal(draft.layout.summer, null)
assert.equal(draft.layout.stamp, null)
await town.enter()
console.log('冬日画册版本、匿名选页、18 种菜、8 种灯、草稿隔离和装订重试通过')

// 上菜只读农场，不占发货锁。回执丢失时只核对同一位客人、同一口味和原操作编号。
const arrival = { ...handcart, shift: { ...shift, orders: orders.map(o => ({ ...o, crop: null })) } }
read = () => answer({ ...home, harvest: arrival })
await town.reload()
write = () => { throw new ApiError('送达后回执中断', 503) }
const soup = { guest: 'boat', dish: 'soup', crop: 'lettuce' }
await town.submit('harvest-serve', soup)
const serveWrite = writes.at(-1)
assert.equal(serveWrite.path, '/api/v3/me/town/harvest-serve')
assert.deepEqual(JSON.parse(serveWrite.body), { revision: 4, ...soup })
assert.equal(store.crossPending, false)
assert.equal(await town.submit('harvest-serve', { ...soup, crop: '' }), false)
town.leave()
auth.accessToken = 'after-soup'
await town.enter()
write = () => answer({ action: 'harvest-serve', message: '已端上', harvest: specialty })
read = () => { throw new ApiError('重读中断', 503) }
await town.recover()
assert.deepEqual(writes.at(-1), serveWrite)
assert.equal(town.pending, null)
assert.equal(town.stale, true)
assert.deepEqual(town.state.harvest.pages, [])
const afterServing = writes.length
assert.equal(await town.recover(), false)
read = () => answer({ ...home, revision: 5, farm: soldOut, harvest: specialty })
await town.reload()
assert.equal(writes.length, afterServing)
assert.equal(town.state.harvest.pages[0].crop, 'lettuce')
assert.equal(source(town.state, plate('soup', 'lettuce')), 'book')
assert.equal(town.state.balance, home.balance)
write = () => { throw new ApiError('摊旗回执未确认', 503) }
await town.submit('harvest-banner', { banner: '' })
assert.equal(town.pending.action, 'harvest-banner')
town.leave()
auth.revision++
assert.equal(town.pending, null)
assert.equal(town.state, null)
assert.equal(await town.recover(), false)
console.log('丰收夜市原操作核对、食谱重读、仓库隔离与换号清理验证通过')

// 两个入口都要在跨页断线时用原键。成功只信后续 GET，旧回执里的主打菜不能直接替换当前值。
read = () => answer({ ...farm, trial })
await store.enter()
write = () => { throw new ApiError('试种牌回执断流', 503) }
await store.submit('trial-mark', { plot: 6 })
assert.equal(town.crossPending, true)
const mark = writes.at(-1)
assert.equal(mark.path, '/api/v3/me/farm/trial-mark')
assert.deepEqual(JSON.parse(mark.body), { plot: 6, revision: farm.revision })
store.leave()
auth.accessToken = 'refreshed'
await store.enter()
read = () => answer({ ...farm, trial: { ...trial, plot: 6 }, revision: 3 })
write = () => answer({ action: 'trial-mark', message: '已插牌' })
await store.recover()
assert.deepEqual(writes.at(-1), mark)
assert.equal(store.state.trial.plot, 6)
assert.equal(town.crossPending, false)
store.leave()

read = () => answer({ ...home, farm: { ...home.farm, trial } })
await town.enter()
write = () => { throw new ApiError('上菜回执断流', 503) }
const serveTrial = { day: home.day, farmRevision: home.farm.revision, crop: 'scallion' }
await town.submit('trial-serve', serveTrial)
const mealWrite = writes.at(-1)
assert.equal(mealWrite.path, '/api/v3/me/town/trial-serve')
assert.deepEqual(JSON.parse(mealWrite.body), { ...serveTrial, revision: home.revision })
assert.equal(store.crossPending, true)
town.leave()
await town.enter()
write = () => answer({ action: 'trial-serve', message: '已上菜', featured: 'scallion' })
read = () => { throw new Error('后续读取失败') }
await town.recover()
assert.equal(store.crossPending, false)
assert.deepEqual(writes.at(-1), mealWrite)
assert.equal(town.stale, true)
assert.equal(town.state.farm.trial.featured, null)
assert.equal(town.pending, null)
assert.equal(await town.recover(), false)
town.leave()
auth.revision++
assert.equal(town.state, null)
assert.equal(store.state, null)
const rotationId = 'scallion-lettuce'
const roll = { id: rotationId, plot: 1, day: home.day, servedDay: null }
function rotatedTown(served) {
  const rotation = { recipes: [{ ...roll, servedDay: served ? home.day : null }], featured: served ? rotationId : null }
  return { ...home, farm: { ...home.farm, trial: { ...trial, rotation } } }
}
read = () => answer(rotatedTown(false))
await town.enter()
write = () => { throw new ApiError('上菜回执断流', 503) }
await town.submit('trial-serve', { rotationId, day: home.day, farmRevision: home.farm.revision })
const firstServe = writes.at(-1)
assert.deepEqual(JSON.parse(firstServe.body), { rotationId, day: home.day, farmRevision: home.farm.revision, revision: home.revision })
town.leave()
await town.enter()
write = () => answer({ action: 'trial-serve', message: '已上菜', featured: 'scallion' })
read = () => answer(rotatedTown(true))
await town.recover()
assert.deepEqual(writes.at(-1), firstServe)
assert.equal(town.state.farm.trial.featured, rotationId)
assert.equal(town.pending, null)
town.leave()
auth.revision++
assert.equal(town.state, null)
console.log('试验田旧存档、18 条传承、挂牌、常客原键恢复和换号隔离验证通过')

read = () => answer(home)
await town.enter()
console.log('小镇地点互通、石桥边界、旧版兼容、个人外观、盖章和断线核对验证通过')
const dispatch = { farmRevision: 2, crop: 'scallion', total: 8, count: 3, car: '', day: home.day }
write = () => answer({ action: 'collect', message: '不是本次操作' })
await town.submit('dispatch', dispatch)
assert.equal(town.pending.action, 'dispatch')
const sent = writes.at(-1)
assert.equal(sent.path, '/api/v3/me/town/dispatch')
assert.deepEqual(JSON.parse(sent.body), { ...dispatch, revision: 4 })
town.leave()
read = () => answer(farm)
await store.enter()
assert.equal(store.crossPending, true)
assert.equal(await store.submit('sell', { crop: 'rice', count: 1, price: 25 }), false)
assert.equal(writes.at(-1), sent)
store.leave()
read = () => answer(home)
auth.accessToken = 'renewed'
await town.enter()
write = () => answer({ action: 'dispatch', message: '已发货' })
read = () => answer({ ...home, revision: 5, delivery: box })
await town.recover()
assert.deepEqual(writes.at(-1), sent)
assert.equal(town.state.delivery.total, 8)
assert.equal(store.crossPending, false)
read = () => answer(farm)
await store.enter()
write = () => { throw new ApiError('未知', 503) }
await store.submit('harvest', { plot: 0 })
assert.equal(town.crossPending, true)
assert.equal(await town.submit('collect', { day: home.day, farmRevision: 2 }), false)
assert.equal(town.pending, null)
auth.accessToken = null
assert.equal(store.pending, null)
assert.equal(town.crossPending, false)
assert.equal(town.state, null)
console.log('小镇手记、旧画页、单人和联名菜谱、收款时点及跨页核单验证通过')

const { decodePond, decodePondFriends, getPondFriends } = await import(pondApi)
const { useTownPond } = await import(await moduleFrom('src/stores/townPond.ts', {
  './townGame': storeBase, '@/api/v3-town-pond': pondApi,
}))
const pond = useTownPond()
const ferry = { nextWeek: now + 86400000, goals: [1, 2, 4], contributed: true, stage: 2, total: 3, thisWeek: 1 }
const light = { color: 'moon', car: '', carName: '' }
const memory = { color: 'sun', role: 'host', at: now, wish: 'wind' }
const pondState = {
  revision: 8, serverNow: now, nextDay: now + 3600000, visits: true, pattern: false,
  spots: ['willow', 'bridge', 'lotus'], dryMs: 60000, car: null, bank: 'lotus', placed: 'moon', stall: 'sun',
  lamps: [{ ...light, at: now }], memories: [memory], draft: null, ferry, contributions: 2,
}
const invite = { color: 'moon', wish: 'dream', ticket: 11, expiresAt: now + 86400000 }
const friend = { id: '3', name: '小满', placed: '', bank: 'willow', stall: '', wave: null, invite, canWave: true, canInvite: true }
const page = { items: [friend], more: false, page: 1 }
await checkLights({ lightsApi, pondState, decodePond, decodePondFriends, page, friend })
assert.deepEqual(decodePond({ ...pondState, wallet: 1 }), pondState)
const companion = { id: '17', name: '小禾', species: 'momota', busy: false, exploration: true, expression: false, seat: false }
const trailRun = { story: 'basket', route: 'track', petId: '17', steps: ['willow'], miss: '', clue: '水边有圆叶。', hint: '' }
const trailPage = { story: 'basket', route: 'track', petName: '小禾', steps: ['willow', 'lotus', 'pier'], at: now }
const trail = { pet: companion, active: trailRun, pages: [] }
const pondTrail = delta => decodePond({ ...pondState, trail: { ...trail, ...delta } }).trail
assert.deepEqual(pondTrail({}), trail)
assert.deepEqual(pondTrail({ active: null, pet: { ...companion, seat: true },
  pages: [{ ...trailPage, petId: '99' }] }).pages, [trailPage])
assert.equal(pondTrail({ pet: null, active: { ...trailRun, clue: null } }).active.clue, null)
assert.equal(pondTrail({ active: { ...trailRun, petId: '', route: 'ask' }, pet: null }).active.petId, '')
assert.equal(pondTrail({ active: { ...trailRun, miss: 'pier', hint: '朝荷丛走。' } }).active.hint, '朝荷丛走。')
assert.deepEqual(decodePondFriends({ ...page, items: [{ ...friend, trail, pet: companion }] }, 1, '3'), page)
for (const bad of [
  { pet: { ...companion, busy: true } }, { pet: null }, { pet: { ...companion, exploration: 1 } },
  { pet: { ...companion, seat: true } }, { active: { ...trailRun, route: 'ask' } },
  { active: { ...trailRun, petId: '18' } }, { active: { ...trailRun, story: 'letter' } },
  { active: { ...trailRun, steps: ['willow', 'willow'] } }, { active: { ...trailRun, steps: trailPage.steps } },
  { active: { ...trailRun, miss: 'willow', hint: '重复地点' } }, { active: { ...trailRun, hint: '错误提示' } },
  { pages: [trailPage, trailPage] }, { pages: [{ ...trailPage, story: 'rain' }] },
  { pages: [{ ...trailPage, steps: ['garden', 'lotus', 'pier'] }] }, { pages: [{ ...trailPage, steps: [] }] },
]) assert.throws(() => pondTrail(bad), ApiError)
const supperMenu = { route: 'table', round: 1, counts: { rice: 2, wheat: 2, radish: 2 } }
assert.deepEqual(decodePond({ ...pondState, supper: { ...supperMenu, plans: [] } }).supper, supperMenu)
assert.throws(() => decodePond({ ...pondState, supper: { ...supperMenu, route: 'unknown' } }), ApiError)
const previous = { ...light, readyAt: now, returned: false, offer: { active: false, name: '旧称' } }
assert.deepEqual(decodePond({ ...pondState, draft: previous }).draft.offer, { active: false })
for (const patch of [
  { draft: { ...previous, readyAt: now + 5 } }, { placed: 'sun' }, { car: { id: 'x' } },
  { spots: ['willow', 'willow', 'lotus'] }, { spots: [] }, { visits: 0 }, { stall: 'moon' },
  { ferry: { ...ferry, goals: [1, 2, 2] } }, { ferry: { ...ferry, total: 1 } }, { ferry: { ...ferry, thisWeek: 0 } },
  { memories: [memory, memory] }, { memories: [{ ...memory, role: 'guest' }] },
]) assert.throws(() => decodePond({ ...pondState, ...patch }), ApiError)
assert.deepEqual(decodePondFriends({ ...page, items: [{ ...friend, crops: [], balance: 2 }] }, 1, '3'), page)
for (const patch of [{ page: 2 }, { more: true }, { items: [] }, { items: [friend, friend] },
  { items: [{ ...friend, id: '1' }] }, { items: [{ ...friend, invite: { ...invite, wish: 'other' } }] },
  { items: [{ ...friend, invite: { ...invite, ticket: 0 } }] }]) {
  assert.throws(() => decodePondFriends({ ...page, ...patch }, 1, '3'), ApiError)
}
await assert.rejects(() => getPondFriends(0), ApiError)
await assert.rejects(() => getPondFriends(1, ''), ApiError)
await assert.rejects(() => getPondFriends(2, '3'), ApiError)
await assert.rejects(() => getPondFriends(1, '3&p=7'), ApiError)

// 池塘的未知回复只影响本章。不能借原灯笺再接一次，也不应拦住农场。
town.leave()
store.leave()
auth.accessToken = 'pond'
read = () => answer(pondState)
await pond.enter()
write = () => { throw new ApiError('回执中断', 0) }
const reply = { peerId: friend.id, ticket: invite.ticket }
await pond.submit('accept', reply)
const original = writes.at(-1)
assert.equal(original.path, '/api/v3/me/town/pond/accept')
assert.deepEqual(JSON.parse(original.body), { ...reply, revision: 8 })
reply.ticket++
pond.leave()
auth.accessToken = 'rotated'
assert.equal(store.crossPending || town.crossPending, false)
await pond.enter()
assert.equal(await pond.submit('decline', reply), false)
write = () => answer({ action: 'accept', message: '已挂灯' })
read = () => { throw new ApiError('暂时无法读取', 503) }
await pond.recover()
assert.deepEqual(writes.at(-1), original)
assert.equal(pond.pending, null)
assert.equal(pond.stale, true)
assert.equal(pond.notice, '已挂灯')
assert.equal(await pond.submit('accept', reply), false)
const length = writes.length
read = () => answer({ ...pondState, revision: 9 })
await pond.reload()
assert.equal(pond.state.revision, 9)
assert.equal(pond.notice, '')
assert.equal(writes.length, length)
// 同行出发只传宠物编号。网络中断后换页复用原请求，换账号时不再显示上一位玩家的线索。
read = () => answer({ ...pondState, revision: 10, trail: { ...trail, active: null } })
await pond.reload()
write = () => { throw new ApiError('网络断开', 0) }
const depart = { story: 'basket', route: 'track', petId: '17' }
await pond.submit('trail-start', depart)
const lostStart = writes.at(-1)
assert.equal(lostStart.path, '/api/v3/me/town/pond/trail-start')
assert.deepEqual(JSON.parse(lostStart.body), { ...depart, revision: 10 })
depart.petId = '18'
pond.leave()
auth.accessToken = 'renewed'
read = () => answer({ ...pondState, revision: 11, trail })
await pond.enter()
assert.equal(pond.blocked, true)
write = () => answer({ action: 'trail-start', message: '出发' })
await pond.recover()
assert.deepEqual(writes.at(-1), lostStart)
assert.deepEqual(pond.state.trail.active, trailRun)
// 点灯与池塘共用版本。写入未知时必须保留原请求，只有明确冲突且重读成功才可换局。
const lights = { active: { pattern: 'snake', color: 'mix', initial: '11001001' }, pages: [] }
read = () => answer({ ...pondState, revision: 12, lights })
await pond.reload()
write = () => { throw new ApiError('中断', 503) }
await pond.submit('light-finish', { switches: '00010010' })
const lostLight = writes.at(-1)
assert.equal(lostLight.path, '/api/v3/me/town/pond/light-finish')
assert.deepEqual(JSON.parse(lostLight.body), { revision: 12, switches: '00010010' })
pond.leave()
auth.accessToken = 'renewed-again'
await pond.enter()
assert.equal(await pond.submit('light-cancel'), false)
write = () => { throw new ApiError('尚未确认', 409, 'operation_outcome_unknown') }
await pond.recover()
assert.equal(pond.pending.key, lostLight.key)
write = () => { throw new ApiError('手记有变化', 409, 'pond_changed') }
read = () => { throw new Error('读取中断') }
await pond.recover()
assert.equal(pond.pending.key, lostLight.key)
read = () => answer({ ...pondState, revision: 13, lights })
await pond.recover()
assert.deepEqual(writes.at(-1), lostLight)
assert.equal(pond.pending, null)
assert.equal(pond.state.revision, 13)
assert.deepEqual(pond.state.lights, lights)
write = () => { throw new ApiError('未确认', 503) }
await pond.submit('light-cancel')
assert.ok(pond.pending)
const stale = Promise.withResolvers()
read = () => stale.promise
const loading = pond.reload()
auth.accessToken = null
stale.resolve(answer({ ...pondState, trail, lights }))
await loading
assert.equal(pond.state, null)
assert.equal(pond.notice, '')
assert.equal(pond.pending, null)
console.log('池塘手记、互关来访、灯笺恢复与共建进度验证通过')

const nursery = await checkNursery({ farm, home, pondState, decodeFarm, decodeTown, decodePond, ApiError,
  crops: await import(mixApi), labels: await import(nurseryApi), utils: await import(nurseryUtils) })
await checkNurseryCommands({ ...nursery, auth, store, game: town, ApiError })
