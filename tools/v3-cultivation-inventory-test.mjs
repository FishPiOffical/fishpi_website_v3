import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { inventoryPanelModule, moduleFrom } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<dialog open><main></main><aside></aside></dialog>', { pretendToBeVisual: true })
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'MutationObserver', 'AbortController', 'innerWidth', 'innerHeight']) globalThis[key] = window[key]
const { createApp, h, nextTick, ref } = await import('vue')
const Panel = (await import(await inventoryPanelModule())).default
const Hint = (await import(await moduleFrom('src/components/cultivation/CultivationItemHint.vue'))).default
const grades = ['下品', '中品', '上品', '极品']
const realm = (id, name, herbName, beastName, entryName) => ({ id, name, herbName, beastName, entryName, threshold: 1600000 })
const recipe = (id, name, description, effectLabels = grades.map(() => description)) => ({ id, name, description, effectLabels })
const qiEffects = [0.25, 0.5, 0.75, 1, 2].map(rate => '增加本境门槛的 ' + rate + '% 修为')
const spiritEffects = [0.6, 1.2, 1.8, 2.4].map(rate => '八个有效巡猎小时合计增加本境门槛的 ' + rate + '% 修为')
const catalog = {
  realms: [realm(0, '炼气', '青节竹髓', '青狼牙', '筑基丹'), realm(1, '筑基', '卧云芝', '云纹灵骨', '结金丹')],
  pills: [recipe('qi', '聚气丹', '立即补充本境修为', qiEffects), recipe('guard', '护劫丹', '渡劫时提高成功率'), recipe('entry', '引境丹', '开启本关大突破'),
    recipe('spirit', '聚灵丹', '8 个有效巡猎小时内逐步补修为', spiritEffects)],
  grades: [...grades, '神品'], catalysts: ['普通药引', '精制药引', '珍稀药引', '极品药引'], odds: [[80,18,2,0],[0,82,16,2],[0,0,85,15],[0,0,0,100]],
  world: { regions: [{ id: 0, name: '青竹谷' }, { id: 1, name: '云栖山' }] },
}
const stack = (realm, pill, grade, quantity) => ({ realm, pill, grade, quantity })
const preview = { pill: 'qi', grade: 3, usable: true, reason: '', actual: 1920, unit: '修为', detail: '立即增加修为（占本境门槛 0.12%）' }
const player = ref({
  realm: 1, threshold: 1600000, stones: 456, food: 7, ascended: false,
  inventory: [stack(1,'qi',0,5), stack(1,'qi',3,11), stack(1,'qi',4,1), stack(1,'guard',1,2), stack(0,'qi',3,6), stack(1,'entry',2,0)],
  previews: [preview], trial: { opened: true, chance: 92, options: [{ guard: 'guard', grade: 1, bonus: 10, chance: 95, consumes: true, quantity: 2 }] },
  materials: [{ realm: 0, herb: 16, beast: 0, legacyMain: 0, catalysts: [0,0,0,0] },
    { realm: 1, herb: 0, beast: 27, legacyMain: 5, catalysts: [0,9,0,0] }],
})
const writes = [], locked = ref(false)
const directTarget = ref({}), owner = ref('当前玩家')
let visits = 0
const main = document.querySelector('main')
const app = createApp(() => h(Panel, { key: owner.value, catalog, player: player.value, locked: locked.value,
  ...directTarget.value, onCommand: input => writes.push(input), onTrial: () => visits++ }))
app.mount(main)
const hints = createApp(() => h(Hint, { host: main }))
hints.mount('aside')
const pill = key => main.querySelector('button[data-stock-key="' + key + '"]')
const selected = () => main.querySelector('article[id^="cultivation-stock-"]')
const button = (name, scope = main) => [...scope.querySelectorAll('button')].find(b => b.textContent.trim() === name)
const confirm = () => button('确认服用')
async function hintFor(el) {
  el.getClientRects = () => el.isConnected ? [el.getBoundingClientRect()] : []
  el.focus()
  await nextTick()
  return document.querySelector('[role=tooltip]').textContent
}
function checkPillHeading(name, grade, realm) {
  const tip = document.querySelector('[role=tooltip]')
  const title = tip.querySelector('.hint-name')
  assert.equal(title?.textContent, name)
  const badge = title.nextElementSibling
  assert.ok(badge?.matches('.hint-label[data-grade]'), '品级标签紧随丹名')
  assert.equal(badge.dataset.grade, String(grade))
  assert.equal(badge.textContent, catalog.grades[grade])
  assert.equal(tip.textContent.split(badge.textContent).length - 1, 1, '品级在提示中只出现一次')
  assert.ok(tip.textContent.indexOf(realm) > tip.textContent.indexOf(badge.textContent), '当前丹药的境阶在标题之后')
}
async function click(el) {
  assert.ok(el, '操作目标在 DOM 中')
  el.click()
  await nextTick()
}
async function chooseShelf(name) {
  await click([...main.querySelectorAll('[role=tab]')].find(el => el.textContent.startsWith(name)))
}
async function chooseRealm(value) {
  const radio = main.querySelector('.realm-filter input[value="' + value + '"]')
  assert.ok(radio?.labels.length)
  await click(radio.labels[0])
  assert.equal(radio.checked, true)
}

try {
  await nextTick()
  assert.equal(selected(), null, '打开行囊只浏览，默认没有待服用的药')
  assert.equal(main.querySelector('.realm-filter input:checked').value, 'all')
  assert.match(main.querySelector('.realm-filter input[value="1"]').labels[0].textContent, /筑基.*本境/)
  assert.equal(confirm(), undefined)
  assert.ok(main.querySelector('[aria-label="丹药库存"]'))
  assert.equal(main.querySelector('[aria-label="材料库存"]'), null)
  assert.equal(pill('1-entry-2'), null, '不把数量为零的堆叠当成现有丹药')
  assert.match(pill('1-qi-3').textContent, /11/)
  const icon = key => pill(key).querySelector('.pill-icon')
  assert.equal(icon('1-qi-0').querySelector('img').src, icon('1-qi-3').querySelector('img').src)
  assert.equal(icon('1-qi-0').dataset.grade, '0')
  assert.equal(icon('1-qi-3').dataset.grade, '3')
  assert.match(main.textContent, /456/)
  const materials = () => [...main.querySelectorAll('[aria-label="材料库存"] li[data-item-name]')]
  await chooseShelf('材料')
  const bone = materials().find(el => el.textContent.includes('云纹灵骨'))
  assert.match(bone.textContent, /27/)
  assert.ok(materials().some(el => el.textContent.includes('精制药引') && el.textContent.includes('9')))
  assert.ok(materials().some(el => el.textContent.includes('旧主材') && el.textContent.includes('5')))
  assert.match(await hintFor(bone), /炼丹/)
  assert.equal(selected(), null)
  await chooseShelf('丹药')
  await hintFor(pill('1-qi-0'))
  checkPillHeading('聚气丹', 0, '筑基阶')
  await hintFor(pill('1-qi-4'))
  checkPillHeading('聚气丹', 4, '筑基阶')
  const currentQi = pill('1-qi-3')
  const qiHint = await hintFor(currentQi)
  checkPillHeading('聚气丹', 3, '筑基阶')
  assert.ok(qiHint.includes(preview.detail), '悬浮介绍给出这颗丹实际能补的修为')
  assert.equal(selected(), null, '查看悬浮药效不会打开服用确认')
  await click(pill('1-qi-3'))
  assert.match(selected().textContent, /0\.12%/, '确认区使用当前药效快照，不用丹方标称上限')
  assert.deepEqual(writes, [])
  locked.value = true
  await nextTick()
  assert.ok(!confirm() || confirm().disabled, '有待核对命令时不能继续消费')
  locked.value = false
  await nextTick()
  const old = confirm()
  assert.ok(old)
  player.value.previews = [{ ...preview, actual: 480, detail: '立即增加修为（占本境门槛 0.03%）' }]
  await nextTick()
  await click(old)
  assert.deepEqual(writes, [], '结算预览变化后旧确认失效')
  await click(pill('1-qi-3'))
  assert.match(selected().textContent, /0\.03%/)
  await click(confirm())
  assert.deepEqual(writes, [{ action: 'use', realm: 1, pill: 'qi', grade: 3 }])
  assert.match(pill('1-qi-3').textContent, /11/, '页面自己不扣库存，等待服务端读回')
  await click(pill('1-qi-0'))
  assert.ok(!confirm() || confirm().disabled, '同种已知丹药缺该品级预览，不能借另一品的药效')
  await click(pill('1-guard-1'))
  assert.match(selected().textContent, /92% → 95%，实际增加 3 个百分点/)
  await click(button('前往渡劫调息'))
  assert.equal(visits, 1)
  assert.equal(writes.length, 1, '护劫丹仅去渡劫选择，在行囊中不消费')
  player.value.trial.chance = 95
  for (const consumes of [true, false]) {
    player.value.trial.options[0].consumes = consumes
    await nextTick()
    await click(pill('1-guard-1'))
    assert.match(selected().textContent, /95%，保留这枚丹药/)
    assert.doesNotMatch(selected().textContent, /必成|实际增加 0/)
  }
  await chooseRealm('0')
  assert.equal(selected(), null, '切换境阶时收起上一组丹药的服用确认')
  assert.equal(pill('1-qi-3'), null)
  await chooseShelf('材料')
  assert.ok(materials().every(el => !el.textContent.includes('云纹灵骨')))
  await chooseShelf('丹药')
  assert.match(pill('0-qi-3').textContent, /聚气丹.*炼气阶.*极品/s)
  const oldRealmHint = await hintFor(pill('0-qi-3'))
  checkPillHeading('聚气丹', 3, '炼气阶')
  assert.match(oldRealmHint, /仅适用于炼气境/)
  assert.ok(oldRealmHint.includes(qiEffects[3]), '旧境丹药仍说明这一品的药效')
  assert.doesNotMatch(oldRealmHint, /0\.03%/, '旧境丹药的介绍不能显示本境的服用收益')
  await click(pill('0-qi-3'))
  assert.ok(!confirm() || confirm().disabled, '旧境的同品丹不能套用本境预览')
  await chooseRealm('1')
  await click(pill('1-qi-3'))
  const beforeEmpty = confirm()
  assert.ok(beforeEmpty)
  player.value.inventory = []
  await nextTick()
  await click(beforeEmpty)
  assert.equal(writes.length, 1)
  assert.equal(selected(), null, '全部用完后不把选中的旧药换成其他堆叠')
  await chooseShelf('材料')
  assert.ok(materials().length > 0, '没有丹药时，仍能查看实际拥有的材料')

  await chooseShelf('丹药')
  // 第一次筑基的收益是开启大突破，额外成功率为零也能服用。
  await chooseRealm('0')
  player.value.realm = 0
  player.value.inventory = [stack(0,'entry',0,1)]
  player.value.previews = [{ pill: 'entry', grade: 0, actual: 0, unit: '百分点', usable: true, reason: '', detail: '开启筑基，首次成功率固定为 100%。' }]
  await nextTick()
  await click(pill('0-entry-0'))
  assert.match(selected().textContent, /100%/)
  await click(confirm())
  assert.deepEqual(writes.at(-1), { action: 'use', realm: 0, pill: 'entry', grade: 0 })

  player.value.realm = 1
  player.value.inventory = [stack(1, 'spirit', 3, 1)]
  const spirit = { ...preview, pill: 'spirit', actual: 1600, detail: '8 个有效巡猎小时内预计共补本境修为 0.1%' }
  player.value.previews = [spirit]
  await chooseRealm('1')
  const spiritStack = pill('1-spirit-3')
  assert.match(spiritStack.textContent, /聚灵丹.*筑基阶.*极品/s)
  const spiritHint = await hintFor(spiritStack)
  checkPillHeading('聚灵丹', 3, '筑基阶')
  assert.equal(spiritHint.split(spirit.detail).length - 1, 1, '聚灵丹只显示一次当次服用收益')
  assert.doesNotMatch(spiritHint, /2\.4%|品级药效|用途|使用条件|同品对照|聚气丹/, '行囊不重复丹房的目录和同品对照')
  await click(pill('1-spirit-3'))
  assert.ok(selected().textContent.includes(spirit.detail), '药效取服用预览中的实际比例')
  assert.doesNotMatch(selected().textContent, /立即|2\.4%/)
  player.value.previews = [{ ...spirit, actual: 0, usable: false, reason: '本境丹药额度已用尽' }]
  await nextTick()
  const blockedSpirit = await hintFor(pill('1-spirit-3'))
  assert.match(blockedSpirit, /本境丹药额度已用尽/)
  assert.ok(blockedSpirit.includes(spiritEffects[3]), '不能服用时仍可查看当前品级的目录药效')
  assert.doesNotMatch(blockedSpirit, /0\.1%|1\.8%|聚气丹/, '不展示失效的预览或其他品级的药效')
  await click(pill('1-spirit-3'))
  assert.ok(confirm().disabled)
  assert.match(selected().textContent, /本境丹药额度已用尽/)
  Object.assign(catalog.realms[1], { reagents: { dew: '云露', grit: '云砂', marrow: '云髓' } })
  catalog.hunt = { dewHours: 2, gritHours: 4 }
  catalog.pills.push({ ...recipe('mend', '养元丹', '恢复气血'), reagents: { dew: 1 } })
  player.value.inventory = [stack(1, 'mend', 0, 1)]
  player.value.materials[1].reagents = { dew: 2, grit: 0, marrow: 1 }
  player.value.previews = [{ ...preview, pill: 'mend', grade: 0, actual: 10, detail: '恢复 10 点气血' }]
  await nextTick()
  await chooseShelf('材料')
  const dew = materials().find(element => element.dataset.itemName === '云露')
  assert.match(dew.textContent, /×2/)
  assert.match(dew.getAttribute('aria-description'), /云栖山.*2 个有效巡猎小时[\s\S]*养元丹/)
  assert.ok(!materials().some(element => element.dataset.itemName === '云砂'))
  await chooseShelf('丹药')
  await click(pill('1-mend-0'))
  assert.match(selected().textContent, /恢复 10 点气血/)
  player.value.inventory = catalog.realms.flatMap(r => catalog.pills.flatMap(p => grades.map((_, i) => stack(r.id, p.id, i, i + 1))))
  player.value.materials = catalog.realms.map(r => ({ realm: r.id, herb: 1, beast: 2, legacyMain: 3, catalysts: [4,5,6,7] }))
  await chooseRealm('all')
  const stockKeys = () => [...main.querySelectorAll('button[data-stock-key]')].map(el => el.dataset.stockKey)
  const first = stockKeys()
  const pillsPager = main.querySelector('[aria-label="丹药翻页"]')
  await click(button('下一页', pillsPager))
  assert.ok(stockKeys().every(key => !first.includes(key)), '各个丹药堆叠在对应分页可达')
  const second = stockKeys()
  await chooseShelf('材料')
  const materialsPager = main.querySelector('[aria-label="材料翻页"]')
  await click(button('下一页', materialsPager))
  await chooseShelf('丹药')
  assert.deepEqual(stockKeys(), second, '翻动材料页保持丹药页码')
  await chooseRealm('1')
  assert.equal(stockKeys()[0], first[0], '切换境阶从第一页开始')
  player.value.stones = 14561
  player.value.inventory = [stack(1, 'qi', 3, 1200345)]
  player.value.materials[1].herb = 14400
  await nextTick()
  assert.match(main.querySelector('.pack-wallet').textContent, /14\.5K/)
  assert.match(await hintFor(main.querySelector('.pack-wallet [data-item-name="灵石"]')), /14,561/)
  assert.match(pill('1-qi-3').textContent, /×1\.2M/)
  assert.match(await hintFor(pill('1-qi-3')), /1,200,345/)
  await chooseShelf('材料')
  const herb = materials().find(el => el.dataset.itemName === '卧云芝')
  assert.match(herb.textContent, /×14\.4K/)
  assert.match(await hintFor(herb), /14,400/)

  // 同名的旧境丹和不同品级共存，最近一炉的成品在第二页以后。
  player.value.inventory = catalog.realms.flatMap(r => catalog.pills.flatMap(p => grades.map((_, i) => stack(r.id, p.id, i, i + 1))))
  directTarget.value = { stockRealm: 0, pill: 'mend', grade: 2, fromKiln: true }
  await nextTick()
  assert.equal(main.querySelector('.realm-filter input:checked').value, '0')
  assert.match(main.querySelector('[aria-label="丹药翻页"]').textContent, /第 3 页/)
  const fresh = () => [...main.querySelectorAll('[data-stock-key]')].filter(el => el.textContent.includes('刚出炉'))
  assert.deepEqual(fresh(), [pill('0-mend-2')])
  assert.match(selected().textContent, /养元丹.*炼气阶.*上品.*行囊现存 3 枚/s)
  assert.equal(writes.length, 2, '查看出炉的丹药只定位实际堆叠')
  directTarget.value = { stockRealm: 0, pill: 'mend', grade: 2 }
  await nextTick()
  assert.deepEqual(fresh(), [], '普通跳转到同一堆叠也没有出炉印记')
  assert.equal(selected().id, 'cultivation-stock-0-mend-2')
  directTarget.value = { stockRealm: 1, pill: 'guard', grade: 1, fromKiln: true }
  await nextTick()
  assert.deepEqual(fresh(), [pill('1-guard-1')], '换到另一炉品级时仅标出新目标')
  player.value.inventory.find(s => s.realm === 1 && s.pill === 'guard' && s.grade === 1).quantity = 0
  await nextTick()
  assert.deepEqual(fresh(), [])
  assert.equal(selected(), null)
  assert.match(main.querySelector('[role=status]').textContent, /已不在行囊/)
  directTarget.value = { stockRealm: 1, pill: 'guard', grade: 4, fromKiln: true }
  await nextTick()
  assert.equal(selected(), null, '缺少实际堆叠时，不能以同丹其他境阶或品级替代')
  assert.deepEqual(fresh(), [])
  directTarget.value = { stockRealm: 1, pill: 'mend', grade: 0, fromKiln: true }
  await nextTick()
  assert.deepEqual(fresh(), [pill('1-mend-0')])
  directTarget.value = {}
  owner.value = '另一位玩家'
  await nextTick()
  assert.equal(selected(), null)
  assert.deepEqual(fresh(), [], '换号后相同的库存也不沿用原玩家的出炉记录')
  assert.equal(writes.length, 2)

  Object.assign(player.value, { realm: 0, xp: player.value.threshold, inventory: [stack(0, 'entry', 2, 1)],
    previews: [{ pill: 'entry', grade: 2, usable: true, detail: '开启筑基' }] })
  player.value.trial.opened = false
  await nextTick()
  await click(pill('0-entry-2'))
  await click(confirm())
  assert.deepEqual(writes.at(-1), { action: 'use', realm: 0, pill: 'entry', grade: 2 })
  assert.equal(button('返回渡劫'), undefined, '自行服用筑基丹也要等服务端确认开关')
  player.value.inventory = []
  player.value.trial.opened = true
  await nextTick()
  assert.equal(pill('0-entry-2'), null)
  await click(button('返回渡劫'))
  assert.equal(visits, 2, '最后一颗从行囊手选服下后仍能返回渡劫')
  assert.equal(writes.length, 3)
  player.value.inventory = [stack(0, 'qi', 3, 1)]
  directTarget.value = { stockRealm: 0, pill: 'qi', grade: 3, fromKiln: true }
  await nextTick()
  assert.equal(selected().id, 'cultivation-stock-0-qi-3', '筑基开启后依然能直接查看其他丹药')
  Object.assign(player.value, { realm: 1, serverNow: 1000 })
  player.value.trial.readyAt = 9000
  directTarget.value = { stockRealm: 1, pill: 'recovery', grade: 1 }
  await nextTick()
  assert.match(main.querySelector('[role=status]').textContent, /已不在行囊/, '已开关不能证明另一窗口消失的归元丹已经服下')
  assert.ok(button('返回渡劫调息'))
  player.value.ascended = true
  await nextTick()
  assert.equal(button('返回渡劫调息'), undefined)
  assert.equal(button('返回渡劫'), undefined)
  directTarget.value = {}
  catalog.pills.push(recipe('barrier', '破障丹', '直升一小层'))
  const activeSpirit = { pill: 'spirit', grade: 3, usable: false, reason: '聚灵丹药效尚在', detail: '', actual: 0 }
  const barrier = { pill: 'barrier', grade: 0, usable: true, reason: '', detail: '升至下一重，额外修为占本境门槛 0%', actual: 5000 }
  Object.assign(player.value, {
    ascended: false, xp: 800000, bonusLimit: 48000, bonusUsed: 28000,
    inventory: [stack(1,'qi',3,11), stack(0,'qi',3,6), stack(1,'spirit',3,4), stack(1,'barrier',0,3)],
    previews: [{ ...preview, actual: 16000, detail: '立即增加修为（占本境门槛 1%）' }, activeSpirit, barrier],
  })
  await nextTick()
  await chooseRealm('all')
  const quota = () => main.querySelector('.pack-quota')?.textContent || ''
  const doses = () => selected()?.querySelector('.pack-dose-count')?.textContent || ''
  assert.match(quota(), /1\.25%/)
  assert.match(quota(), /3%/)
  await click(pill('1-qi-3'))
  assert.match(doses(), /2\s*枚/, '剩余额度可容一整颗及一颗部分收益')
  player.value.inventory[0].quantity = 1
  await nextTick()
  await click(pill('1-qi-3'))
  assert.match(doses(), /1\s*枚/, '实际可服颗数受库存约束')
  await click(pill('0-qi-3'))
  assert.equal(doses(), '', '旧境丹药不能套用当前境界额度')
  await click(pill('1-spirit-3'))
  assert.match(doses(), /0\s*枚/, '持续药效生效时不可叠服')
  player.value.bonusUsed = player.value.bonusLimit
  player.value.previews[0] = { ...preview, actual: 0, usable: false, reason: '本境修为已满或丹药额度已用完' }
  await nextTick()
  await click(pill('1-qi-3'))
  assert.match(doses(), /0\s*枚/)
  assert.ok(!confirm() || confirm().disabled)
  await click(pill('1-barrier-0'))
  assert.match(doses(), /1\s*枚/, '零额度可按服务端预览使用破障升层')
  assert.ok(confirm() && !confirm().disabled)
  assert.equal(writes.length, 3)
} finally {
  hints.unmount()
  app.unmount()
  window.close()
}
console.log('PASS 行囊库存与品级、材料用途、当次药效确认、过期选择及护劫丹引导')
