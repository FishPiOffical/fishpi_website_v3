import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
const dom = new JSDOM('<div id="app"></div>')
for (const key of ['document','HTMLElement','Element','Node','SVGElement','window']) globalThis[key] = dom.window[key]
const { createApp, h, nextTick, ref } = await import('vue')
const { createPinia } = await import('pinia')
const { useCountStore, useCountClock } = await import('../src/stores/count.ts')

let time = new Date(2026, 11, 13, 10, 0).getTime()
globalThis.Date = class extends Date {
  constructor(...args) { super(...(args.length ? args : [time])) }
  static now() { return time }
}
const timers = new Map()
globalThis.setTimeout = (callback, delay) => { timers.set(callback, delay); return callback }
globalThis.clearTimeout = callback => timers.delete(callback)
function nextDelay() {
  assert.equal(timers.size, 1, '只有一个计时器')
  return timers.values().next().value
}
function wake(late = 0) {
  time += nextDelay() + late
  const callback = timers.keys().next().value
  timers.delete(callback)
  callback()
}
function hidden(value) {
  Object.defineProperty(document, 'hidden', { configurable: true, value })
  document.dispatchEvent(new window.Event('visibilitychange'))
}
const observers = []
globalThis.IntersectionObserver = class {
  constructor(fn) { this.fn = fn; observers.push(this) }
  observe(element) { assert.ok(element.isConnected) }
  disconnect() { this.disconnected = true }
  visible(isIntersecting) { this.fn([{isIntersecting}]) }
}
const pinia = createPinia()
const count = useCountStore(pinia)
count.loaded = true
hidden(false)
count.start()
assert.equal(nextDelay(), 90 * 60000, '无面板时只等午餐')
const expanded = ref(true)
const Clock = { setup() { useCountClock('clock'); return () => h('span', {ref:'clock'}) } }
const app = createApp({render: () => h('div', [expanded.value && h(Clock), h(Clock)])})
app.use(pinia)
app.mount('#app')
await nextTick()
const [card, summary] = observers
card.visible(true)
summary.visible(true)
assert.equal(nextDelay(), 200)
wake()
assert.equal(nextDelay(), 200)
hidden(true)
assert.equal(nextDelay(), 90 * 60000 - 200, '后台页面不刷新金额')
hidden(false)
assert.equal(nextDelay(), 200)
summary.visible(false)
expanded.value = false
await nextTick()
assert.ok(card.disconnected)
card.visible(true)
assert.equal(nextDelay(), 90 * 60000 - 200, '离页后的迟到回调不能恢复刷新')
wake(5)
assert.match(count.toast.text, /吃饭/)
count.dismissToast()
hidden(false)
assert.equal(count.toast, null, '同一提醒只通知一次')
count.update({time:'1730'})
assert.equal(nextDelay(), 358 * 60000 - 5)
wake(7)
assert.match(count.toast.text, /马上就要下班/)
count.dismissToast()
assert.equal(nextDelay(), 120000 - 7)
wake()
assert.match(count.toast.text, /今天你赚了/)
count.dismissToast()
assert.equal(count.view.kind, 'done')
summary.visible(true)
assert.equal(nextDelay(), 390 * 60000, '下班后不反复计算')
wake()
assert.equal(count.view.kind, 'work')
assert.equal(nextDelay(), 200)
app.unmount()
assert.ok(summary.disconnected)
assert.equal(nextDelay(), 690 * 60000)
count.stop()
hidden(false)
assert.equal(timers.size, 0)
dom.window.close()
console.log('PASS 收入时钟按可见性共享刷新，空闲仅唤醒午餐、下班预告、下班及本地午夜，改时和卸载清理有效')
