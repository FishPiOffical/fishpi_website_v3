import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { mock } from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import { JSDOM } from 'jsdom'
import ts from 'typescript'

const { window } = new JSDOM('<div id="app"></div>', { pretendToBeVisual: true })
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, nextTick, reactive } = await import('vue')
const { createPinia } = await import('pinia')
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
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
  export const writeCultivation = () => globalThis.stationTest.write()
  export const profileOperationKey = () => 'test-key'
  export const usePageSeo = () => {}
`)
const { ApiError } = await import(api)
const components = moduleUrl('export default { inheritAttrs: false, render: () => null }')
async function moduleFrom(file, aliases) {
  let source = await readFile(file, 'utf8')
  if (file.endsWith('.vue')) {
    const { descriptor } = parse(source, { filename: file })
    source = compileScript(descriptor, { id: 'station-refresh', inlineTemplate: true }).content
  }
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  return moduleUrl(outputText.replaceAll('import.meta.env.SSR', 'false').replace(
    /from (['"])([^'"]+)\1/g, (_, quote, path) => 'from ' + quote
      + (aliases[path] ?? (path.endsWith('.vue') ? components : import.meta.resolve(path))) + quote,
  ))
}
const storeModule = await moduleFrom('src/stores/cultivation.ts', {
  './auth': api, '@/api/http': api, '@/api/v3-cultivation': api, '@/api/v3-profile': api,
})
const { useCultivationStore } = await import(storeModule)
const journeyPanel = await moduleFrom('src/components/cultivation/JourneyPanel.vue', {
  '@/utils/time': new URL('../src/utils/time.ts', import.meta.url).href,
})
const { default: View } = await import(await moduleFrom('src/views/CultivationView.vue', {
  '@/stores/cultivation': storeModule, '@/stores/auth': api, '@/composables/usePageSeo': api,
  '@/components/cultivation/JourneyPanel.vue': journeyPanel,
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
    realm: 1, gear: { equipped: {}, owned: [] }, world: { region: 1, monsters: [], fusion: {} }, trial: {}, recent: [],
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
  const button = [...document.querySelectorAll('nav button')].find(b => b.textContent === tab)
  assert.ok(button, '缺少标签 ' + tab)
  button.click()
  await flush()
}
app.mount('#app')
try {
  await flush()
  await choose('山海驿站')
  let previous = calls
  incoming = [{ ticket: 'guest', fromName: '林舟', toName: '阿云', region: 1, route: 'foot', expiresAt: Date.now() + 18000 }]
  await advance(14000)
  assert.equal(calls, previous, '无邀请时也应等待正常的轮询间隔')
  await advance(2000)
  assert.equal(calls, ++previous)
  assert.equal(game.state.journey.incoming.length, 1, '已有页面无需操作即可发现新邀请')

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
  fixtures.write = () => { writes++; return '原操作已确认' }
  await game.retry()
  await flush()
  assert.equal(game.pending, null)
  assert.equal(calls, ++previous)

  failStatus = 403
  await advance(16000)
  assert.equal(calls, ++previous)
  assert.equal(game.state, null, '失去权限必须清理旧邀请与本人状态')
  await advance(60000)
  assert.equal(calls, previous, '权限错误不自动重试')
  failStatus = 0
  document.querySelector('[role=alert] button').click()
  await flush()
  assert.ok(game.state)

  const stationStatus = () => document.querySelector('.cult-split section [role="status"]').textContent.trim()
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
  await pollTrip(nextInvite, null)
  assert.equal(stationStatus(), '', '新邀请替换上次答复')
  await pollTrip(null, { ...response, ticket: nextInvite.ticket, status: 'declined' })
  assert.match(stationStatus(), /望潮婉拒了你的同行邀请（云栖山 · 古道步行）/)
  assert.doesNotMatch(stationStatus(), /接受了|新画页|已结束/)

  await pollTrip({ ...invitation, ticket: 'legacy' }, undefined)
  await pollTrip(null, undefined)
  assert.match(stationStatus(), /同行邀请已结束/, '旧服务没有答复字段，只能确认结束')
  assert.doesNotMatch(stationStatus(), /接受了|婉拒了/)
  const newRoute = { ticket: 'first-cart', route: 'cart' }
  await pollTrip({ ...invitation, ...newRoute }, null)
  await pollTrip(null, { ...response, ...newRoute, status: 'accepted' }, [firstPage, { ...firstPage, route: 'cart', story: '驿车初游' }])
  assert.match(stationStatus(), /接受了你的同行邀请.*已收录新画页/s, '首次应邀也提示新画页')
} finally {
  app.unmount()
  const atUnmount = calls
  try {
    await visible(true)
    await advance(60000)
    assert.equal(calls, atUnmount, '卸载后清除计时器和可见性监听')
  } finally {
    mock.timers.reset()
    window.close()
    delete globalThis.stationTest
  }
}
console.log('PASS 驿站自动刷新、到期与读错恢复、重游接受和婉拒、重进与旧服务兼容')
