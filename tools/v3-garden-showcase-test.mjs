import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { JSDOM } from 'jsdom'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>')
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'ShadowRoot', 'Document', 'SVGElement', 'Node']) globalThis[key] = window[key]
const { createApp, nextTick, reactive, ref } = await import('vue')
registerHooks({ resolve(path, context, next) {
  return path === '@/components/cultivation/cultivation.css' ? { url: moduleUrl(''), shortCircuit: true } : next(path, context)
} })
const source = await moduleFrom('src/api/garden-showcase.ts', { './http': moduleUrl('export class ApiError extends Error {}') })
const { decodeSect, sectStages, decodeGarage } = await import(source)
const sect = decodeSect({
  guild: { id: '201', name: '沧浪', theme: 1, members: 2 }, total: 9970, mine: 0, title: '',
  projects: [{ id: 'gate', name: '山门', price: 10000 }, { id: 'hall', name: '大殿', price: 30000 }],
})
const garage = decodeGarage({
  joined: true, plate: '', owned: ['custom'], equipped: {},
  catalog: [{ id: 'custom', slot: 'plate', name: '专属车牌', price: 6666 }, { id: 'legend', slot: 'car', name: '星潮 X', price: 58888 }],
})
assert.throws(() => decodeSect({ ...sect, mine: 9980 }))
assert.throws(() => decodeSect({ ...sect, guild: null }))
assert.throws(() => decodeGarage({ ...garage, equipped: { car: 'legend' } }))
assert.throws(() => decodeGarage({ ...garage, equipped: { plate: 'custom' } }))
assert.throws(() => decodeGarage({ ...garage, plate: '违规字符' }))
assert.deepEqual(sectStages({ ...sect, total: 10000 }).map(p => [p.current, p.remaining]), [[false, 0], [true, 30000]])

const writes = []
const store = reactive({ identity: '1', wallet: { balance: 60000 }, sect, garage, pending: null,
  submit(action, input) { writes.push([action, input]); return { action } } })
globalThis.fixture = { store, confirming: ref(false), submit: (_, __, ...args) => store.submit(...args) }
const aliases = {
  '@/api/garden-showcase': source,
  './WalletActions': moduleUrl('export const useGardenAction = () => globalThis.fixture, coins = String'),
}
const file = name => 'src/components/garden/' + name + '.vue'
aliases['./SectVista.vue'] = await moduleFrom(file('SectVista'), aliases)
aliases['./GarageScene.vue'] = await moduleFrom(file('GarageScene'), aliases)
async function mount(name, props) {
  const app = createApp((await import(await moduleFrom(file(name), aliases))).default, props)
  app.component('RouterLink', { template: '<a><slot /></a>' })
  app.mount('#app')
  return app
}
const find = selector => document.querySelector(selector)
async function type(text) {
  find('input').value = text
  find('input').dispatchEvent(new window.Event('input'))
  await nextTick()
}
async function submit() {
  find('form').dispatchEvent(new window.Event('submit', { cancelable: true }))
  await nextTick()
}

const sectApp = await mount('SectPanel')
for (const amount of ['0', '31', '3.5', '-2', '1e1']) {
  await type(amount)
  await submit()
  assert.equal(writes.length, 0)
}
await type('30')
await submit()
assert.deepEqual(writes.pop(), ['sect-donate', { guildId: '201', project: 'gate', amount: 30 }])
await type('20')
store.sect.total = 10000
await nextTick()
assert.equal(find('input').value, '')
assert.equal(find('progress').max, 30000)
store.sect.total = 40000
await nextTick()
assert.equal(find('form'), null)
sectApp.unmount()

const garageApp = await mount('GaragePanel')
find('.garage-items button:last-child').click()
await nextTick()
assert.ok(find('.garage-scene.legend'))
assert.equal(writes.length, 0)
await submit()
assert.deepEqual(writes.pop(), ['garage-buy', { item: 'legend', price: 58888 }])
find('.garage-items button').click()
await nextTick()
await type('AB')
await submit()
assert.equal(writes.length, 0)
await type('abc123')
await submit()
assert.deepEqual(writes.pop(), ['garage-equip', { item: 'custom', enabled: true, plate: 'ABC123' }])
store.garage.plate = 'ABC123'
store.garage.equipped.plate = 'custom'
await nextTick()
find('.garage-items button').click()
store.pending = { action: 'garage-buy' }
await nextTick()
await submit()
assert.equal(writes.length, 0)
store.pending = null
await submit()
assert.deepEqual(writes.pop(), ['garage-equip', { item: 'custom', enabled: false }])
garageApp.unmount()

const reads = []
globalThis.auth = reactive({ isLoggedIn: true, accessToken: 'token', account: { oId: '1' } })
globalThis.load = () => new Promise(resolve => reads.push(resolve))
aliases['@/api/http'] = moduleUrl('export const getAuthContextVersion = () => 1')
aliases['@/stores/auth'] = moduleUrl('export const useAuthStore = () => globalThis.auth')
aliases['@/api/v3-garden'] = moduleUrl('export const getGarden = globalThis.load')
const link = await mount('ShowcaseLink', { section: 'garage' })
assert.equal(reads.length, 0)
find('details').open = true
find('details').dispatchEvent(new window.Event('toggle'))
globalThis.auth.account.oId = '2'
assert.equal(reads.length, 2)
reads[1]({ ...garage, equipped: {}, plate: '' })
await Promise.resolve()
reads[0](garage)
await Promise.resolve()
await nextTick()
assert.ok(find('.garage-scene'))
assert.ok(!find('.garage-scene').getAttribute('aria-label').includes('ABC123'))
link.unmount()
window.close()
console.log('PASS 宗门营造进度、捐献限额、车库试装与报价、装卸和换号隔离')
