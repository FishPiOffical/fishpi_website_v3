import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<div id="app"></div>', { pretendToBeVisual: true })
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, nextTick, ref } = await import('vue')
const { default: Panel } = await import(await moduleFrom('src/components/cultivation/JourneySupplies.vue'))
const catalog = { realms: [{ id: 1, name: '筑基' }], grades: ['下品', '中品'],
  pills: [{ id: 'heal', name: '回春丹', effectLabels: ['恢复 20% 气血'] },
    { id: 'ward', name: '金甲丹', effectLabels: ['抵挡 12% 反击伤害'] }] }
const player = { realm: 1, food: 3, inventory: [
  { realm: 1, pill: 'heal', grade: 0, quantity: 2 }, { realm: 1, pill: 'heal', grade: 1, quantity: 8 },
] }
const stock = ref({ realm: 1, date: '2026-12-01', coins: 300, items: [
  { id: 'food', amount: 3, price: 120, remaining: 1 }, { id: 'heal', amount: 1, price: 180, remaining: 1 },
  { id: 'ward', amount: 1, price: 240, remaining: 1 },
] })
const orders = []
const app = createApp({ render: () => h(Panel, { supplies: stock.value, catalog, player, locked: false,
  onCommand: order => orders.push(order) }) })
app.mount('#app')
const card = id => document.querySelector('[data-supply="' + id + '"]')
const confirm = () => document.querySelector('[aria-label="确认购买补给"] .cult-primary')
const click = async el => { assert.ok(el); el.click(); await nextTick() }
try {
  assert.match(card('heal').textContent, /已有 2/, '只计算本人当前境阶和该品质的丹药')
  await click(card('food'))
  assert.match(confirm().textContent, /120/, '首次选中商品后，确认按钮应保留')
  assert.equal(document.activeElement.textContent, '取消', '键盘焦点不能默认确认支付')
  await click(card('heal'))
  assert.match(confirm().textContent, /180/, '换选商品应展示新报价')
  stock.value = { ...stock.value, items: stock.value.items.map(item => ({ ...item })) }
  await nextTick()
  assert.match(confirm().textContent, /180/, '同一份快照重新读取不应中断确认')
  stock.value = { ...stock.value, coins: 299 }
  await nextTick()
  assert.equal(confirm(), null, '另一窗口消费后应重新确认当前余额')
  await click(card('heal'))
  stock.value = { ...stock.value, date: '2026-12-02' }
  await nextTick()
  assert.equal(confirm(), null, '次日刷新额度不能沿用昨天的确认')
  assert.deepEqual(orders, [])
  await click(card('food'))
  const pay = confirm()
  pay.click()
  pay.click()
  await nextTick()
  assert.deepEqual(orders, [{ action: 'supply-buy', item: 'food', price: 120, realm: 1, date: '2026-12-02' }])
  await click(card('heal'))
  stock.value = { ...stock.value, items: stock.value.items.map(item => item.id === 'heal' ? { ...item, remaining: 0 } : item) }
  await nextTick()
  assert.equal(confirm(), null)
  await click(card('heal'))
  assert.match(document.querySelector('[aria-label="确认购买补给"]').textContent, /今日已购/)
  assert.equal(confirm(), null)
  stock.value = { ...stock.value, coins: 100 }
  await nextTick()
  await click(card('ward'))
  assert.match(document.querySelector('[aria-label="确认购买补给"]').textContent, /还差 140/)
  assert.equal(confirm(), null)
  assert.equal(orders.length, 1)
  console.log('PASS 驿站补给选品、确认与焦点、当日余量、余额变化、跨日和重复点击')
} finally { app.unmount(); window.close() }
