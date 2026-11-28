import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>')
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, nextTick } = await import('vue')
const { createPinia } = await import('pinia')
const view = name => 'src/components/cultivation/' + name
const attrs = { slot: 'weapon', source: 'craft', minRealm: 0, requires: '', technique: '', price: 0, revision: 0 }
const sword = { ...attrs, id: 'bamboo-sword', name: '青竹飞剑', description: '同阶手动出招增伤 10%。' }
const robe = { ...attrs, slot: 'robe', id: 'linen-robe', name: '素纹法衣', description: '同阶减少反击伤害。' }
const tide = { ...attrs, id: 'tide-sword', name: '潮生剑', technique: 'tide-sword', source: 'points',
  price: 512, revision: 1, description: '普通属性同青竹飞剑。激活后第三次有效出招追加剑气伤害。' }
const catalog = { gear: { items: [sword, robe, tide], herb: 12, beast: 8, feeUnits: 4 }, journey: { seeds: [] },
  realms: [{ id: 0, name: '炼气', herbName: '青竹', beastName: '狼牙', stoneRate: 100 },
    { id: 1, name: '筑基', herbName: '卧云芝', beastName: '云纹灵骨', stoneRate: 200 }], world: { regions: [] } }
const player = { realm: 1, stones: 800, materials: [{ realm: 0, herb: 10, beast: 7, legacyMain: 2 }],
  gear: { owned: [{ id: robe.id, realm: 0 }], equipped: { weapon: '', robe: robe.id, relic: '', outfit: '', dye: '' },
    points: 900, active: '', paperDoll: null } }
const writes = []
let receipt, keyNumber = 0
globalThis.equipmentFixture = {
  player: () => structuredClone(player), catalog: () => structuredClone(catalog), key: () => 'test-' + ++keyNumber,
  write(input, key) { writes.push({ input, key }); receipt = Promise.withResolvers(); return receipt.promise },
}
const api = moduleUrl(`
  export class ApiError extends Error {}
  export const getAuthContextVersion = () => 1
  export const useAuthStore = () => ({ account: { oId: 'owner' }, accessToken: 'test', isLoggedIn: true })
  export const { key: profileOperationKey, catalog: readCultivationCatalog, player: readCultivation,
    write: writeCultivationReceipt } = globalThis.equipmentFixture
  export const readCultivationSpar = () => { throw new Error('选试用器物不能自行发起试打') }
`)
const { useCultivationStore } = await import(await moduleFrom('src/stores/cultivation.ts', {
  '@/api/http': api, '@/api/v3-profile': api, '@/api/v3-cultivation': api, './auth': api,
}))
const materials = await moduleFrom(view('materialDescription.ts'))
const details = await moduleFrom(view('gearDetails.ts'), { './materialDescription': materials })
const mirror = await moduleFrom(view('GearFittingMirror.vue'), {
  './itemArt': await moduleFrom(view('itemArt.ts')), './paperDoll': await moduleFrom(view('paperDoll.ts')),
})
const panel = (await import(await moduleFrom(view('EquipmentPanel.vue'), {
  './WorkshopTabs.vue': await moduleFrom(view('WorkshopTabs.vue')),
  './gearDetails': details, './GearFittingMirror.vue': mirror, './materialDescription': materials,
  './SparPanel.vue': await moduleFrom(view('SparPanel.vue'), { '@/api/v3-cultivation': api, './gearDetails': details }),
}))).default
const pinia = createPinia(), game = useCultivationStore(pinia)
await game.load()
const app = createApp({ render: () => h(panel, { catalog: game.catalog, player: game.state,
  locked: game.busy || !!game.pending || game.loading, onCommand: game.submit }) })
app.use(pinia)
app.mount('#app')
const button = name => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === name)
const click = async el => { assert.ok(el); el.click(); await nextTick() }
const tile = name => document.querySelector('.item-rack [data-item-name="' + name + '"]')
const preview = () => document.querySelector('.gear-mirror')?.dataset.preview
const slots = () => document.querySelector('.equipped-slots').textContent
const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const save = async () => { receipt.resolve({ message: '已确认' }); await settle(); assert.equal(game.pending, null) }
async function pressTwice(name, input) {
  const count = writes.length, el = button(name)
  assert.ok(el && !el.disabled, name)
  el.click()
  el.click()
  await nextTick()
  assert.equal(writes.length, count + 1, '同一轮点击只产生一个请求')
  assert.deepEqual(writes.at(-1).input, input)
  assert.ok(writes.at(-1).key)
}

try {
  assert.equal(preview(), sword.id)
  assert.match(slots(), /素纹法衣/)
  await click(tile(sword.name)); assert.equal(preview(), sword.id)
  assert.doesNotMatch(slots(), /青竹飞剑/)
  await click(tile(tide.name)); assert.equal(preview(), tide.id)
  await click(button('取消选择')); assert.equal(preview(), undefined)
  await click(tile(tide.name)); await click(button('去试剑台试打'))
  assert.equal(document.querySelector('[aria-label="试剑配置"] select[name=item]').value, tide.id)
  await click(button('积分坊市')); assert.equal(preview(), undefined)
  await click(tile(tide.name)); await click(button('兑换 · 512 积分'))
  const oldForm = document.querySelector('form[aria-label="确认积分兑换"]')
  assert.ok(oldForm)
  tide.price = 600; tide.revision = 2
  game.catalog = structuredClone(catalog); await nextTick()
  assert.equal(document.querySelector('form[aria-label="确认积分兑换"]'), null)
  oldForm.dispatchEvent(new window.Event('submit', { cancelable: true }))
  assert.equal(writes.length, 0, '看装备、试穿、切换与失效的旧报价均不写')
  await click(button('兑换 · 600 积分'))
  await pressTwice('确认支付 600 积分', { action: 'gear-buy', item: tide.id, revision: 2, price: 600 })
  player.gear.owned.push({ id: tide.id, realm: 0 }); player.gear.points = 300
  await save()
  assert.equal(button('兑换 · 600 积分'), undefined, '已拥有的永久物品不能再买')
  await click(button('器室')); await click(tile(sword.name))
  assert.equal(button('打造筑基阶青竹飞剑').disabled, true, '缺该境库存不可打造')
  const realm = document.querySelector('.bench-controls select')
  realm.value = '0'; realm.dispatchEvent(new window.Event('change')); await nextTick()
  assert.equal(button('打造炼气阶青竹飞剑').disabled, true, '旧主材不能重复抵扣两种材料')
  assert.match(tile(sword.name).getAttribute('aria-description'), /旧主材可抵 2 份.*仍缺 1 份/)
  player.materials[0].legacyMain = 3
  await game.load(); await nextTick()
  await pressTwice('打造炼气阶青竹飞剑', { action: 'gear-forge', item: sword.id, realm: 0 })
  player.gear.owned.push({ id: sword.id, realm: 0 }); await save()
  assert.equal(button('重铸筑基阶青竹飞剑').disabled, true)
  player.materials.push({ realm: 1, herb: 12, beast: 8, legacyMain: 0 }); player.stones = 799
  await game.load(); await nextTick()
  assert.equal(button('重铸筑基阶青竹飞剑').disabled, true, '重铸须支付目标境阶的灵石')
  player.stones = 800; await game.load(); await nextTick()
  await pressTwice('重铸筑基阶青竹飞剑', { action: 'gear-reforge', item: sword.id, realm: 1 })
  player.gear.owned.find(i => i.id === sword.id).realm = 1; await save()
  assert.match(document.querySelector('.bench-actions').textContent, /已达最高境阶/)
  await pressTwice('装备青竹飞剑', { action: 'gear-equip', slot: 'weapon', item: sword.id })
  receipt.reject(new Error('确认中断')); await settle()
  const original = writes.at(-1)
  assert.equal(button('装备青竹飞剑').disabled, true)
  assert.doesNotMatch(slots(), /青竹飞剑/, '回读前仍展示服务端的装备')
  const retry = game.retry()
  assert.deepEqual(writes.at(-1), original, '人工核对沿用同一命令及幂等键')
  player.gear.equipped.weapon = sword.id
  await save(); await retry
  assert.match(slots(), /青竹飞剑/)
  assert.equal(button('卸下青竹飞剑').disabled, false)
  assert.equal(writes.length, 5)
  assert.equal(new Set(writes.map(row => row.key)).size, 4)
  catalog.gear.marks = [{ id: 'edge', name: '破锋', slot: 'weapon', description: '每三击追加伤害', realm: 0, cost: { grit: 2, marrow: 1 } }]
  game.catalog = structuredClone(catalog); await nextTick()
  assert.ok(button('材料不足').disabled)
  player.materials[0].reagents = { grit: 2, marrow: 1 }
  await game.load(); await nextTick()
  await pressTwice('消耗材料刻纹', { action: 'gear-engrave', item: sword.id, mark: 'edge' })
  player.gear.owned.find(i => i.id === sword.id).mark = 'edge'
  await save()
  assert.equal(button('消耗材料刻纹'), undefined)
  await click(button('试打刻纹前后'))
  assert.equal(button('破锋 · 刻纹前后').getAttribute('aria-pressed'), 'true')
  assert.equal(document.querySelector('[name=target]').value, 'elite')
  const bambooCrown = { ...attrs, slot: 'crown', id: 'bamboo-crown', name: '青竹冠', description: '首击追加伤害' }
  const stoneCrown = { ...bambooCrown, id: 'stone-crown', name: '凝岩冠', description: '首次反击减伤' }
  catalog.gear.items.push(bambooCrown, stoneCrown)
  Object.assign(player.gear.equipped, { crown: bambooCrown.id, bracer: '', boots: '' })
  player.gear.owned.push({ id: bambooCrown.id, realm: 0 }, { id: stoneCrown.id, realm: 0 })
  game.catalog = structuredClone(catalog); await game.load(); await nextTick()
  await click(button('器室'))
  assert.equal(document.querySelectorAll('.gear-socket').length, 6)
  await click(document.querySelector('[data-slot=crown]'))
  assert.equal(tile(sword.name), null)
  assert.ok(tile(stoneCrown.name))
  await click(tile(stoneCrown.name))
  await pressTwice('换上凝岩冠', { action: 'gear-equip', slot: 'crown', item: 'stone-crown' })
  assert.match(document.querySelector('[data-slot=crown]').textContent, /青竹冠/)
  player.gear.equipped.crown = stoneCrown.id
  await save()
  assert.match(document.querySelector('[data-slot=crown]').textContent, /凝岩冠/)
  assert.match(document.querySelector('[data-slot=weapon]').textContent, /青竹飞剑/)
  button('器室').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await nextTick()
  assert.equal(document.activeElement, button('积分坊市'))
  assert.equal(button('积分坊市').getAttribute('aria-selected'), 'true')
} finally {
  app.unmount()
  delete globalThis.equipmentFixture
}
console.log('PASS 炼器坊试穿、装配回读、试剑候选、改价确认、跨境用料与同键恢复')
