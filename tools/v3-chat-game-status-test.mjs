import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import ts from 'typescript'
import { createPinia } from 'pinia'
import { reactive } from 'vue'

const moduleURL = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
async function compile(path, aliases) {
  const source = (await readFile(path, 'utf8')).replaceAll('import.meta.env.SSR', 'false')
  let js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
  for (const [name, value] of Object.entries(aliases)) {
    js = js.replaceAll(`from '${name}'`, `from '${value}'`).replaceAll(`import('${name}')`, `import('${value}')`)
  }
  return moduleURL(js)
}
const calls = []
const auth = reactive({ accessToken: 'one', account: { oId: '1' }, isLoggedIn: true })
let context = 1
function success(ids) {
  return { code: 0, data: { list: ids.filter(id => id !== '2').map(userId => ({ userId, parkingFree: false, partner: { full: true, displayValue: '102010000' } })) } }
}
let reply = success, preferenceReply
globalThis.__chatGames = {
  auth, version: () => context, request(path, options) {
    if (path === '/api/v3/me/settings/chat-game-display') return preferenceReply(options)
    const ids = new URL(path, 'https://example.test').searchParams.get('userIds').split(',')
    calls.push(ids)
    return reply(ids)
  },
}
globalThis.document = Object.assign(new EventTarget(), { hidden: false })
const http = moduleURL('export class ApiError extends Error {constructor(message,status,code){super(message);this.status=status;this.code=code}} export const getAuthContextVersion=globalThis.__chatGames.version,request=globalThis.__chatGames.request')
const cultivation = await compile('src/api/v3-cultivation.ts', { './http': http })
const messages = await compile('src/api/v3-chat-messages.ts', {
  './http': http, './v3-reactions': await compile('src/api/v3-reactions.ts', { './http': http }),
  '@/utils/chatAppearance': moduleURL("export const chatAppearanceSnapshot=()=>({}),NIGHT_SAKURA='night-sakura',redPacketSkin=()=>undefined"),
})
const api = await compile('src/api/v3-chat-game-status.ts', { './http': http, './v3-cultivation': cultivation, './v3-chat-messages': messages })
const { readChatGameStatuses, resolveChatGameDisplay: badge } = await import(api)
const { useChatGameStatusStore } = await import(await compile('src/stores/chatGameStatus.ts', {
  pinia: import.meta.resolve('pinia'), vue: import.meta.resolve('vue'), '@/api/http': http,
  '@/api/v3-chat-game-status': api, './auth': moduleURL('export const useAuthStore=()=>globalThis.__chatGames.auth'),
}))
const store = useChatGameStatusStore(createPinia())
async function until(check) {
  for (let i = 0; i < 200; i++) { if (check()) return; await wait(10) }
  assert.fail('等待游戏状态更新超时')
}
try {
  const off = Array.from({ length: 52 }, (_, i) => store.subscribe(String(i + 1)))
  const offAgain = store.subscribe('1')
  await until(() => store.entry('52')?.status)
  assert.deepEqual(calls.map(batch => batch.length), [50, 2])
  assert.equal(store.entry('2').status, null)
  assert.equal(store.entry('1').status.parkingFree, false)
  assert.equal(store.entry('1').status.cultivation, undefined)
  assert.equal(store.entry('1').status.partner.displayValue, '102010000')
  offAgain()
  auth.accessToken = 'rotated'
  await wait(60)
  assert.equal(calls.length, 2)
  for (const unsubscribe of off) unsubscribe()
  let finish
  const releases = ['75', '76'].map(id => store.subscribe(id))
  reply = () => new Promise(resolve => { finish = resolve })
  await until(() => finish)
  store.invalidate('75')
  reply = () => ({ code: 0, data: { list: [{ userId: '75', gameDisplay: 'parking', parkingFree: true }] } })
  finish(success(['75', '76']))
  await until(() => store.entry('75')?.status?.gameDisplay === 'parking')
  assert.equal(store.entry('75').status.parkingFree, true)
  assert.equal(store.entry('76').status.parkingFree, false)
  assert.deepEqual(calls.at(-1), ['75'])
  releases.forEach(release => release())
  finish = undefined
  reply = () => new Promise(resolve => { finish = resolve })
  const unsub = store.subscribe('53')
  await until(() => finish)
  document.hidden = true
  context++
  auth.account = { oId: '2' }
  finish(success(['53']))
  await wait(60)
  assert.equal(store.entry('53'), undefined)
  assert.equal(store.entry('1'), undefined)
  reply = () => { throw Error('读取失败') }
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  await until(() => store.entry('53')?.error)
  reply = success
  store.retry('53')
  await until(() => store.entry('53')?.status)
  unsub()
  const { ApiError } = await import(http)
  reply = () => { throw new ApiError('旧服务没有接口', 404, 'not_found') }
  const requestsBefore404 = calls.length
  const offOld = Array.from({ length: 60 }, (_, i) => store.subscribe(String(i + 100)))
  await until(() => store.entry('159')?.error)
  const offNew = store.subscribe('160')
  await wait(120)
  assert.equal(calls.length, requestsBefore404 + 1)
  offNew()
  offOld.forEach(release => release())
  const face = { shape:'oval', skin:'fair', hair:'braid', eyes:'calm', hairColor:'#915da6', irisColor:'#387879' }
  const card = { realm:1, ascended:false, realmName:'筑基', stageName:'筑基中期二重', activity:'hunt',
    look:{ robe:true, hat:false, basket:false, sword:false, outfit:'bamboo-traveler', face },
    region:0, mapName:'青竹谷', companion:{ species:'hexiaotun', name:'阿荷' }, relic:'mist-bell', dyeColor:'#548273' }
  reply = () => ({ code:0, data:{ list:[{ userId:'3', cultivation:{ ...card, inventory:['private'], companion:{ ...card.companion, petId:'private' } } }] } })
  assert.deepEqual((await readChatGameStatuses(['3'])).get('3'), { cultivation:card })
  reply = () => ({ code:0, data:{ list:[
    {userId:'3', cultivation:{ ...card, portraitVariant:'female' }},
    {userId:'4', cultivation:{ ...card, portraitVariant:'future' }},
    {userId:'5', cultivation:card},
  ] } })
  const portraits = await readChatGameStatuses(['3','4','5'])
  assert.deepEqual(portraits.get('3').cultivation, { ...card, portraitVariant:'female' })
  assert.deepEqual(portraits.get('4').cultivation, card)
  assert.deepEqual(portraits.get('5').cultivation, card)
  const oldPet = { name:'发言时的宠物', state:'idle', level:4, speciesId:'paixiaoyu' }
  const pet = { name:'现在的宠物', state:'course', level:12, speciesId:'hexiaotun', petId:'82' }
  const games = { cultivation:card, parkingFree:false, partner:{ full:true, displayValue:'108000' } }
  assert.equal(badge(undefined, oldPet), undefined)
  assert.equal(badge(null, oldPet)?.label, '发言时的宠物 · Lv.4')
  assert.equal(badge(games, oldPet)?.label, '修仙 · 筑基中期二重')
  assert.equal(badge({ parkingFree:false, partner:games.partner }, oldPet)?.kind, 'pet')
  assert.equal(badge({ parkingFree:false, partner:games.partner })?.label, '车位 · 已占用')
  for (const gameDisplay of ['pet', 'cultivation', 'parking', 'partner']) {
    reply = () => ({ code:0, data:{ list:[{ userId:'3', gameDisplay, petStatus:{...pet, private:'secret'}, ...games }] } })
    const current = (await readChatGameStatuses(['3'])).get('3')
    assert.equal(badge(current, oldPet)?.kind, gameDisplay)
    assert.deepEqual(current.petStatus, gameDisplay === 'pet' ? pet : undefined)
    assert.equal(badge({ gameDisplay }, oldPet), undefined)
  }
  assert.equal(badge({ gameDisplay:'pet', petStatus:pet }, oldPet)?.petId, '82')
  assert.equal(badge({ gameDisplay:'partner', ...games })?.label, '搭子 · 已满价')
  for (const invalid of [{gameDisplay:'future'}, {gameDisplay:'pet', petStatus:{...pet, petId:'invalid'}}]) {
    reply = () => ({ code:0, data:{ list:[{ userId:'3', ...invalid }, { userId:'4', gameDisplay:'parking', parkingFree:false }] } })
    const rows = await readChatGameStatuses(['3','4','5'])
    assert.equal(rows.has('3'), true)
    assert.equal(badge(rows.get('3'), oldPet), undefined)
    assert.equal(badge(rows.get('4'), oldPet)?.label, '车位 · 已占用')
    assert.equal(rows.has('5'), false)
  }
  for (const future of [{ region:9 }, { activity:'other' }, { look:{} }, { dyeColor:'url(image)' }]) {
    reply = () => ({ code:0, data:{ list:[{ userId:'3', cultivation:{ ...card, ...future }, parkingFree:false }, { userId:'4', cultivation:card }] } })
    const statuses = await readChatGameStatuses(['3','4'])
    assert.deepEqual(statuses.get('3'), { parkingFree:false })
    assert.deepEqual(statuses.get('4')?.cultivation, card)
  }
  for (const faulty of [[{ userId: '4' }], [{ userId: '3', parkingFree: 'false' }], [{ userId: '3' }, { userId: '3' }]]) {
    reply = () => ({ code: 0, data: { list: faulty } })
    await assert.rejects(readChatGameStatuses(['3']), /数据格式异常/)
  }
  console.log('PASS 修仙外观、同行宠、仅有修仙的作者与旧游园响应；批量分片、重复订阅、换号隔离、刷新及响应边界')
} finally {
  store.$dispose()
}

const settingsApi = await compile('src/api/v3-chat-game-display.ts', { './http': http, './v3-chat-game-status': api })
const invalidated = []
globalThis.__chatGames.invalidate = id => invalidated.push(id)
const { useChatGameDisplaySetting } = await import(await compile('src/stores/chatGameDisplaySetting.ts', {
  pinia: import.meta.resolve('pinia'), vue: import.meta.resolve('vue'), '@/api/http': http,
  './auth': moduleURL('export const useAuthStore=()=>globalThis.__chatGames.auth'),
  './chatGameStatus': moduleURL('export const useChatGameStatusStore=()=>({invalidate:globalThis.__chatGames.invalidate})'),
  '@/api/v3-profile': moduleURL('export const profileOperationKey=()=>crypto.randomUUID()'),
  '@/api/v3-chat-game-display': settingsApi,
}))
const setting = useChatGameDisplaySetting(createPinia())
try {
  const writes = []
  let saved, dropReceipt = true, failRead = false
  preferenceReply = async options => {
    if (options.method === 'PUT') {
      writes.push(options)
      saved = JSON.parse(options.body).gameDisplay
      if (dropReceipt) throw Error('保存后断流')
    } else if (failRead) throw Error('读取失败')
    return { code: 0, data: { gameDisplay: saved } }
  }
  await setting.load()
  await setting.save('parking')
  assert.equal(setting.pending.gameDisplay, 'parking')
  auth.accessToken = 'refreshed'
  await setting.load()
  await setting.save('partner')
  assert.equal(writes.length, 1)
  dropReceipt = false
  failRead = true
  await setting.save('parking')
  assert.equal(writes[0].headers['Idempotency-Key'], writes[1].headers['Idempotency-Key'])
  assert.equal(setting.pending, undefined)
  assert.equal(setting.current, undefined)
  assert.deepEqual(invalidated, [auth.account.oId])
  failRead = false
  await setting.load()
  assert.equal(setting.current.gameDisplay, 'parking')
  assert.equal(writes.length, 2)
  let finish
  preferenceReply = () => new Promise(resolve => { finish = resolve })
  const reading = setting.load()
  context++
  auth.account = { oId: '3' }
  finish({ code: 0, data: { gameDisplay: 'parking' } })
  await reading
  assert.equal(setting.current, undefined)
  preferenceReply = () => ({ code: 0, data: { gameDisplay: 'unknown' } })
  await setting.load()
  assert.equal(setting.current, undefined)
  assert.match(setting.error, /无法识别/)
  console.log('PASS 本人游戏展示同键恢复、令牌轮换、换号隔离和回执后只读刷新')
} finally {
  setting.$dispose()
}
