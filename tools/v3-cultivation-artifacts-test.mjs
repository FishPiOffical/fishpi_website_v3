import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { installWorkspaceDialog, moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true })
installWorkspaceDialog(window)
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'SVGElement', 'Node']) globalThis[name] = window[name]
const { createApp, h, reactive, ref, nextTick } = await import('vue')
const { siteDialogCountKey } = await import('../src/composables/useDialog.ts')
const dir = 'src/components/cultivation/'
const time = await moduleFrom('src/utils/time.ts')
const pillIcon = await moduleFrom(dir + 'PillIcon.vue', { './itemArt': await moduleFrom(dir + 'itemArt.ts') })
const bottle = await moduleFrom(dir + 'BottleConversion.vue', {
  '@/utils/time': time, './inventoryPill': await moduleFrom(dir + 'inventoryPill.ts'),
  './PillIcon.vue': pillIcon, '@/components/FpPagination.vue': await moduleFrom('src/components/FpPagination.vue'),
})
const mirror = await moduleFrom(dir + 'ArtifactMirror.vue')
const art = await moduleFrom(dir + 'itemArt.ts')
const outfitModel = moduleUrl(`import { h } from '${import.meta.resolve('vue')}'
export default { props: ['outfit', 'variant', 'face', 'compact', 'dye'], setup(p) { return () => h('i', {
  'data-outfit': p.outfit, 'data-variant': p.variant, 'data-hair': p.face.hair, 'data-dye': p.dye, 'data-compact': String(p.compact)
}) } }`)
const panel = (await import(await moduleFrom(dir + 'ArtifactPanel.vue', {
  './PointsPaymentDialog.vue': await moduleFrom(dir + 'PointsPaymentDialog.vue'),
  './GearIcon.vue': await moduleFrom(dir + 'GearIcon.vue', {
    './itemArt': art, './paperDoll': await moduleFrom(dir + 'paperDoll.ts'), './LayeredCultivationPortrait.vue': outfitModel,
  }),
  '@/utils/time': time, './BottleConversion.vue': bottle, './ArtifactMirror.vue': mirror, './PillIcon.vue': pillIcon,
}))).default
const catalog = {
  artifacts: { drawPrice: 256, oddsDenominator: 400, weeklyLimit: 5, bottleMaxCharges: 3, bottleChargeHours: 24, bottleFeeUnits: 2,
    items: [{ id: 'bottle', name: '凝霞丹瓶', description: '点化' }, { id: 'mirror', name: '山海留影镜', description: '奇遇' }],
    gearTargets: [{ id: 'mist-bell', kind: 'relic', name: '听澜铃', minRealm: 2, description: '回响' },
      { id: 'bamboo-traveler', kind: 'outfit', name: '青篁行者', minRealm: 0, description: '整套时装' }] },
  gear: { items: [{ id: 'mist-bell', slot: 'relic' }, { id: 'bamboo-traveler', slot: 'outfit' }] },
  journey: { seeds: [{ dye: 'mist-dye', swatch: '#87A9A2' }] },
  grades: ['下品', '中品', '上品', '极品', '神品'],
  realms: [{ id: 0, name: '炼气', stoneRate: 100 }, { id: 1, name: '筑基', stoneRate: 200 }], pills: [
    { id: 'qi', name: '聚气丹', effectLabels: ['0.25%', '0.5%', '0.75%', '1%', '2%'] },
    { id: 'spirit', name: '聚灵丹', effectLabels: ['8 小时 0.6%', '8 小时 1.2%', '8 小时 1.8%', '8 小时 2.4%', '6 小时 3%'] },
  ],
  world: { regions: [{ id: 0, name: '青竹谷' }, { id: 1, name: '云栖山' }, { id: 2, name: '赤霞岭' }] },
}
const player = reactive({
  realm: 1, realmName: '筑基', stones: 400, gear: { points: 1024, owned: [], equipped: { dye: 'mist-dye' }, face: { hair: 'braid' } }, world: { region: 0 },
  previews: [{ pill: 'qi', grade: 4, detail: '当前额度可补本境 0.6%' }],
  inventory: [{ realm: 1, pill: 'qi', grade: 2, quantity: 2 }, { realm: 0, pill: 'qi', grade: 3, quantity: 1 },
    { realm: 1, pill: 'spirit', grade: 1, quantity: 4 }, { realm: 1, pill: 'spirit', grade: 2, quantity: 0 }],
  artifacts: { owned: [], weekResetsAt: 1800000000000, weeklyUsed: 3, bottleCharges: 0, nextBottleChargeAt: 0, mirrorAvailable: false, mirrorPending: null },
})
const locked = ref(false)
const writes = [], trips = []
const previousConversion = { realm: 1, pill: 'qi', grade: 4, quantity: 1 }
const app = createApp(() => h(panel, { player, catalog, variant: 'female', locked: locked.value, initialArtifact: 'bottle', initialRegion: 1,
  converted: previousConversion,
  onCommand: input => writes.push(input), onMap: region => trips.push(region) }))
const siteDialogs = ref(0)
app.provide(siteDialogCountKey, siteDialogs)
app.mount('main')
const one = s => document.querySelector(s)
const option = id => one('[data-source-key="' + id + '"]')
const button = name => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name)
const drawButton = () => button('抽一次 · 256 社区积分')
const payButton = () => button('确认支付 256 社区积分')
async function click(el) { assert.ok(el, '找不到控件'); el.click(); await nextTick() }
const selectTool = target => click(one('input[name=cult-artifact][value=' + target + ']'))
const omen = event => one('input[name=artifact-omen][value=' + event + ']')
try {
  assert.equal(one('.risen-pill'), null, '打开弹窗不重播旧点化回执')
  assert.match(document.body.textContent, /本周剩余.*北京时间周一零点重置/)
  player.artifacts.drawPeriod = 'day'
  await nextTick()
  assert.match(document.body.textContent, /今日剩余.*每天 5 抽，北京时间零点重置/)
  assert.match(document.body.textContent, /可抽 2 次，至少一次命中约 0.50%/)
  assert.equal(one('[data-convert]'), null)
  await click(option('1/qi/2'))
  assert.match(document.body.textContent, /2%/)
  assert.match(document.body.textContent, /当前额度可补本境 0.6%/)
  await click(option('1/spirit/3'))
  assert.match(document.body.textContent, /8 小时 2.4%/)
  assert.match(document.body.textContent, /6 小时 3%/)
  await click(button('下一页'))
  await click(option('0/qi/3'))
  assert.match(document.body.textContent, /成丹仅适用于炼气境/)
  await click(button('上一页'))
  await click(drawButton())
  const dialog = one('dialog[open]')
  assert.ok(dialog?.contains(payButton()))
  assert.match(dialog.textContent, /确认使用社区积分/)
  assert.match(dialog.textContent, /凝霞丹瓶/)
  assert.match(dialog.textContent, /未抽中/)
  assert.match(dialog.textContent, /768/, '抽取后余额为 1,024 减 256')
  assert.equal(document.activeElement, button('取消'))
  const cancel = new window.Event('cancel', { cancelable: true })
  dialog.dispatchEvent(cancel)
  await nextTick()
  assert.equal(one('dialog[open]'), null)
  await click(drawButton())
  siteDialogs.value++
  await nextTick()
  assert.equal(one('dialog[open]'), null, '全站弹窗出现时应撤销待确认的抽取')
  siteDialogs.value--
  await nextTick()
  await click(drawButton())
  const oldPay = payButton()
  player.artifacts.weekResetsAt += 86400_000
  await nextTick()
  assert.equal(payButton(), undefined, '即使共享抽数相同，跨日也必须重新确认')
  oldPay.click()
  assert.deepEqual(writes, [])
  await click(drawButton())
  await selectTool('mirror')
  assert.equal(payButton(), undefined, '切换目标不继承上次确认')
  await click(omen('ore'))
  assert.equal(button('照见此缘'), undefined, '预演保留镜面选项，不发指定命令')
  assert.deepEqual(writes, [])
  await click(drawButton())
  const confirmMirror = payButton()
  confirmMirror.click()
  confirmMirror.click()
  await nextTick()
  assert.equal(writes.length, 1, '同一个确认按钮连点只抽一次')
  assert.deepEqual(writes.pop(), { action: 'artifact-draw', artifact: 'mirror', price: 256 })
  player.artifacts.weeklyUsed = 5
  await nextTick()
  assert.ok(drawButton().disabled)
  player.artifacts.owned.push('mirror', 'bottle')
  player.artifacts.mirrorAvailable = true
  player.artifacts.bottleCharges = 3
  await nextTick()
  assert.equal(drawButton(), undefined)
  await click(button('换地图'))
  assert.equal(one('button[data-region="2"]'), null, '未解锁的地图不能选择')
  await click(one('button[data-region="0"]'))
  await click(omen('ore'))
  assert.deepEqual(writes, [])
  locked.value = true
  await nextTick()
  assert.ok(button('照见此缘').disabled)
  locked.value = false
  await nextTick()
  await click(button('照见此缘'))
  assert.deepEqual(writes.pop(), { action: 'artifact-designate', region: 0, event: 'ore' })
  player.artifacts.mirrorPending = { region: 1, event: 'healer' }
  player.artifacts.mirrorAvailable = false
  await nextTick()
  assert.ok(omen('healer').checked, '镜面须显示服务端待兑现事件')
  await click(button('去这张地图历练'))
  assert.deepEqual(trips, [1], '前往待兑现的真实地图')
  assert.equal(button('照见此缘'), undefined)
  player.artifacts.mirrorPending = null
  await nextTick()
  assert.ok(!button('照见此缘') || button('照见此缘').disabled, '当日已兑现禁止指定')

  await selectTool('bottle')
  const sources = [...document.querySelectorAll('[data-source-key]')].map(el => el.dataset.sourceKey)
  assert.deepEqual(sources.sort(), ['0/qi/3', '1/qi/2'])
  await click(option('0/qi/3'))
  assert.equal(option('0/qi/3').getAttribute('aria-pressed'), 'true')
  assert.ok(!document.body.textContent.includes('当前额度可补本境 0.6%'), '旧境原丹不能显示本境预估')
  await click(one('[data-convert]'))
  assert.deepEqual(writes.pop(), { action: 'artifact-convert', realm: 0, pill: 'qi', grade: 3 })
  player.inventory[1].quantity = 0
  await nextTick()
  assert.ok(!one('[data-convert]') || one('[data-convert]').disabled, '所选库存消失后不能改扣其他原丹')
  await click(option('1/qi/2'))
  player.artifacts.bottleCharges = 1
  await nextTick()
  assert.ok(one('[data-convert]').disabled)
  player.artifacts.bottleCharges = 2
  player.stones = 399
  await nextTick()
  assert.ok(one('[data-convert]').disabled, '按原丹境阶计算点化消耗')
  player.stones = 400
  await nextTick()
  await click(one('[data-convert]'))
  assert.deepEqual(writes.pop(), { action: 'artifact-convert', realm: 1, pill: 'qi', grade: 2 })
  player.inventory = []
  await nextTick()
  assert.match(document.body.textContent, /还没有上品或极品丹药/)
  await selectTool('mist-bell')
  assert.ok(one('.artifact-portrait .gear-icon img'), '法宝仍使用独立物品图')
  assert.ok(drawButton().disabled, '未达结丹不可抽听澜铃')
  await selectTool('bamboo-traveler')
  const garment = '[data-outfit="bamboo-traveler"][data-variant="female"][data-hair="braid"][data-dye="#87A9A2"]'
  assert.ok(one('.artifact-portrait ' + garment + '[data-compact="false"]'), '未持有的整套时装显示本人的脸和款式')
  assert.ok(drawButton().disabled, '抽完神器也会用完时装今日次数')
  player.artifacts.weeklyUsed = 4
  await nextTick()
  await click(drawButton())
  assert.match(one('dialog[open]').textContent, /青篁行者/)
  assert.ok(one('dialog[open] ' + garment + '[data-compact="true"]'), '确认框用同一时装的小图')
  await click(payButton())
  assert.deepEqual(writes.pop(), { action: 'artifact-draw', artifact: 'bamboo-traveler', price: 256 })
  player.gear.owned.push({ id: 'bamboo-traveler', realm: 0 })
  await nextTick()
  assert.equal(drawButton(), undefined)
  assert.deepEqual(writes, [])
} finally {
  app.unmount()
  window.close()
}
console.log('PASS 神器免费预演与抽取确认、丹匣选丹与库存变化、镜面选图与服务端留印')
