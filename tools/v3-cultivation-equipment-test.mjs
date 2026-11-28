import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { equipmentPanelModule, moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>')
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, nextTick, shallowRef } = await import('vue')
const { createPinia } = await import('pinia')
const attrs = { slot: 'weapon', source: 'craft', minRealm: 0, requires: '', technique: '', price: 0, revision: 0 }
const sword = { ...attrs, id: 'bamboo-sword', name: '青竹飞剑', description: '同阶手动出招增伤 10%。' }
const robe = { ...attrs, slot: 'robe', id: 'linen-robe', name: '素纹法衣', description: '同阶减少反击伤害。' }
const tide = { ...attrs, id: 'tide-sword', name: '潮生剑', technique: 'tide-sword', source: 'points',
  price: 512, revision: 1, description: '普通属性同青竹飞剑。激活后第三次有效出招追加剑气伤害。' }
const fisher = { ...attrs, slot: 'outfit', id: 'fisher', name: '烟波钓客', source: 'points', price: 896, revision: 1, description: '斗笠和蓑衣' }
const catalog = { gear: { items: [sword, robe, tide, fisher], herb: 12, beast: 8, feeUnits: 4 }, journey: { seeds: [] },
  petSpecialties: [{ species: 'fish', speciesName: '派小鱼' }],
  realms: [{ id: 0, name: '炼气', herbName: '青竹', beastName: '狼牙', stoneRate: 100 },
    { id: 1, name: '筑基', herbName: '卧云芝', beastName: '云纹灵骨', stoneRate: 200 }], world: { regions: [] } }
const player = { realm: 1, stones: 800, inventory: [], world: { companion: null }, materials: [{ realm: 0, herb: 10, beast: 7, legacyMain: 2 }],
  gear: { owned: [{ id: robe.id, realm: 0 }], equipped: { weapon: '', robe: robe.id, relic: '', outfit: '', dye: '' },
    points: 900, active: '', paperDoll: null } }
const writes = [], sparReads = []
let receipt, keyNumber = 0
globalThis.equipmentFixture = {
  player: () => structuredClone(player), catalog: () => structuredClone(catalog), key: () => 'test-' + ++keyNumber,
  write(input, key) { writes.push({ input, key }); receipt = Promise.withResolvers(); return receipt.promise },
  spar(...args) { sparReads.push(args); throw new Error('预览不应自行发起试打') },
}
const api = moduleUrl(`
  export class ApiError extends Error {}
  export const getAuthContextVersion = () => 1
  export const useAuthStore = () => ({ account: { oId: 'owner' }, accessToken: 'test', isLoggedIn: true })
  export const { key: profileOperationKey, catalog: readCultivationCatalog, player: readCultivation,
    write: writeCultivationReceipt } = globalThis.equipmentFixture
  export const { spar: readCultivationSpar, spar: readCultivationPetSpar, spar: readCultivationMyPetSpar } = globalThis.equipmentFixture
`)
const { useCultivationStore } = await import(await moduleFrom('src/stores/cultivation.ts', {
  '@/api/http': api, '@/api/v3-profile': api, '@/api/v3-cultivation': api, './auth': api,
}))
const panel = (await import(await equipmentPanelModule(api))).default
const pinia = createPinia(), game = useCultivationStore(pinia)
await game.load()
const destination = shallowRef({ area: 'forge' })
const visit = (area, initialItem, initialMark) => { destination.value = { area, initialItem, initialMark } }
const app = createApp({ render: () => h(panel, { ...destination.value, key: destination.value.area, catalog: game.catalog, player: game.state,
  locked: game.busy || !!game.pending || game.loading, onCommand: game.submit, onNavigate: visit }) })
app.use(pinia)
app.component('RouterLink', { render: () => null })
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
  assert.ok(tile(sword.name))
  assert.equal(tile(tide.name), null, '未持有的积分器物不占打造列表')
  assert.equal(document.querySelector('.gear-mirror, .equipped-slots, [aria-label="炼器坊操作"]'), null)
  visit('gear'); await nextTick()
  assert.equal(tile(robe.name).getAttribute('aria-pressed'), 'true', '主手为空的角色进门能看到当前已穿部位')
  await click(document.querySelector('.gear-socket[data-slot=weapon]'))
  assert.equal(tile(robe.name), null)
  assert.ok(button('去炼器坊打造'))
  player.gear.equipped.robe = ''
  await game.load()
  visit('forge'); await nextTick()
  visit('gear'); await nextTick()
  assert.equal(tile(robe.name).getAttribute('aria-pressed'), 'true', '无穿戴时优先展示自己持有的器物')
  player.gear.equipped.robe = robe.id
  await game.load()
  visit('shop'); await nextTick()
  assert.equal(tile(sword.name), null, '普通打造图纸不占坊市货架')
  assert.equal(document.querySelector('.equipped-slots'), null)
  await click(tile(fisher.name)); assert.equal(preview(), fisher.id)
  await click(tile(tide.name)); await click(button('去试剑台试打'))
  assert.equal(document.querySelector('[aria-label="试剑配置"] select[name=item]').value, tide.id)
  assert.equal(destination.value.area, 'spar')
  button('装备试打').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await nextTick()
  assert.equal(document.activeElement, button('灵宠试打'))
  assert.equal(button('灵宠试打').getAttribute('aria-selected'), 'true')
  assert.ok(document.querySelector('[aria-label="灵宠对练配置"]'))
  visit('shop'); await nextTick()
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
  visit('forge'); await nextTick(); await click(tile(sword.name))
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
  assert.equal(button('装备青竹飞剑'), undefined, '打造页不改人物穿戴')
  visit('gear', sword.id); await nextTick()
  assert.match(slots(), /素纹法衣/)
  assert.equal(tile(sword.name).getAttribute('aria-pressed'), 'true')
  assert.equal(document.querySelector('.engraving, .purchase'), null)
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
  visit('forge', sword.id); await nextTick()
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
  visit('gear'); await nextTick()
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
  const afterSwap = writes.length
  await click(button('进入衣橱'))
  assert.equal(destination.value.area, 'wardrobe')
  assert.equal(document.querySelector('.equipped-slots'), null)
  assert.deepEqual([...document.querySelectorAll('[role=tab]')].map(el => el.textContent.trim()), ['换装', '捏脸'])
  button('换装').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await nextTick()
  assert.equal(document.activeElement, button('捏脸'))
  assert.equal(button('捏脸').getAttribute('aria-selected'), 'true')
  assert.equal(writes.length, afterSwap)
  assert.deepEqual(sparReads, [], '进试剑台、切灵宠页和选择刻纹都要等玩家点击才请求战报')
} finally {
  app.unmount()
  delete globalThis.equipmentFixture
}
console.log('PASS 分区打造与装配、试穿和试打、积分改价确认、刻纹、跨境用料及同键恢复')
