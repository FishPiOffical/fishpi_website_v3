import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>', { pretendToBeVisual: true })
for (const name of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[name] = window[name]
const { createApp, defineComponent, h, nextTick, ref } = await import('vue')
let motionAllowed = true
const listeners = new Set()
window.matchMedia = () => ({
  get matches() { return motionAllowed },
  addEventListener: (_, callback) => listeners.add(callback),
  removeEventListener: (_, callback) => listeners.delete(callback),
})
const animations = []
window.HTMLElement.prototype.animate = function (frames, options) {
  const animation = { frames, options, cancel() { this.cancelled = true } }
  animations.push(animation)
  return animation
}

const source = new URL('../src/components/cultivation/CultivationTerrain.vue', import.meta.url).pathname
const Avatar = defineComponent({
  props: ['direction', 'walking', 'look', 'dye', 'size'],
  setup(props) { return () => h('i', { 'data-direction': props.direction, 'data-walking': props.walking, 'data-dye': props.dye }) },
})
globalThis.mapAvatarStub = Avatar
const Terrain = (await import(await moduleFrom(source, { './CultivationAvatar.vue': moduleUrl('export default globalThis.mapAvatarStub') }))).default
const area = ref({ id: 0, name: '青竹谷', width: 5, height: 5 })
const actor = ref('A'), locked = ref(false), writes = []
const world = ref({ region: 0, x: 2, y: 2, monsters: [], nearby: [] })
const gear = ref({ robe: true, hat: true, basket: true, sword: true })
const dye = ref('#ae5544')
const app = createApp({ render: () => h(Terrain, {
  key: actor.value + '/' + area.value.id, region: area.value, world: world.value, locked: locked.value,
  look: gear.value, dye: dye.value, onMove(x, y) { locked.value = true; writes.push({ action: 'travel', region: area.value.id, x, y }) },
}) })
app.mount('#app')
const tile = (x,y) => document.querySelectorAll('.cult-map button')[y*5+x]
const avatar = () => document.querySelector('.terrain-player i')
const marker = () => document.querySelector('.terrain-player')
const walking = () => avatar().dataset.walking === 'true'
function update(x, y) { world.value = { ...world.value, x, y }; locked.value = false; return nextTick() }

try {
  assert.equal(walking(), false)
  assert.equal(avatar().dataset.dye, '#ae5544')
  assert.equal(avatar().dataset.direction, 'se')
  assert.equal(tile(2,2).disabled, true)
  assert.equal(document.querySelectorAll('.terrain-player').length, 1)
  for (const [x,y,direction] of [[2,1,'n'], [3,1,'ne'], [3,2,'e'], [3,3,'se'], [2,3,'s'], [1,3,'sw'], [1,2,'w'], [1,1,'nw']]) {
    const count = writes.length
    tile(x,y).click()
    tile(4,4).click()
    await nextTick()
    assert.equal(writes.length, count+1, '同一轮更新中的重复点击只发一次移动')
    assert.deepEqual(writes.at(-1), { action: 'travel', region: 0, x, y })
    assert.equal(walking(), false, '等待确认时留在原格')
    assert.equal(marker().style.transform, 'translate(200%, 200%)')
    await update(x,y)
    const motion = animations.at(-1)
    assert.equal(avatar().dataset.direction, direction)
    assert.equal(walking(), true)
    assert.equal(motion.frames[0].transform, 'translate(200%, 200%)')
    assert.equal(motion.frames[1].transform, marker().style.transform)
    motion.onfinish()
    await nextTick()
    assert.equal(walking(), false)
    const previousCount = animations.length
    await update(2,2)
    assert.equal(animations.length, previousCount, '外部刷新坐标直接同步')
  }

  tile(2,1).click()
  await nextTick(); await update(2,2)
  assert.equal(walking(), false, '拒绝移动后不动')
  const before = writes.length
  tile(2,1).click()
  await nextTick()
  assert.equal(writes.length, before+1, '失败后允许再次移动')
  await update(2,1)
  const old = animations.at(-1)
  marker().getBoundingClientRect = () => ({ width: 50, height: 50 })
  globalThis.getComputedStyle = () => ({ transform: 'matrix(1,0,0,1,100,75)' })
  globalThis.DOMMatrixReadOnly = class { m41=100; m42=75 }
  tile(4,2).click()
  await nextTick(); await update(4,2)
  assert.equal(old.cancelled, true)
  assert.equal(animations.at(-1).frames[0].transform, 'translate(200%, 150%)', '连续转向从显示坐标开始')
  old.onfinish()
  await nextTick()
  assert.equal(walking(), true, '旧动画回调不能结束新动画')

  motionAllowed=false
  for (const listener of listeners) listener()
  await nextTick()
  assert.equal(walking(), false)
  const count = animations.length
  tile(1,1).click(); await nextTick(); await update(1,1)
  assert.equal(animations.length,count)
  assert.equal(marker().style.transform,'translate(100%, 100%)', '减少动态仍到达实际格子')

  motionAllowed=true
  tile(0,0).click(); await nextTick(); await update(0,0)
  const hiddenMotion = animations.at(-1)
  Object.defineProperty(document, 'hidden', { value:true, configurable:true })
  document.dispatchEvent(new window.Event('visibilitychange'))
  await nextTick()
  assert.equal(hiddenMotion.cancelled, true)
  assert.equal(walking(),false)

  Object.defineProperty(document, 'hidden', { value:false, configurable:true })
  tile(3,3).click(); await nextTick(); await update(3,3)
  const previousAccount = animations.at(-1)
  actor.value='B'; dye.value='#5577aa'; await update(4,4)
  assert.equal(previousAccount.cancelled, true)
  assert.equal(avatar().dataset.dye, '#5577aa')
  assert.equal(avatar().dataset.direction,'se')
  assert.equal(walking(),false)
  const beforeRegion = animations.length
  area.value={...area.value,id:1,name:'云栖山'}; await update(2,2)
  assert.equal(animations.length,beforeRegion)
  assert.equal(listeners.size,1)
} finally {
  app.unmount()
  window.close()
}
assert.equal(listeners.size,0)
console.log('PASS 玩家地图权威定位、八方向移动、转向、失败、减少动态与换号清理')
