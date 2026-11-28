import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true })
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'SVGElement', 'Node']) globalThis[name] = window[name]
const { createApp, h, reactive, nextTick } = await import('vue')
const dir = 'src/components/cultivation/'
const time = await moduleFrom('src/utils/time.ts')
const bottle = await moduleFrom(dir + 'BottleConversion.vue', {
  '@/utils/time': time, './inventoryPill': await moduleFrom(dir + 'inventoryPill.ts'),
})
const panel = (await import(await moduleFrom(dir + 'ArtifactPanel.vue', { '@/utils/time': time, './BottleConversion.vue': bottle }))).default
const catalog = {
  artifacts: { drawPrice: 256, oddsDenominator: 400, weeklyLimit: 5, bottleMaxCharges: 3, bottleChargeHours: 24, bottleFeeUnits: 2,
    items: [{ id: 'bottle', name: '凝霞丹瓶', description: '点化' }, { id: 'mirror', name: '山海留影镜', description: '奇遇' }] },
  grades: ['下品', '中品', '上品', '极品', '神品'],
  realms: [{ id: 0, name: '炼气', stoneRate: 100 }], pills: [
    { id: 'qi', name: '聚气丹', effectLabels: ['0.25%', '0.5%', '0.75%', '1%', '2%'] },
    { id: 'spirit', name: '聚灵丹', effectLabels: ['8 小时 0.6%', '8 小时 1.2%', '8 小时 1.8%', '8 小时 2.4%', '6 小时 3%'] },
  ],
  world: { regions: [{ id: 0, name: '青竹谷' }, { id: 1, name: '云栖山' }] },
}
const player = reactive({
  realm: 0, stones: 200, gear: { points: 1024 }, world: { region: 0 },
  previews: [{ pill: 'qi', grade: 4, detail: '当前额度可补本境 0.6%' }],
  inventory: [{ realm: 0, pill: 'qi', grade: 2, quantity: 1 }],
  artifacts: { owned: [], weekResetsAt: 1800000000000, weeklyUsed: 3, bottleCharges: 0, nextBottleChargeAt: 0, mirrorAvailable: false, mirrorPending: null },
})
const writes = []
const app = createApp(() => h(panel, { player, catalog, locked: false, initialArtifact: 'bottle', onCommand: input => writes.push(input) }))
app.mount('main')
const select = async choice => { document.querySelector('input[value="' + choice + '"]').click(); await nextTick() }
const btn = name => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name)
const click = async name => { assert.ok(btn(name), name); btn(name).click(); await nextTick() }
try {
  assert.match(document.body.textContent, /可抽 2 次，至少一次命中约 0.50%/)
  assert.match(document.body.textContent, /神品聚气丹2%/)
  assert.match(document.body.textContent, /当前角色 · 神品聚气丹 · 当前额度可补本境 0.6%/)
  const source = document.querySelector('select[name=source]')
  source.value = '0/spirit/3'
  source.dispatchEvent(new window.Event('change', { bubbles: true }))
  await nextTick()
  assert.match(document.body.textContent, /极品8 小时 2.4%.*神品聚灵丹6 小时 3%/s)
  await click('抽一次 · 256 积分')
  assert.equal(document.activeElement, btn('取消'))
  await select('mirror')
  assert.equal(btn('确认花 256 积分抽取'), undefined)
  assert.deepEqual(writes, [])
  await click('抽一次 · 256 积分')
  await click('确认花 256 积分抽取')
  assert.deepEqual(writes.pop(), { action: 'artifact-draw', artifact: 'mirror', price: 256 })
  player.artifacts.weeklyUsed = 5
  await nextTick()
  assert.ok(btn('抽一次 · 256 积分').disabled)
  player.artifacts.owned.push('mirror', 'bottle')
  player.artifacts.mirrorAvailable = true
  player.artifacts.bottleCharges = 3
  await nextTick()
  assert.equal(btn('抽一次 · 256 积分'), undefined)
  assert.equal(document.querySelector('select[name=region]').options.length, 1)
  const event = document.querySelector('select[name=event]')
  event.value = 'ore'
  event.dispatchEvent(new window.Event('change', { bubbles: true }))
  await click('确认指定奇遇')
  assert.deepEqual(writes.pop(), { action: 'artifact-designate', region: 0, event: 'ore' })
  player.artifacts.mirrorPending = { region: 0, event: 'ore' }
  player.artifacts.mirrorAvailable = false
  await nextTick()
  assert.match(document.body.textContent, /青竹谷 · 灵石矿脉/)
  await select('bottle')
  assert.match(document.body.textContent, /2 次瓶息和 200 灵石/)
  await click('确认点化一枚')
  assert.deepEqual(writes.pop(), { action: 'artifact-convert', realm: 0, pill: 'qi', grade: 2 })
  player.artifacts.bottleCharges = 1
  await nextTick()
  assert.ok(btn('瓶息不足').disabled)
} finally {
  app.unmount()
  window.close()
}
console.log('PASS 神器选择免费预演、定向扣分确认与取消、周共享限额、点化与镜中奇遇')
